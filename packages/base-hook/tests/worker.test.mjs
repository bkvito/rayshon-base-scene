import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  attachBinaryWorker,
  collectTransferables,
  createBinaryWorkerApi,
  createBinaryWorkerClient,
  detectMaxTextureSize,
  extractRadarProduct,
  splitBinaryData,
  transformBinaryData,
} from '@rayshon/base-hook/worker';
import {
  createLoader,
  createBinaryWorkerClient as createClientFromLoader,
} from '@rayshon/base-hook/loader';

function makeRadarVolume({ nz = 2, ny = 2, nx = 6, fillValue = -999 } = {}) {
  const data = new Int16Array(nz * ny * nx);
  for (let i = 0; i < data.length; i++) {
    data[i] = i + 1;
  }
  return {
    DATA_CONTENT: data,
    META_DATA: {
      dimension: 3,
      dimension_des: ['el', 'az', 'range'],
      dimension_size: [nz, ny, nx],
      dimension_start: [0.5, 0, 0],
      dimension_end: [1.5, 360, nx * 100],
      dimension_res: [1, 180, 100],
      dimension_values: [
        [0.512, 1.498],
        [0, 180],
        Array.from({ length: nx }, (_, i) => i * 100),
      ],
      radar_lon: 113.5,
      radar_lat: 23.1,
      radar_alt: 120,
      surface_alt: 20,
      value_name: 'R',
      value_offset: -32,
      value_scale: 0.5,
      fill_value: fillValue,
      radar_time: '2026-12-17 10:00:00',
    },
  };
}

function createInMemoryWorkerPair(handlerOptions) {
  const postedTransfers = [];
  let terminated = false;
  const workerSide = {
    onmessage: null,
    postMessage(message, transfer) {
      if (terminated) return;
      postedTransfers.push(transfer ?? []);
      queueMicrotask(() => {
        if (!terminated) mainSide.onmessage?.({ data: message });
      });
    },
  };
  const mainSide = {
    onmessage: null,
    onerror: null,
    postMessage(message) {
      if (terminated) return;
      queueMicrotask(() => {
        if (!terminated) workerSide.onmessage?.({ data: message });
      });
    },
    terminate() {
      terminated = true;
    },
  };
  attachBinaryWorker(workerSide, handlerOptions);
  return {
    worker: mainSide,
    postedTransfers,
    isTerminated: () => terminated,
    triggerError(message) {
      mainSide.onerror?.({ message });
    },
  };
}

test('从 /worker 和 /loader 入口可独立加载 Web Worker 解析能力', () => {
  assert.equal(typeof createBinaryWorkerClient, 'function');
  assert.equal(createBinaryWorkerClient, createClientFromLoader);
  const maxSize = detectMaxTextureSize();
  assert.equal(maxSize.max3D, 2048);
  assert.equal(maxSize.max2D, 4096);
});

test('transformBinaryData 补齐 pixel_datatype/pixel_format，splitBinaryData 对超限 3D 体数据分块并可被 extractRadarProduct 拼装', () => {
  const volume = makeRadarVolume({ nz: 2, ny: 2, nx: 6, fillValue: -999 });
  const transformed = transformBinaryData(
    new ArrayBuffer(8),
    () => volume,
    true,
  );
  assert.equal(transformed.META_DATA.pixel_datatype, 'SHORT');
  assert.equal(transformed.META_DATA.pixel_format, 'RED_INTEGER');

  // max3D = 4 -> nx=6 拆成 2 块，每块 tileX=3
  const chunks = splitBinaryData(transformed, { max3D: 4, max2D: 8 });
  assert.equal(Array.isArray(chunks), true);
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks[0].META_DATA.dimension_size, [2, 2, 3]);
  assert.deepEqual(chunks[1].META_DATA.dimension_size, [2, 2, 3]);
  assert.equal(chunks[0].META_DATA.dimension_start[2], 0);
  assert.equal(chunks[1].META_DATA.dimension_start[2], 300);

  // 故意倒序传入，验证按 dimension_start[2] 排序并拼装
  const radar = extractRadarProduct([chunks[1], chunks[0]]);
  assert.equal(radar.allDis, 6);
  assert.equal(radar.radius, 600);
  assert.equal(radar.dataTextureRangeSize, 3);
  assert.equal(radar.dataTextureChunkCount, 2);
  assert.deepEqual(radar.elevationList, [0.51, 1.5]);
  assert.equal(radar.pixelDatatype, 'SHORT');
  assert.equal(radar.data.length, 2 * 2 * 3 * 2);
  assert.equal(collectTransferables(chunks).length, 2);
});

test('extractRadarProduct 拒绝方位角方向分块', () => {
  const a = makeRadarVolume({ nz: 1, ny: 2, nx: 2 });
  const b = makeRadarVolume({ nz: 1, ny: 2, nx: 2 });
  b.META_DATA.dimension_start = [0.5, 180, 0];
  assert.throws(
    () => extractRadarProduct([a, b]),
    /暂不支持方位角方向分块/,
  );
});

