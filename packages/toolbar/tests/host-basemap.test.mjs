import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
for (const key of ['window', 'document', 'Element', 'SVGElement', 'Node', 'HTMLElement']) {
  globalThis[key] = dom.window[key];
}
globalThis.self = dom.window;
dom.window.HTMLCanvasElement.prototype.getContext = () => null;

const { createApp, h, nextTick, shallowRef } = await import('vue');
const {
  CesiumTerrainProvider, Color, Event, ImageryLayerCollection, UrlTemplateImageryProvider,
} = await import('cesium');
const { MapToolbar } = await import('@rayshon/toolbar');
const { createBasemapController, useBasemapBinding } = await import('@rayshon/map-switcher');

async function waitFor(check, message) {
  for (let attempt = 0; attempt < 250; attempt++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail(message);
}

test('场景借出绑定后，工具栏反复挂载只使用已有底图，释放权始终属于场景', async () => {
  const layers = new ImageryLayerCollection();
  const overlay = layers.addImageryProvider(new UrlTemplateImageryProvider({
    url: 'https://example.invalid/overlay/{z}/{x}/{y}.png',
  }));
  const viewer = {
    isDestroyed: () => false, imageryLayers: layers,
    scene: { globe: { baseColor: Color.BLACK }, requestRender() {} },
    camera: { changed: new Event(), positionCartographic: { height: 10000 } },
  };
  const config = { tiles: { street: { typeMap: 'gaode2', tile: 'https://example.invalid/street/{z}/{x}/{y}.png' } } };
  const shown = shallowRef(false);
  // 统计真实控制器的构造与释放；另外检查实际图层数量，可发现工具栏意外创建的第二个控制器。
  let created = 0, destroyed = 0;
  const app = createApp({
    setup() {
      const binding = useBasemapBinding({
        viewer: () => viewer, config: () => config, value: shallowRef('street'),
        terrainEnabled: shallowRef(false), onError: assert.fail,
      }, options => {
        created++;
        const controller = createBasemapController(options);
        return { ...controller, destroy() { destroyed++; return controller.destroy(); } };
      });
      return () => shown.value ? h(MapToolbar, { viewer, basemapConfig: config, basemapBinding: binding }) : null;
    },
  });
  app.mount(document.createElement('div'));
  try {
    await waitFor(() => layers.length === 2, '工具栏首次隐藏时底图尚未挂载');
    const firstLayer = layers.get(0);
    for (const visible of [true, false, true, false]) {
      shown.value = visible;
      await nextTick();
      assert.equal(layers.length, 2);
      assert.equal(layers.get(0), firstLayer);
    }
    assert.equal(created, 1);
    assert.equal(destroyed, 0);
  } finally {
    app.unmount();
  }
  await waitFor(() => layers.length === 1, '场景卸载后未清理底图');
  assert.equal(destroyed, 1);
  assert.equal(layers.get(0), overlay);
});

test('宿主延迟传入 Viewer，切换底图后卸载只清理工具栏资源', async (t) => {
  const layers = new ImageryLayerCollection();
  const overlay = layers.addImageryProvider(new UrlTemplateImageryProvider({
    url: 'https://example.invalid/overlay/{z}/{x}/{y}.png',
  }));
  const originalTerrain = { name: '椭球地表' };
  const rawViewer = {
    isDestroyed: () => false,
    imageryLayers: layers,
    terrainProvider: originalTerrain,
    scene: { globe: { baseColor: Color.BLACK }, requestRender() {} },
    camera: { changed: new Event(), positionCartographic: { height: 10000 } },
  };
  const config = {
    tiles: {
      street: { typeMap: 'gaode2', tile: 'https://example.invalid/street/{z}/{x}/{y}.png' },
      street2: { typeMap: 'gaode2', tile: 'https://example.invalid/street2/{z}/{x}/{y}.png' },
    },
    terrainUrl: '/terrain',
  };
  // Viewer 在宿主完成初始化后传入，浅层引用保留 Cesium 对象原始身份。
  const viewer = shallowRef();
  const basemap = shallowRef('street');
  const errors = [];
  // 宿主控制服务响应顺序，用来验证关闭地形后迟到的响应不会污染地图。
  const requests = [];
  t.mock.method(CesiumTerrainProvider, 'fromUrl', url => new Promise((resolve, reject) => {
    requests.push({ url, resolve, reject });
  }));
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp({
    render: () => h(MapToolbar, {
      viewer: viewer.value,
      basemap: basemap.value,
      basemapConfig: config,
      checked: { map: true },
      'onUpdate:basemap': value => { basemap.value = value; },
      onError: error => errors.push(error),
    }),
  });
  app.mount(container);

  try {
    assert.equal(layers.length, 1);
    viewer.value = { cesium: rawViewer };
    await waitFor(() => layers.length === 2, '延迟传入 Viewer 后未加载底图');
    assert.match(layers.get(0).imageryProvider.url, /\/street\//);

    const button = container.querySelector('.basemap-switcher > :first-child button');
    assert.equal(button.getAttribute('aria-label'), '三维地形');
    button.click();
    await waitFor(() => requests.length === 1, '地形卡片未触发请求');
    assert.equal(requests[0].url, '/terrain');
    button.click();
    await nextTick();
    requests[0].resolve({});
    await nextTick();
    assert.equal(rawViewer.terrainProvider, originalTerrain);

    button.click();
    await waitFor(() => requests.length === 2, '地形未重新加载');
    requests[1].reject(new Error('地形服务离线'));
    await waitFor(() => button.getAttribute('aria-pressed') === 'false', '地形失败后开关未恢复');
    assert.equal(errors.pop()?.message, '地形服务离线');

    button.click();
    await waitFor(() => requests.length === 3, '地形失败后无法重试');
    const activeTerrain = { name: '三维地形' };
    requests[2].resolve(activeTerrain);
    await waitFor(() => rawViewer.terrainProvider === activeTerrain, '地形未挂载');

    basemap.value = 'street2';
    await waitFor(() => layers.get(0).imageryProvider.url.includes('/street2/'), '新底图未生效');
    assert.equal(rawViewer.terrainProvider, activeTerrain);
    assert.ok(layers.contains(overlay));
    assert.deepEqual(errors, []);
  } finally {
    app.unmount();
    container.remove();
  }
  await waitFor(() => layers.length === 1, '卸载未清理底图');
  assert.equal(layers.get(0), overlay);
  assert.equal(rawViewer.terrainProvider, originalTerrain);
});
