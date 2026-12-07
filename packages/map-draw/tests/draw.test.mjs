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

const { MapDraw, createBrushDrawAdapter } = await import('../dist/index.js');
function mount(props) {
  const el = document.createElement('div');
  document.body.append(el);
  const app = createApp({ render: () => h(MapDraw, props) });
  app.mount(el);
  return {
    el,
    dispose() {
      app.unmount();
      el.remove();
    },
  };
}
test('绘制工具、颜色、粗细、清空、退出及实例生命周期', async () => {
  const calls = [];
  let disposed = 0;
  const props = reactive({
    active: true,
    factory: () => ({
      setTool: (mode, style) => calls.push([mode, style]),
      clear: () => calls.push('clear'),
      dispose: () => disposed++,
    }),
    'onUpdate:active': (value) => (props.active = value),
  });
  const view = mount(props);
  await flush();
  assert.equal(calls[0][0], 'line');
  const button = (text) =>
    [...view.el.querySelectorAll('button')].find((x) => x.textContent === text);
  button('矩形').click();
  await flush();
  assert.equal(calls.at(-1)[0], 'rect');
  const color = view.el.querySelector('input');
  color.value = '#00ff00';
  color.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await flush();
  assert.equal(calls.at(-1)[1].color, '#00ff00');
  const size = view.el.querySelector('select');
  size.value = '10';
  size.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await flush();
  assert.equal(calls.at(-1)[1].size, 10);
  button('清空').click();
  assert.ok(calls.includes('clear'));
  button('退出').click();
  await flush();
  assert.equal(props.active, false);
  assert.equal(disposed, 1);
  props.active = true;
  await flush();
  view.dispose();
  assert.equal(disposed, 2);
});
test('Brush 适配器释放处理器并恢复原相机控制权限', () => {
  const controls = {
    enableRotate: false,
    enableTranslate: true,
    enableZoom: false,
    enableTilt: true,
    enableLook: false,
  };
  const original = { ...controls };
  const calls = [];
  const adapter = createBrushDrawAdapter(
    () => ({
      bindLeftDown: (value) => calls.push(value),
      removeHandlers: () => calls.push('remove'),
      toggleMapMove: () => {},
      deleteAll: () => calls.push('clear'),
      destroy: () => calls.push('destroy'),
      handler: { destroy: () => calls.push('handler') },
    }),
    controls,
  );
  adapter.setTool('rect', { color: '#ffffff', size: 6 });
  controls.enableZoom = true;
  adapter.setTool('move', { color: '#ffffff', size: 6 });
  assert.deepEqual(controls, original);
  adapter.clear();
  adapter.dispose();
  adapter.dispose();
  assert.equal(calls.filter((x) => x === 'destroy').length, 1);
  assert.ok(calls.includes('handler'));
});
test('工厂替换释放旧实例，创建失败上报并关闭', async () => {
  let disposed = 0;
  const errors = [];
  const props = reactive({
    active: true,
    factory: () => ({
      setTool() {},
      clear() {},
      dispose() {
        disposed++;
      },
    }),
    onError: (e) => errors.push(e),
    'onUpdate:active': (v) => (props.active = v),
  });
  const view = mount(props);
  await flush();
  props.factory = () => {
    throw new Error('初始化失败');
  };
  await flush();
  assert.equal(disposed, 1);
  assert.equal(errors[0].message, '初始化失败');
  assert.equal(props.active, false);
  view.dispose();
});

test('原生 Cesium 默认绘制只清理自身图形，越界抬起恢复相机', async () => {
  const { createCesiumDrawAdapter } = await import('../dist/cesium.js');
  const { Cartesian3, EntityCollection } = await import('cesium');
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const entities = new EntityCollection();
  const existing = entities.add({ id: 'existing' });
  const controls = { enableInputs: true };
  const viewer = {
    isDestroyed: () => false,
    entities,
    camera: { getPickRay: (p) => p, pickEllipsoid: () => undefined },
    scene: {
      canvas,
      screenSpaceCameraController: controls,
      requestRender() {},
      globe: { pick: (p) => Cartesian3.fromDegrees(p.x / 10, p.y / 10) },
    },
  };
  const adapter = createCesiumDrawAdapter(viewer);
  adapter.setTool('rect', { color: '#ff0000', size: 6 });
  canvas.dispatchEvent(
    new MouseEvent('mousedown', {
      clientX: 10,
      clientY: 10,
      button: 0,
      bubbles: true,
    }),
  );
  assert.equal(controls.enableInputs, false);
  document.dispatchEvent(
    new MouseEvent('mousemove', {
      clientX: 20,
      clientY: 20,
      buttons: 1,
      bubbles: true,
    }),
  );
  document.dispatchEvent(
    new MouseEvent('mouseup', {
      clientX: 20,
      clientY: 20,
      button: 0,
      bubbles: true,
    }),
  );
  assert.equal(controls.enableInputs, true);
  assert.equal(entities.values.length, 2);
  adapter.clear();
  assert.deepEqual(entities.values, [existing]);
  adapter.dispose();
  adapter.dispose();
  canvas.dispatchEvent(
    new MouseEvent('mousedown', {
      clientX: 10,
      clientY: 10,
      button: 0,
      bubbles: true,
    }),
  );
  assert.equal(entities.values.length, 1);
  canvas.remove();
});
