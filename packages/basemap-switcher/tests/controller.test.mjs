import test from 'node:test';
import assert from 'node:assert/strict';
import { createBasemapController } from '../dist/index.js';

/** fixture 模拟图层集合及业务覆盖层，验证图层归属与异步切换，不需要 GPU。 */
function fixture(build) {
  const overlay = { id: 'weather' };
  const layers = [overlay];
  const viewer = {
    isDestroyed: () => false,
    scene: { globe: { baseColor: 'original' }, requestRender() {} },
    imageryLayers: {
      remove(layer) {
        const i = layers.indexOf(layer);
        if (i >= 0) layers.splice(i, 1);
      },
      lowerToBottom(layer) {
        this.remove(layer);
        layers.unshift(layer);
      },
    },
  };
  const config = {
    tiles: { a: { tile: '/a' }, b: { tile: '/b' } },
    windy: { tiles: [{ url: '/windy' }] },
  };
  const runtime = {
    async build(v, c, value) {
      await build?.(value, c);
      if (value.startsWith('#')) return { layers: [], color: value };
      const base = { id: value, show: true };
      const label = { id: `${value}-label`, show: true };
      layers.push(base, label);
      return {
        layers: [base, label],
        [value === 'windy' ? 'windyLabels' : 'labels']: [label],
      };
    },
  };
  return {
    controller: createBasemapController({ viewer, config, runtime }),
    viewer,
    layers,
    overlay,
    config,
  };
}

test('普通、水系、纯色切换保留业务层，标注状态与销毁正确', async () => {
  const { controller, layers, overlay, viewer } = fixture();
  await controller.switchTo('a');
  assert.deepEqual(
    layers.map((x) => x.id),
    ['a', 'a-label', 'weather'],
  );
  assert.equal(layers[1].show, false);
  controller.setLabels(true);
  assert.equal(layers[1].show, true);
  controller.setWindyLabels(false);
  await controller.switchTo('windy');
  assert.equal(layers[1].show, false);
  assert.equal(layers.length, 3);
  await controller.switchTo('#abc');
  assert.deepEqual(layers, [overlay]);
  assert.equal(viewer.scene.globe.baseColor, '#abc');
  await controller.destroy();
  assert.equal(viewer.scene.globe.baseColor, 'original');
  await assert.rejects(controller.switchTo('a'), /销毁/);
});

test('未知配置和加载失败保留旧底图，后续请求可恢复', async () => {
  let fail = true;
  const { controller, layers } = fixture(async (value) => {
    if (value === 'b' && fail) throw new Error('network');
  });
  await controller.switchTo('a');
  await assert.rejects(controller.switchTo('missing'), /未配置/);
  await assert.rejects(controller.switchTo('b'), /network/);
  assert.equal(controller.current, 'a');
  assert.equal(layers[0].id, 'a');
  fail = false;
  await controller.switchTo('b');
  assert.equal(controller.current, 'b');
  await controller.destroy();
});

test('加载中连续切换仅提交最后一次选择并回收过期图层', async () => {
  let release;
  let started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { controller, layers } = fixture(async (value) => {
    if (value === 'a') {
      started();
      await gate;
    }
  });
  const first = controller.switchTo('a');
  await ready;
  const last = controller.switchTo('b');
  release();
  assert.equal(await first, false);
  assert.equal(await last, true);
  assert.deepEqual(
    layers.map((x) => x.id),
    ['b', 'b-label', 'weather'],
  );
  await controller.destroy();
});

test('加载中销毁不会遗留图层', async () => {
  let release;
  let started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { controller, layers, overlay } = fixture(async () => {
    started();
    await gate;
  });
  const pending = controller.switchTo('a');
  await ready;
  const disposing = controller.destroy();
  release();
  assert.equal(await pending, false);
  await disposing;
  assert.deepEqual(layers, [overlay]);
});

test('两个实例使用不同配置，配置替换后使用新地址', async () => {
  const seen = [];
  const first = fixture(async (value, config) =>
    seen.push(config.tiles[value].tile),
  );
  const second = fixture();
  first.controller.setConfig({ tiles: { a: { tile: '/custom' } } });
  await Promise.all([
    first.controller.switchTo('a'),
    second.controller.switchTo('a'),
  ]);
  assert.deepEqual(seen, ['/custom']);
  assert.equal(second.config.tiles.a.tile, '/a');
  await Promise.all([first.controller.destroy(), second.controller.destroy()]);
});
