import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
// dom 在加载 Vue 前建立，确保渲染器绑定到测试文档。
const dom = new JSDOM('<!doctype html><html><body></body></html>');
// 扩展库按浏览器环境读取 self；测试中指向同一 jsdom Window。
globalThis.self = dom.window;
// 本文件只验证图层和事件生命周期，不绘制像素；真实 Canvas 渲染另做浏览器验收。
dom.window.HTMLCanvasElement.prototype.getContext = () => null;
for (const key of [
  'window',
  'document',
  'Element',
  'SVGElement',
  'Node',
  'HTMLElement',
])
  globalThis[key] = dom.window[key];
const { createApp, h, reactive, nextTick } = await import('vue');
const { MapToolbar } = await import('../dist/index.js');

// mount 通过公开接口挂载构建产物，确保测试覆盖实际交付给调用方的代码。
function mount(props = {}, slots = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp({ render: () => h(MapToolbar, props, slots) });
  app.mount(container);
  return {
    container,
    button: (label) => container.querySelector(`button[aria-label="${label}"]`),
    dispose: () => {
      app.unmount();
      container.remove();
    },
  };
}

test('零配置具有七个业务按钮、内部切换和连续命令', async () => {
  const events = [];
  const view = mount({
    onActivate: (item, value) => events.push([item.value, value]),
  });
  assert.deepEqual(
    [...view.container.querySelectorAll('.tool-anchor > button')].map((x) =>
      x.textContent.trim().slice(-2),
    ),
    ['还原', '垂直', '测距', '拾取', '画笔', '地图', '全屏'],
  );
  for (const label of ['还原', '垂直']) {
    view.button(label).click();
    view.button(label).click();
    assert.equal(view.button(label).hasAttribute('aria-pressed'), false);
  }
  assert.equal(events.length, 4);
  view.button('拾取').click();
  await nextTick();
  assert.equal(view.button('拾取').getAttribute('aria-pressed'), 'true');
  view.button('拾取').click();
  await nextTick();
  assert.equal(view.button('拾取').getAttribute('aria-pressed'), 'false');
  view.container.querySelector('button').click();
  await nextTick();
  assert.equal(
    view.container.querySelector('.tool-list-items').style.display,
    'none',
  );
  view.dispose();
});

test('七个按钮均可动态隐藏、恢复，禁用阻止事件，隐藏地图移除面板', async () => {
  const props = reactive({ visibility: {}, disabled: { restoreView: true } });
  const view = mount(props);
  view.button('地图').click();
  await nextTick();
  assert.ok(view.container.querySelector('.basemap-switcher'));
  for (const id of [
    'restoreView',
    'topView',
    'ranging',
    'mouseValue',
    'drawTool',
    'map',
    'fullScreen',
  ])
    props.visibility[id] = false;
  await nextTick();
  assert.equal(view.container.querySelectorAll('.tool-anchor').length, 0);
  assert.equal(view.container.querySelector('.basemap-switcher'), null);
  props.visibility = {};
  await nextTick();
  assert.equal(view.container.querySelectorAll('.tool-anchor').length, 7);
  assert.equal(view.button('还原').disabled, true);
  view.dispose();
});

test('默认地图面板使用底图包，选择事件与模型同步，支持自定义底图', async () => {
  const changes = [];
  const props = reactive({
    basemap: 'satellite',
    'onUpdate:basemap': (value) => (props.basemap = value),
    onBasemapChange: (value) => changes.push(value),
  });
  const view = mount(props);
  view.button('地图').click();
  await nextTick();
  assert.equal(
    view.container.querySelectorAll('.basemap-switcher__item').length,
    7,
  );
  view.button('街道图').click();
  await nextTick();
  assert.equal(props.basemap, 'street');
  assert.deepEqual(changes, ['street']);
  assert.equal(view.button('街道图').getAttribute('aria-pressed'), 'true');
  view.dispose();
  const custom = mount({
    checked: { map: true },
    basemapOptions: [{ value: 'local', label: '本地', thumbnail: 'local.png' }],
  });
  assert.ok(custom.button('本地'));
  custom.dispose();
});