test('Worker 客户端支持并发同 URL 去重、零拷贝 transfer、无效 1D 过滤和 createLoader 集成', async () => {
  let fetchCount = 0;
  let capturedAuth = '';
  const { worker, postedTransfers } = createInMemoryWorkerPair({
    converter: (buf) => {
      const flag = new Uint8Array(buf)[0];
      if (flag === 9) {
        return {
          DATA_CONTENT: new Int8Array([0]),
          META_DATA: { dimension: 1, is_invalid: true },
        };
      }
      return makeRadarVolume({ nz: 2, ny: 2, nx: 6 });
    },
    maxTextureSize: { max3D: 4, max2D: 8 },
    fetch: async (url, init) => {
      fetchCount += 1;
      capturedAuth = init?.headers?.Authorization ?? '';
      await new Promise((resolve) => setTimeout(resolve, 15));
      const payload = url.includes('invalid')
        ? new Uint8Array([9]).buffer
        : new Uint8Array([1]).buffer;
      return {
        status: 200,
        arrayBuffer: async () => payload,
      };
    },
  });

  const client = createBinaryWorkerClient({
    createWorker: () => worker,
    getToken: () => 'Bearer test-token',
  });

  // 并发同 URL 去重
  const [r1, r2] = await Promise.all([
    client.request({ url: '/radar/X_R_X5711.bin', useGpu: true, split: true }),
    client.request({ url: '/radar/X_R_X5711.bin', useGpu: true, split: true }),
  ]);
  assert.equal(fetchCount, 1);
  assert.equal(capturedAuth, 'Bearer test-token');
  assert.equal(Array.isArray(r1), true);
  assert.equal(r1, r2);
  assert.equal(postedTransfers[0].length, 2);

  // 无效 1D 结果过滤为 null
  const invalid = await client.request({ url: '/radar/invalid.bin' });
  assert.equal(invalid, null);

  // 通过 createBinaryWorkerApi 接入 createLoader + extractRadarProduct
  const api = createBinaryWorkerApi(client, {
    split: true,
    transform: extractRadarProduct,
  });
  const now = new Date('2026-12-17T02:00:00Z');
  const loader = createLoader(
    {
      productName: 'X_R_X5711',
      path: '/radar/${radar}_${YYYYMMDD}.bin',
      direction: 'floor',
      duration: 60,
      viewType: 'singleRadar',
    },
    { api, controllerMap: new Map() },
    () => [now],
    true,
  );
  const radarData = await loader({
    currentTime: now,
    matches: { radar: 'X5711' },
  });
  assert.equal(radarData?.allDis, 6);
  assert.equal(radarData?.dataTextureChunkCount, 2);
  client.dispose();
});

test('Worker 客户端支持部分取消不影响其他等待者、全量取消中止底层 fetch 以及错误恢复', async () => {
  let fetchAborted = false;
  let releaseFetch;
  let pair;
  const client = createBinaryWorkerClient({
    createWorker: () => {
      pair = createInMemoryWorkerPair({
        converter: () => makeRadarVolume({ nz: 1, ny: 1, nx: 2 }),
        fetch: (_url, init) =>
          new Promise((resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              fetchAborted = true;
              reject(new Error('aborted'));
            });
            releaseFetch = () =>
              resolve({
                status: 200,
                arrayBuffer: async () => new Uint8Array([1]).buffer,
              });
          }),
      });
      return pair.worker;
    },
  });

  // 1. 两个并发等待者：取消其中一个，另一个依然正常收到数据且不中止 fetch
  const ac1 = new AbortController();
  const ac2 = new AbortController();
  const p1 = client.request({ url: '/radar/shared.bin', signal: ac1.signal });
  const p2 = client.request({ url: '/radar/shared.bin', signal: ac2.signal });
  await new Promise((r) => setTimeout(r, 10));
  ac1.abort();
  await assert.rejects(p1, { name: 'AbortError' });
  assert.equal(fetchAborted, false);
  releaseFetch();
  const res2 = await p2;
  assert.equal(res2?.META_DATA.value_name, 'R');

  // 2. 唯一等待者取消：应通知 Worker 中止底层 fetch
  const ac3 = new AbortController();
  const p3 = client.request({ url: '/radar/cancel.bin', signal: ac3.signal });
  await new Promise((r) => setTimeout(r, 10));
  ac3.abort();
  await assert.rejects(p3, { name: 'AbortError' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(fetchAborted, true);

  // 3. Worker 崩溃触发 onerror 后拒绝在途请求，但下一次请求会自动重建 Worker
  const p4 = client.request({ url: '/radar/crash.bin' });
  await new Promise((r) => setTimeout(r, 10));
  pair.triggerError('boom');
  await assert.rejects(p4, /boom/);
  assert.equal(pair.isTerminated(), true);

  const p5 = client.request({ url: '/radar/recover.bin' });
  await new Promise((r) => setTimeout(r, 10));
  releaseFetch();
  const res5 = await p5;
  assert.equal(res5?.META_DATA.value_name, 'R');

  client.dispose();
  assert.equal(pair.isTerminated(), true);
});
