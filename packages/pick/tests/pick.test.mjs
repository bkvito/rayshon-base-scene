import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><body></body>', {
  pretendToBeVisual: true,
});
for (const key of [
  'window',
  'document',
  'Element',
  'SVGElement',
  'Node',
  'HTMLElement',
  'MouseEvent',
])
  globalThis[key] = dom.window[key];
const { createApp, h, reactive, nextTick } = await import('vue');
const flush = async () => {
  await nextTick();
  await Promise.resolve();
  await nextTick();
};

const { MapPick, sampleGrids } = await import('../dist/index.js');
function mount(props) {
  const el = document.createElement('div');
  document.body.append(el);
  const app = createApp({ render: () => h(MapPick, props) });
  app.mount(el);
  return {
    el,
    dispose() {
      app.unmount();
      el.remove();
    },
  };
}
function move(target, x, y = 30) {
  target.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }));
}
test('格点采样包含零值、解码、递减轴、边界和无效值', () => {
  const grid = {
    type: 'T',
    width: 2,
    height: 2,
    startPoint: [0, 0],
    endPoint: [2, 2],
    data: [10, 20, 30, -999],
    scale: 2,
    offset: 10,
    invalid: -999,
  };
  assert.deepEqual(sampleGrids([grid], [0, 0]), [{ type: 'T', value: 0 }]);
  assert.deepEqual(sampleGrids([grid], [1.5, 0.5]), [{ type: 'T', value: 5 }]);
  assert.deepEqual(sampleGrids([grid], [2, 1]), []);
  assert.deepEqual(sampleGrids([grid], [1.5, 1.5]), []);
  assert.deepEqual(sampleGrids([{ ...grid, scale: 0 }], [0.5, 0.5]), []);
  assert.deepEqual(
    sampleGrids(
      [{ ...grid, startPoint: [2, 2], endPoint: [0, 0] }],
      [1.5, 1.5],
    ),
    [{ type: 'T', value: 0 }],
  );
});
test('异步竞态、画布坐标、移出取消及卸载清理', async () => {
  const target = document.createElement('canvas');
  target.getBoundingClientRect = () => ({ left: 10, top: 20 });
  const pending = [];
  const errors = [];
  const props = reactive({
    options: {
      target,
      resolve: (context) =>
        new Promise((resolve) => pending.push({ context, resolve })),
    },
    onError: (e) => errors.push(e),
  });
  const view = mount(props);
  await flush();
  move(target, 30);
  move(target, 40);
  assert.deepEqual(pending[0].context.position, { x: 20, y: 10 });
  assert.equal(pending[0].context.signal.aborted, true);
  pending[1].resolve({ rows: [{ label: '结果', value: '新值' }] });
  await flush();
  pending[0].resolve({ rows: [{ label: '结果', value: '旧值' }] });
  await flush();
  assert.match(document.body.textContent, /新值/);
  assert.doesNotMatch(document.body.textContent, /旧值/);
  target.dispatchEvent(new MouseEvent('mouseleave'));
  await flush();
  assert.equal(document.body.textContent, '');
  move(target, 50);
  view.dispose();
  assert.equal(pending[2].context.signal.aborted, true);
  move(target, 60);
  assert.equal(pending.length, 3);
  assert.equal(errors.length, 0);
});
test('固定、数据更新、停用和目标替换不泄漏事件', async () => {
  const target = document.createElement('canvas');
  const other = document.createElement('canvas');
  let calls = 0;
  const props = reactive({
    active: true,
    options: {
      target,
      revision: 0,
      resolve: () => ({ rows: [{ label: '次数', value: ++calls }] }),
    },
  });
  const view = mount(props);
  await flush();
  move(target, 10);
  await flush();
  target.dispatchEvent(new MouseEvent('click', { clientX: 10 }));
  await flush();
  move(target, 20);
  await flush();
  assert.equal(calls, 2);
  assert.match(document.body.textContent, /已固定/);
  props.options.revision++;
  await flush();
  assert.equal(calls, 3);
  props.options.target = other;
  await flush();
  move(target, 40);
  await flush();
  assert.equal(calls, 3);
  move(other, 40);
  await flush();
  assert.equal(calls, 4);
  props.active = false;
  await flush();
  move(other, 40);
  await flush();
  assert.equal(calls, 4);
  assert.equal(document.body.textContent, '');
  view.dispose();
});
test('查询失败发出 error，其他实例可继续工作', async () => {
  const target = document.createElement('canvas');
  const errors = [];
  const view = mount({
    options: {
      target,
      resolve: () => {
        throw new Error('查询失败');
      },
    },
    onError: (e) => errors.push(e),
  });
  await flush();
  move(target, 10);
  await flush();
  assert.equal(errors[0].message, '查询失败');
  view.dispose();
});