test('冻结受控输入不被改写，多个实例隔离，插槽和测距事件可用', async () => {
  let draw = 0,
    clear = 0;
  const checked = Object.freeze({ ranging: true, map: true });
  const events = [];
  const view = mount(
    {
      checked,
      ranging: { toolId: 'ranging', active: true },
      onActivate: (item, value) => events.push([item.value, value]),
      onDraw: () => draw++,
      onClear: () => clear++,
      showFold: false,
      scale: {
        longitude: 0,
        latitude: 0,
        distanceLabel: '100米',
        barWidth: 80,
      },
    },
    {
      before: () => h('span', '前置扩展'),
      default: () => h('span', '默认扩展'),
      extra: () => h('span', '尾部扩展'),
      panels: () => h('span', '外部面板'),
      'map-panel': () => h('span', '自定义地图面板'),
    },
  );
  const other = mount();
  view.button('测距').click();
  await nextTick();
  assert.equal(checked.ranging, true);
  assert.equal(view.button('测距').getAttribute('aria-pressed'), 'true');
  assert.equal(other.button('测距').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(events, [['ranging', false]]);
  assert.equal(view.container.querySelector('.basemap-switcher'), null);
  for (const text of [
    '前置扩展',
    '默认扩展',
    '尾部扩展',
    '外部面板',
    '自定义地图面板',
    '经度 0',
  ])
    assert.ok(view.container.textContent.includes(text));
  const actions = view.container.querySelectorAll('.ranging-actions button');
  actions[0].click();
  actions[1].click();
  assert.equal(draw, 1);
  assert.equal(clear, 1);
  assert.equal(view.container.querySelector('.scale').style.width, '80px');
  view.dispose();
  other.dispose();
});

test('选中状态和折叠支持外部模型回写', async () => {
  const props = reactive({
    checked: {},
    folded: false,
    'onUpdate:checked': (value) => (props.checked = value),
    'onUpdate:folded': (value) => (props.folded = value),
  });
  const view = mount(props);
  view.button('画笔').click();
  await nextTick();
  assert.equal(props.checked.drawTool, true);
  props.checked.drawTool = false;
  await nextTick();
  assert.equal(view.button('画笔').getAttribute('aria-pressed'), 'false');
  view.container.querySelector('button').click();
  await nextTick();
  assert.equal(props.folded, true);
  view.dispose();
});

// 全屏的状态必须来自浏览器事件，不能由点击次数推断。
test('Fullscreen API 进入、退出、Esc 同步、失败上报和清理', async () => {
  let current = null,
    requests = 0,
    exits = 0;
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => current,
  });
  const target = document.createElement('div');
  document.body.append(target);
  target.requestFullscreen = async () => {
    requests++;
    current = target;
    document.dispatchEvent(new dom.window.Event('fullscreenchange'));
  };
  document.exitFullscreen = async () => {
    exits++;
    current = null;
    document.dispatchEvent(new dom.window.Event('fullscreenchange'));
  };
  const states = [],
    errors = [];
  const view = mount({
    fullscreenTarget: target,
    onFullscreenChange: (v) => states.push(v),
    onError: (e) => errors.push(e),
  });
  view.button('全屏').click();
  await nextTick();
  await Promise.resolve();
  await nextTick();
  assert.equal(requests, 1);
  assert.equal(view.button('全屏').getAttribute('aria-pressed'), 'true');
  view.button('全屏').click();
  await nextTick();
  await Promise.resolve();
  await nextTick();
  assert.equal(exits, 1);
  current = target;
  document.dispatchEvent(new dom.window.Event('fullscreenchange'));
  await nextTick();
  current = null;
  document.dispatchEvent(new dom.window.Event('fullscreenchange'));
  await nextTick();
  assert.equal(view.button('全屏').getAttribute('aria-pressed'), 'false');
  target.requestFullscreen = async () => {
    throw new Error('拒绝全屏');
  };
  view.button('全屏').click();
  await nextTick();
  await Promise.resolve();
  assert.equal(errors[0].message, '拒绝全屏');
  view.dispose();
  const count = states.length;
  current = target;
  document.dispatchEvent(new dom.window.Event('fullscreenchange'));
  assert.equal(states.length, count);
  current = null;
  target.remove();
});
test('默认集成拾取与绘制，绘制退出后恢复拾取，无重复宿主点击逻辑', async () => {
  const target = document.createElement('canvas');
  let queries = 0,
    disposed = 0,
    tools = [];
  const view = mount({
    pickOptions: {
      target,
      resolve: () => {
        queries++;
        return { rows: [{ label: '结果', value: 42 }] };
      },
    },
    drawFactory: () => ({
      setTool: (mode) => tools.push(mode),
      clear() {},
      dispose() {
        disposed++;
      },
    }),
  });
  const flush = async () => {
    await nextTick();
    await Promise.resolve();
    await nextTick();
  };
  view.button('拾取').click();
  await flush();
  target.dispatchEvent(new dom.window.MouseEvent('mousemove', { clientX: 20 }));
  await flush();
  assert.equal(queries, 1);
  assert.match(document.querySelector('.map-pick').textContent, /42/);
  view.button('画笔').click();
  await flush();
  assert.equal(tools[0], 'line');
  target.dispatchEvent(new dom.window.MouseEvent('mousemove'));
  await flush();
  assert.equal(queries, 1);
  [...view.container.querySelectorAll('.map-draw button')]
    .find((x) => x.textContent === '退出')
    .click();
  await flush();
  assert.equal(disposed, 1);
  assert.equal(view.button('画笔').getAttribute('aria-pressed'), 'false');
  target.dispatchEvent(new dom.window.MouseEvent('mousemove'));
  await flush();
  assert.equal(queries, 2);
  view.dispose();
});

test('仅 viewer 自动连接默认功能，支持晚传入、包装实例和替换清理', async () => {
  const { markRaw } = await import('vue');
  const {
    Cartesian3,
    EntityCollection,
    Event: CesiumEvent,
    JulianDate,
  } = await import('cesium');
  const makeViewer = () => {
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    return markRaw({
      isDestroyed: () => false,
      entities: new EntityCollection(),
      clock: { currentTime: JulianDate.now() },
      camera: { getPickRay: (p) => p, pickEllipsoid: () => undefined },
      scene: {
        canvas,
        screenSpaceCameraController: { enableInputs: true },
        requestRender() {},
        pick: () => undefined,
        globe: { pick: () => Cartesian3.fromDegrees(120, 30) },
        postRender: new CesiumEvent(),
      },
    });
  };
  const first = makeViewer(),
    second = makeViewer();
  // pendingViewer 模拟扩展实例：init 前没有 cesium 属性，且实例本身不参与响应式代理。
  const pendingViewer = markRaw({});
  const props = reactive({ viewer: pendingViewer });
  const view = mount(props);
  view.button('拾取').click();
  await nextTick();
  assert.equal(first.scene.postRender.numberOfListeners, 0);
  pendingViewer.cesium = first;
  // 普通类实例初始化不会触发 Vue 更新；再次开启工具时应重新解析并连接原生实例。
  view.button('拾取').click();
  await nextTick();
  view.button('拾取').click();
  await nextTick();
  const waitUntil = async (predicate) => {
    for (let i = 0; i < 250; i++) {
      await new Promise((r) => setTimeout(r, 20));
      await nextTick();
      if (predicate()) return;
    }
    assert.fail('默认适配未就绪');
  };
  await waitUntil(() => first.scene.postRender.numberOfListeners === 1);
  // 改为直接传原生实例后仍复用同一连接，避免重复安装拾取监听。
  props.viewer = first;
  await nextTick();
  assert.equal(first.scene.postRender.numberOfListeners, 1);
  first.scene.canvas.dispatchEvent(
    new dom.window.MouseEvent('mousemove', { clientX: 20, clientY: 30 }),
  );
  await nextTick();
  await Promise.resolve();
  await nextTick();
  assert.match(document.querySelector('.map-pick').textContent, /120.000000/);
  view.button('画笔').click();
  await nextTick();
  await waitUntil(() =>
    view.container.querySelector('.map-draw button:not(:disabled)'),
  );
  first.scene.canvas.dispatchEvent(
    new dom.window.MouseEvent('mousedown', {
      clientX: 20,
      clientY: 30,
      button: 0,
      bubbles: true,
    }),
  );
  assert.equal(first.entities.values.length, 1);
  props.viewer = { cesium: second };
  await waitUntil(() => first.entities.values.length === 0);
  assert.equal(first.scene.screenSpaceCameraController.enableInputs, true);
  second.scene.canvas.dispatchEvent(
    new dom.window.MouseEvent('mousedown', {
      clientX: 20,
      clientY: 30,
      button: 0,
      bubbles: true,
    }),
  );
  assert.equal(second.entities.values.length, 1);
  view.dispose();
  assert.equal(second.entities.values.length, 0);
  first.scene.canvas.remove();
  second.scene.canvas.remove();
});
test('viewer 与高级配置同时传入时优先使用覆盖配置', async () => {
  const target = document.createElement('canvas');
  let tools = 0;
  const view = mount({
    viewer: { isDestroyed: () => false },
    pickOptions: {
      target,
      resolve: () => ({ rows: [{ label: '自定义', value: 99 }] }),
    },
    drawFactory: () => ({
      setTool() {
        tools++;
      },
      clear() {},
      dispose() {},
    }),
  });
  view.button('拾取').click();
  await nextTick();
  target.dispatchEvent(new dom.window.MouseEvent('mousemove', { clientX: 1 }));
  await Promise.resolve();
  await nextTick();
  assert.match(document.querySelector('.map-pick').textContent, /自定义99/);
  view.button('画笔').click();
  await nextTick();
  assert.ok(tools > 0);
  view.dispose();
});