test('地理锚点随视图投影更新，停用移除视图订阅', async () => {
  const target = document.createElement('canvas');
  let refresh,
    removed = 0,
    projected = { x: 50, y: 60 };
  const props = reactive({
    active: true,
    options: {
      target,
      resolve: ({ position }) => ({
        rows: [{ label: 'X', value: position.x }],
      }),
      captureAnchor: () => 'world-point',
      projectAnchor: (anchor) => {
        assert.equal(anchor, 'world-point');
        return projected;
      },
      subscribeViewChange: (callback) => {
        refresh = callback;
        return () => removed++;
      },
    },
  });
  const view = mount(props);
  await flush();
  target.dispatchEvent(new MouseEvent('click', { clientX: 10 }));
  await flush();
  refresh();
  await flush();
  assert.match(document.body.textContent, /50/);
  projected = null;
  refresh();
  await flush();
  assert.equal(document.body.textContent, '');
  projected = { x: 80, y: 90 };
  refresh();
  await flush();
  assert.match(document.body.textContent, /80/);
  view.dispose();
  assert.equal(removed, 1);
});

test('Cesium 默认拾取返回地理坐标和实体属性，天空返回空结果', async () => {
  const { createCesiumPickOptions } = await import('../dist/cesium.js');
  const { Cartesian3, Event: CesiumEvent, JulianDate } = await import('cesium');
  let world = Cartesian3.fromDegrees(120, 30, 100);
  let hit = {
    id: {
      id: 'station-1',
      name: '站点',
      properties: { getValue: () => ({ temperature: 20, ignored: {} }) },
    },
  };
  const viewer = {
    isDestroyed: () => false,
    camera: { getPickRay: () => ({}), pickEllipsoid: () => world },
    clock: { currentTime: JulianDate.now() },
    scene: {
      canvas: document.createElement('canvas'),
      pick: () => hit,
      globe: { pick: () => world },
      postRender: new CesiumEvent(),
    },
  };
  const options = createCesiumPickOptions(viewer);
  const result = options.resolve({ position: { x: 1, y: 1 } });
  assert.equal(result.rows.find((x) => x.label === '经度').value, '120.000000');
  assert.equal(result.rows.find((x) => x.label === '名称').value, '站点');
  assert.equal(result.rows.find((x) => x.label === 'temperature').value, '20');
  const stop = options.subscribeViewChange(() => {});
  assert.equal(viewer.scene.postRender.numberOfListeners, 1);
  stop();
  assert.equal(viewer.scene.postRender.numberOfListeners, 0);
  world = undefined;
  hit = undefined;
  assert.equal(options.resolve({ position: { x: 1, y: 1 } }), null);
});

// 验证真实 Teleport 的挂载、视口坐标及清理；CSS 缩放后的几何位置另由浏览器验证。
test('缩放宿主中的提示挂到 body，停用和卸载清理浮层', async () => {
  const target = document.createElement('canvas');
  const props = reactive({
    active: true,
    options: { target, resolve: () => ({ rows: [{ label: '经度', value: 120 }] }) },
  });
  const view = mount(props);
  view.el.style.transform = 'translate(100px, 50px) scale(0.75)';
  try {
    await flush();
    move(target, 800, 360);
    await flush();
    const panel = document.querySelector('.map-pick');
    assert.equal(panel.parentElement, document.body);
    assert.equal(view.el.querySelector('.map-pick'), null);
    assert.equal(panel.style.left, '800px');
    assert.equal(panel.style.top, '360px');
    props.active = false;
    await flush();
    assert.equal(document.querySelector('.map-pick'), null);
    props.active = true;
    await flush();
    move(target, 700, 300);
    await flush();
    assert.ok(document.querySelector('.map-pick'));
  } finally {
    view.dispose();
  }
  assert.equal(document.querySelector('.map-pick'), null);
});