/** waitFor 按状态等待异步模块和切换完成，失败时给出对应验收条件。 */
async function waitFor(predicate, message) {
  for (let attempt = 0; attempt < 250; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();
    if (predicate()) return;
  }
  assert.fail(message);
}

/** basemapFixture 使用真实 Cesium 图层集合，避免 WebGL 对工具栏生命周期测试的干扰。 */
async function basemapFixture() {
  const { markRaw } = await import('vue');
  const { Color, ImageryLayerCollection, UrlTemplateImageryProvider } =
    await import('cesium');
  const layers = new ImageryLayerCollection();
  const overlay = layers.addImageryProvider(
    new UrlTemplateImageryProvider({
      url: 'https://example.invalid/overlay/{z}/{x}/{y}.png',
    }),
  );
  const viewer = markRaw({
    isDestroyed: () => false,
    imageryLayers: layers,
    scene: { globe: { baseColor: Color.BLACK }, requestRender() {} },
  });
  const config = {
    tiles: {
      street: {
        typeMap: 'gaode2',
        tile: 'https://example.invalid/street/{z}/{x}/{y}.png',
      },
      satellite: {
        typeMap: 'gaode2',
        tile: 'https://example.invalid/satellite/{z}/{x}/{y}.png',
      },
    },
    windy: {
      tiles: [{ url: 'https://example.invalid/water/{z}/{x}/{y}.png' }],
    },
  };
  // overrides 避免无关拾取/画笔初始化，让测试只观察底图的公开行为。
  const overrides = {
    pickOptions: {
      target: document.createElement('canvas'),
      resolve: () => null,
    },
    drawFactory: () => ({ setTool() {}, clear() {}, dispose() {} }),
  };
  return { viewer, layers, overlay, config, overrides };
}

test('常驻业务面板通过 panels 插槽复用工具栏切换，关闭地图按钮不卸载面板', async () => {
  const f = await basemapFixture();
  const changes = [];
  const props = reactive({ ...f.overrides, viewer: f.viewer, basemapConfig: f.config, basemap:'street',
    'onUpdate:basemap': value => props.basemap=value,
    onBasemapChange: value => changes.push(value),
  });
  const view=mount(props, { 'map-panel':()=>h('span'), panels:({basemap,select,options})=>
    h('button',{class:'business-basemap',onClick:()=>select('windy')},`${basemap}:${options.length}`),
  });
  try {
    await waitFor(()=>f.layers.length===2,'初始底图未就绪');
    const panel=view.container.querySelector('.business-basemap');
    assert.equal(panel.textContent,'street:4');
    panel.click();
    await waitFor(()=>props.basemap==='windy','业务面板未调用控制器');
    assert.deepEqual(changes,['windy']);
    const water=f.layers.get(0);
    view.button('地图').click();await nextTick();
    view.button('地图').click();await nextTick();
    assert.equal(view.container.querySelector('.business-basemap'),panel);
    assert.equal(f.layers.get(0),water);
  } finally {view.dispose();}
});

test('自定义面板连续选择只提交末次请求，模型回写不重复加载，禁用不阻止外部更新', async () => {
  const f = await basemapFixture();
  const changes = [], errors = [];
  const props = reactive({
    ...f.overrides, viewer: f.viewer, basemapConfig: f.config, basemap: 'street', checked: {map:true}, disabled: {},
    'onUpdate:basemap': value => props.basemap = value,
    onBasemapChange: value => changes.push(value), onError: error => errors.push(error),
  });
  const view = mount(props, {'map-panel': ({select}) => h('button', {onClick: () => {
    select('windy'); select('satellite');
  }}, '连续选择')});
  try {
    await waitFor(()=>f.layers.length===2 || errors.length, '初始图层未就绪');
    assert.deepEqual(errors, []);
    let additions = 0;
    const stop = f.layers.layerAdded.addEventListener(()=>additions++);
    view.container.querySelector('.basemap-panel button').click();
    await waitFor(()=>props.basemap==='satellite', '最后一次选择未生效');
    assert.deepEqual(changes,['satellite']);
    assert.equal(additions,1);
    props.disabled={map:true}; await nextTick();
    view.container.querySelector('.basemap-panel button').click();
    await nextTick();
    assert.deepEqual(changes,['satellite']);
    props.basemap='windy';
    await waitFor(()=>f.layers.length===3,'禁用状态下外部模型没有生效');
    assert.deepEqual(changes,['satellite']);
    stop();
  } finally {view.dispose();}
});

test('内置底图自动加载，水系切换成功后回写，关面板/隐藏/折叠不销毁底图', async () => {
  const f = await basemapFixture();
  const errors = [],
    changes = [];
  const props = reactive({
    ...f.overrides,
    viewer: f.viewer,
    basemapConfig: f.config,
    basemap: 'street',
    visibility: {},
    folded: false,
    onError: (error) => errors.push(error),
    'onUpdate:basemap': (value) => (props.basemap = value),
    onBasemapChange: (value) => changes.push(value),
  });
  const view = mount(props);
  try {
    await waitFor(
      () => f.layers.length === 2 || errors.length,
      '初始底图未加载',
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(changes, []);
    assert.equal(view.container.querySelector('.basemap-panel'), null);
    view.button('地图').click();
    await nextTick();
    assert.equal(view.button('高清图'), null);
    view.button('水系图').click();
    await waitFor(
      () => props.basemap === 'windy' || errors.length,
      '水系底图未加载',
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(changes, ['windy']);
    assert.equal(f.layers.length, 3); // 水系瓦片、城市标注、宿主覆盖层。
    const water = f.layers.get(0);
    view.button('地图').click();
    await nextTick();
    assert.equal(view.container.querySelector('.basemap-panel'), null);
    props.visibility = { map: false };
    props.folded = true;
    await nextTick();
    assert.equal(f.layers.get(0), water);
    assert.ok(f.layers.contains(f.overlay));
    props.basemap = '#abc';
    await waitFor(() => f.layers.length === 1, '隐藏面板时外部模型未驱动切换');
    assert.equal(f.viewer.scene.globe.baseColor.toCssHexString(), '#aabbcc');
    assert.deepEqual(changes, ['windy']);
  } finally {
    view.dispose();
  }
  await waitFor(
    () => f.viewer.scene.globe.baseColor.toCssHexString() === '#000000',
    '卸载未恢复背景色',
  );
  assert.equal(f.layers.length, 1);
});

test('底图支持晚传 Viewer、实例替换、配置更新、失败保留状态及移除配置清理', async () => {
  const first = await basemapFixture(),
    second = await basemapFixture();
  const errors = [],
    changes = [];
  const props = reactive({
    ...first.overrides,
    viewer: undefined,
    basemapConfig: first.config,
    basemap: 'street',
    checked: { map: true },
    basemapOptions: [{ value: 'missing', label: '未配置', thumbnail: 'x.png' }],
    onError: (error) => errors.push(error),
    onBasemapChange: (value) => changes.push(value),
    'onUpdate:basemap': (value) => (props.basemap = value),
  });
  const view = mount(props);
  try {
    assert.equal(view.button('未配置').disabled, true);
    props.viewer = { cesium: first.viewer };
    await waitFor(
      () => first.layers.length === 2 || errors.length,
      '晚传 Viewer 未连接',
    );
    assert.deepEqual(errors, []);
    view.button('未配置').click();
    await waitFor(() => errors.length === 1, '无效配置没有错误事件');
    assert.equal(props.basemap, 'street');
    assert.equal(first.layers.length, 2);
    assert.deepEqual(changes, []);
    props.viewer = second.viewer;
    await waitFor(
      () => first.layers.length === 1 && second.layers.length === 2,
      'Viewer 替换未清理旧图层',
    );
    props.basemapConfig = {
      tiles: {
        street: {
          typeMap: 'gaode2',
          tile: 'https://example.invalid/new/{z}/{x}/{y}.png',
        },
      },
    };
    await waitFor(
      () => second.layers.get(0).imageryProvider.url.includes('/new/'),
      '新配置未生效',
    );
    props.basemapConfig = undefined;
    await waitFor(() => second.layers.length === 1, '移除配置未清理');
    view.button('未配置').click();
    await nextTick();
    assert.equal(props.basemap, 'missing');
    assert.deepEqual(changes, ['missing']);
  } finally {
    view.dispose();
  }
});
