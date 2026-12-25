const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
// 测试直接编译独立目录，避免 Vite 别名掩盖对原项目的依赖。
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
};
const { ref, effectScope, nextTick } = require('vue');
const { useAsyncData, useTimeline, useHeightAxis } = require('../src/index.ts');
const { createLoader, matcher } = require('../src/loader.ts');
(async () => {
  // 用最小原语替身验证生命周期，不需要启动 WebGL 或复制业务 Store。
  const Module = require('node:module');
  const originalLoad = Module._load;
  const instances = [];
  class Primitive {
    static terrainInstalled = null;
    static installTerrain(terrain) {
      Primitive.terrainInstalled = terrain;
    }
    constructor(options) {
      this.options = options;
      this.destroyed = false;
      this.canvasEntity = { rectangle: {} };
      this.switches = [];
      this.listeners = new Map();
      instances.push(this);
    }
    update(options) {
      this.options = { ...this.options, ...options };
    }
    changeHeight(index) {
      this.height = index;
    }
    changeData(data) {
      this.data = data;
    }
    switchRadar(payload) {
      this.switches.push(payload);
    }
    changeElevation(value) {
      this.elevation = value;
    }
    changeAzimuth(value) {
      this.azimuth = value;
    }
    changePPIOpacity(value) {
      this.ppiOpacity = value;
    }
    changeRHIOpacity(value) {
      this.rhiOpacity = value;
    }
    changeViewType(value) {
      this.viewType = value;
    }
    changeCenterVisible(value) {
      this.centerVisible = value;
    }
    changeRadarCircle(value) {
      this.radarCircle = value;
    }
    addEventListener(event, fn) {
      this.listeners.set(event, fn);
    }
    removeEventListener(event) {
      this.listeners.delete(event);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  Module._load = function (name, ...args) {
    return name === 'rayshon-cesium-expander'
      ? {
          LayerPrimitive: Primitive,
          Wind: Primitive,
          Mark: Primitive,
          SingleRadarPrimitive: Primitive,
        }
      : originalLoad.call(this, name, ...args);
  };
  const { useLayerPrimitive } = require('../src/layers/renderers/useLayerPrimitive.ts');
  const { useWindApi } = require('../src/layers/renderers/useWindApi.ts');
  const { useSingleRadarPrimitive } = require('../src/layers/renderers/useSingleRadarPrimitive.ts');
  Module._load = originalLoad;
  const renderScope = effectScope();
  const grid = ref(null),
    visible = ref(true),
    colors = ref('first');
  const raster = renderScope.run(() =>
    useLayerPrimitive({
      viewer: {},
      data: grid,
      enabled: visible,
      colorConfig: colors,
    }),
  );
  const stableArray = raster.layer;
  grid.value = { data: [1] };
  await nextTick();
  assert.equal(raster.layer.length, 1);
  const primitive = raster.layer[0];
  colors.value = 'second';
  await nextTick();
  assert.equal(primitive.options.colorConfig, 'second');
  visible.value = false;
  await nextTick();
  assert(primitive.destroyed);
  assert.equal(stableArray.length, 0);
  visible.value = true;
  await nextTick();
  const replacement = raster.layer[0];
  renderScope.stop();
  assert(replacement.destroyed);
  const windScope = effectScope();
  const windData = ref(null),
    windVisible = ref(true);
  const wind = windScope.run(() =>
    useWindApi({
      data: windData,
      enabled: windVisible,
      config: ref({ viewer: {} }),
      heightIndex: ref(0),
      elevation: ref(50),
    }),
  );
  windData.value = { heightList: [10] };
  await nextTick();
  assert.equal(wind.layer.value.canvasEntity.rectangle.height, 50);
  const windPrimitive = wind.layer.value;
  windVisible.value = false;
  await nextTick();
  assert(windPrimitive.destroyed);
  assert.equal(wind.layer.value, null);
  windScope.stop();
  const { useMark } = require('../src/layers/renderers/useMarkApi.ts');
  const markScope = effectScope(),
    markModel = ref('a');
  const mark = markScope.run(() =>
    useMark({
      id: 'one',
      model: markModel,
      dataList: [],
      viewer: {},
      checkedCallback() {},
    }),
  );
  assert(mark.markLayer.value);
  const firstMark = mark.markLayer.value;
  markModel.value = 'b';
  await nextTick();
  assert(firstMark.destroyed);
  assert.notEqual(mark.markLayer.value, firstMark);
  const secondMark = mark.markLayer.value;
  markScope.stop();
  assert(secondMark.destroyed);
  assert.equal(mark.markLayer.value, null);
  const initialScope = effectScope(),
    height = ref(0),
    elevation = ref(10),
    config = ref({ viewer: {} });
  const initialWind = initialScope.run(() =>
    useWindApi({
      data: ref({ heightList: [10] }),
      enabled: ref(true),
      config,
      heightIndex: height,
      elevation,
    }),
  );
  assert(initialWind.layer.value);
  height.value = 2;
  await nextTick();
  assert.equal(initialWind.layer.value.height, 2);
  elevation.value = 90;
  await nextTick();
  assert.equal(initialWind.layer.value.canvasEntity.rectangle.height, 90);
  const oldWind = initialWind.layer.value;
  config.value = { viewer: {}, flowSpeed: 2 };
  await nextTick();
  assert(oldWind.destroyed);
  assert.equal(initialWind.layer.value.options.flowSpeed, 2);
  initialScope.stop();
  assert(
    matcher(new Date(0), [new Date(0).toISOString()], 'both', 60) instanceof
      Date,
  );
  let removed = 0,
    flashed;
  const fakeCesium = {
    createGuid: () => 'icon-test',
    BillboardCollection: class {
      removeAll() {}
      destroy() {}
      isDestroyed() {
        return false;
      }
    },
    ScreenSpaceEventHandler: class {
      setInputAction() {}
      destroy() {}
    },
    ScreenSpaceEventType: { MOUSE_MOVE: 1 },
  };
  Module._load = function (name, ...args) {
    return name === 'cesium'
      ? fakeCesium
      : originalLoad.call(this, name, ...args);
  };
  const { useIconApi, IconPrimitive } = require('../src/rayshon-api.ts');
  Module._load = originalLoad;
  const realFlash = IconPrimitive.prototype.setFlash;
  IconPrimitive.prototype.setFlash = function (value) {
    flashed = value;
    return realFlash.call(this, value);
  };
  const iconScope = effectScope(),
    flash = ref(false);
  const icon = iconScope.run(() =>
    useIconApi({
      viewer: {
        scene: {
          primitives: {
            remove() {
              removed++;
            },
          },
          canvas: {},
        },
      },
      data: ref([]),
      flash,
      popup: false,
    }),
  );
  assert(icon.iconLayer.value);
  flash.value = true;
  await nextTick();
  assert.equal(flashed, true);
  iconScope.stop();
  assert.equal(icon.iconLayer.value, null);
  assert.equal(removed, 1);
  const {
    useColorMapLayer,
    useWindLayer,
    useIconLayer,
  } = require('../src/platform.ts');
  const platformScope = effectScope(),
    query = ref('first'),
    platformEnabled = ref(true);
  const platformRequests = [];
  const combined = platformScope.run(() =>
    useColorMapLayer({
      viewer: {},
      query,
      enabled: platformEnabled,
      colorConfig: ref({ min: 0, max: 1, mode: 'linear', list: [] }),
      load: (key, signal) =>
        new Promise((resolve) =>
          platformRequests.push({ key, signal, resolve }),
        ),
    }),
  );
  assert.equal(platformRequests.length, 1);
  query.value = 'second';
  await nextTick();
  assert(platformRequests[0].signal.aborted);
  platformRequests[1].resolve({ data: [2] });
  await nextTick();
  await nextTick();
  assert.equal(combined.layer.length, 1);
  platformRequests[0].resolve({ data: [1] });
  await nextTick();
  assert.deepEqual(combined.data.value.data, [2]);
  platformEnabled.value = false;
  await nextTick();
  await nextTick();
  assert.equal(combined.layer.length, 0);
  platformEnabled.value = true;
  await nextTick();
  assert.equal(platformRequests.length, 3);
  platformScope.stop();
  assert(platformRequests[2].signal.aborted);
  const directScope = effectScope();
  const directWind = directScope.run(() =>
    useWindLayer({
      data: ref({ heightList: [20] }),
      config: ref({ viewer: {} }),
      heightIndex: ref(0),
      elevation: ref(20),
    }),
  );
  assert(directWind.layer.value);
  assert.deepEqual(directWind.heightData.value, [20]);
  directScope.stop();
  assert.equal(directWind.layer.value, null);
  let attached = 0;
  const iconLayerScope = effectScope();
  iconLayerScope.run(() =>
    useIconLayer({
      data: ref([]),
      popup: false,
      viewer: {
        scene: {
          canvas: {},
          primitives: {
            add() {
              attached++;
            },
            remove() {},
          },
        },
      },
    }),
  );
  assert.equal(attached, 1);
  iconLayerScope.stop();
  const directory = path.resolve(__dirname, '../src');
  for (const file of fs.readdirSync(directory, { recursive: true })) {
    if (!file.endsWith('.ts')) continue;
    const filename = path.join(directory, file);
    const source = fs.readFileSync(filename, 'utf8');
    assert(!/import\.meta/.test(source), file + ' 依赖宿主构建环境');
    for (const { fileName: specifier } of ts.preProcessFile(source).importedFiles) {
      assert(!specifier.startsWith('@/'), file + ' 引用了项目别名 ' + specifier);
      if (!specifier.startsWith('.')) continue;
      // 跨层引用可以经过父目录，按源文件解析后检查最终目标是否仍在包内。
      const target = path.resolve(path.dirname(filename), specifier);
      const relative = path.relative(directory, target);
      assert(
        relative !== '..' && !relative.startsWith('..' + path.sep),
        file + ' 引用了源码目录外的模块 ' + specifier,
      );
    }
  }
  const input = ref(0);
  const pending = [];
  const scope = effectScope();
  const result = scope.run(() =>
    useAsyncData(
      [input],
      (signal) =>
        new Promise((resolve, reject) =>
          pending.push({ resolve, reject, signal }),
        ),
      () => input.value > 0,
    ),
  );
  input.value = 1;
  await nextTick();
  input.value = 2;
  await nextTick();
  assert(pending[0].signal.aborted);
  pending[1].resolve('new');
  await nextTick();
  pending[0].resolve('old');
  await nextTick();
  assert.equal(result.data.value, 'new');
  input.value = 3;
  await nextTick();
  pending[2].reject(new Error('failed'));
  await nextTick();
  assert(result.error.value instanceof Error);
  assert.equal(result.loading.value, false);
  input.value = 4;
  await nextTick();
  scope.stop();
  pending[3].resolve('after dispose');
  await nextTick();
  assert.equal(result.data.value, undefined);
  const requestMap = new Map();
  const requests = [];
  const loader = createLoader(
    {
      productName: 'test',
      path: '/data',
      direction: 'both',
      duration: 60,
      viewType: 'map',
    },
    {
      controllerMap: requestMap,
      api: (params) =>
        new Promise((resolve) => requests.push({ params, resolve })),
    },
    () => [new Date(0)],
    false,
  );
  const first = loader({ currentTime: new Date(0), matches: {} });
  const second = loader({ currentTime: new Date(0), matches: {} });
  assert(requests[0].params.controller.signal.aborted);
  requests[0].resolve(1);
  await first;
  assert.equal(requestMap.get('map'), requests[1].params.controller);
  requests[1].resolve(2);
  await second;
  assert.equal(requestMap.get('map'), null);
  let receive,
    stopped = false;
  const timelineScope = effectScope();
  const timeline = timelineScope.run(() =>
    useTimeline(0, (callback) => {
      receive = callback;
      return () => {
        stopped = true;
      };
    }),
  );
  receive(5);
  assert.equal(timeline.current.value, 5);
  timelineScope.stop();
  assert(stopped);
  const model = ref('');
  const active = ref(true);
  let selected;
  const heightScope = effectScope();
  heightScope.run(() =>
    useHeightAxis(
      model,
      () => ({ a: [100, 200] }),
      (value) => {
        selected = value;
      },
      () => active.value,
    ),
  );
  model.value = 'a';
  await nextTick();
  assert.deepEqual(selected, [100, 200]);
  active.value = false;
  await nextTick();
  assert.equal(selected, undefined);
  heightScope.stop();
  const { useUpdateData } = require('../src/index.ts');
  const updateScope = effectScope(),
    updateTime = ref(new Date(0)),
    updateHeight = ref(100),
    forecast = ref('30'),
    updateEnabled = ref(true);
  const updates = [];
  const updateLoader = ref(
    (request, signal) =>
      new Promise((resolve, reject) =>
        updates.push({ request, signal, resolve, reject }),
      ),
  );
  const updated = updateScope.run(() =>
    useUpdateData({
      loader: updateLoader,
      currentTime: updateTime,
      currentHeight: updateHeight,
      forecastTime: forecast,
      enabled: updateEnabled,
      immediate: true,
    }),
  );
  assert.equal(updates.length, 1);
  assert.equal(updates[0].request.currentTime.getTime(), 0);
  assert.deepEqual(updates[0].request.matches, { height: 100, time: '30' });
  updateHeight.value = 200;
  await nextTick();
  assert(updates[0].signal.aborted);
  updates[1].resolve('latest');
  await nextTick();
  updates[0].resolve('old');
  await nextTick();
  assert.equal(updated.data.value, 'latest');
  forecast.value = '60';
  await nextTick();
  assert.equal(updates[2].request.matches.time, '60');
  updates[2].reject(new Error('network'));
  await nextTick();
  assert(updated.error.value instanceof Error);
  updateTime.value = new Date(1000);
  await nextTick();
  assert.equal(updates[3].request.currentTime.getTime(), 1000);
  updateEnabled.value = false;
  await nextTick();
  assert(updates[3].signal.aborted);
  assert.equal(updated.data.value, undefined);
  updateEnabled.value = true;
  await nextTick();
  assert.equal(updates.length, 5);
  updateScope.stop();
  assert(updates[4].signal.aborted);
  const selectiveScope = effectScope(),
    selectedHeight = ref(10),
    selectedTime = ref(new Date(0)),
    selectedLoader = ref(async () => 'a');
  let selectiveCount = 0;
  selectedLoader.value = async () => {
    selectiveCount++;
    return 'a';
  };
  selectiveScope.run(() =>
    useUpdateData({
      loader: selectedLoader,
      currentTime: selectedTime,
      currentHeight: selectedHeight,
      watchFields: ['currentHeight'],
    }),
  );
  selectedTime.value = new Date(2000);
  await nextTick();
  assert.equal(selectiveCount, 0);
  selectedHeight.value = 20;
  await nextTick();
  assert.equal(selectiveCount, 1);
  selectedTime.value = new Date(NaN);
  selectedHeight.value = 30;
  await nextTick();
  assert.equal(selectiveCount, 1);
  selectiveScope.stop();
  const productHooks = require('../src/index.ts');
  const productScope = effectScope(),
    catalog = ref([]),
    activeGroup = ref('weather'),
    selectedProduct = ref('');
  let colorEvent;
  const group = productScope.run(() =>
    productHooks.useBindProductGroup({
      products: catalog,
      groupName: 'weather',
      defaultValue: 'a',
      activeGroup,
      createLoader: (product) => async (request) => ({
        id: product.identify,
        request,
      }),
    }),
  );
  assert.equal(group.loader.value, undefined);
  catalog.value = [
    { identify: 'a', menuGroup: 'weather' },
    { identify: 'b', menuGroup: 'weather' },
    { identify: 'c', menuGroup: 'other' },
  ];
  await nextTick();
  assert.equal(group.productsGroup.value.length, 2);
  assert.equal(typeof group.loader.value, 'function');
  productScope.run(() => {
    productHooks.useBindSelect(group.model, {
      selected: selectedProduct,
      update: (value) => {
        selectedProduct.value = value;
      },
      immediate: true,
    });
    productHooks.useBindColorBatch(group.model, {
      key: 'weather',
      notify: (event) => {
        colorEvent = event;
      },
      immediate: true,
    });
  });
  assert.equal(selectedProduct.value, 'a');
  assert.equal(colorEvent.value, 'a');
  selectedProduct.value = 'b';
  await nextTick();
  await nextTick();
  assert.equal(group.model.value, 'b');
  assert.equal(colorEvent.value, 'b');
  const realtime = productScope.run(() =>
    productHooks.useRealtimeProduct({
      binding: group,
      currentTime: ref(new Date(0)),
      currentHeight: ref(50),
      immediate: true,
    }),
  );
  await nextTick();
  assert.equal(realtime.data.value.id, 'b');
  activeGroup.value = 'other';
  await nextTick();
  await nextTick();
  assert.equal(group.model.value, '');
  assert.equal(realtime.data.value, undefined);
  productScope.stop();
  const forecastScope = effectScope(),
    base = ref(new Date(0)),
    lead = ref('30');
  const predicted = forecastScope.run(() =>
    productHooks.useForecastProduct({
      group: {
        products: ref([{ identify: 'f', menuGroup: 'forecast' }]),
        groupName: 'forecast',
        defaultValue: 'f',
        createLoader: () => async (request) => request,
      },
      baseTime: base,
      forecastTime: lead,
      currentHeight: ref(100),
      immediate: true,
    }),
  );
  await nextTick();
  assert.equal(predicted.data.value.currentTime.getTime(), 1800000);
  assert.equal(predicted.data.value.matches.time, '30');
  lead.value = '60';
  await nextTick();
  await nextTick();
  assert.equal(predicted.data.value.currentTime.getTime(), 3600000);
  predicted.model.value = '';
  await nextTick();
  await nextTick();
  assert.equal(predicted.data.value, undefined);
  forecastScope.stop();

  // 验证 useSingleRadarPrimitive 生命周期、就地参数更新、空帧清空回波、配置替换重建与事件回传
  const radarScope = effectScope();
  const radarData = ref(null),
    radarEnabled = ref(true),
    radarConfig = ref({ viewer: {}, wallHeight: 20000 }),
    radarColor = ref({ list: [], min: 0, max: 70, mode: 'R' }),
    radarElevation = ref(0.5),
    radarAzimuth = ref(90),
    radarPpiOpacity = ref(0.8),
    radarRhiOpacity = ref(0.9),
    radarViewType = ref(['ppi']),
    radarShowCenter = ref(true),
    radarShowScope = ref(true),
    radarTerrain = ref({ dem: true });
  let draggedAzimuth = -1;
  const singleRadar = radarScope.run(() =>
    useSingleRadarPrimitive({
      data: radarData,
      enabled: radarEnabled,
      config: radarConfig,
      colorConfig: radarColor,
      elevation: radarElevation,
      azimuth: radarAzimuth,
      ppiOpacity: radarPpiOpacity,
      rhiOpacity: radarRhiOpacity,
      viewType: radarViewType,
      showCenter: radarShowCenter,
      showScope: radarShowScope,
      terrain: radarTerrain,
      onAzimuthChange: (az) => {
        draggedAzimuth = az;
      },
    }),
  );
  assert.deepEqual(Primitive.terrainInstalled, { dem: true });
  assert.equal(singleRadar.layer.value, null);
  radarData.value = { data: [1, 2], lon: 113.5, lat: 23.1, radius: 30000 };
  await nextTick();
  const radarInst = singleRadar.layer.value;
  assert(radarInst);
  assert.deepEqual(radarInst.options.center, [113.5, 23.1]);
  assert.deepEqual(radarInst.options.data, [1, 2]);
  assert.deepEqual(radarInst.options.elevationList, []);
  assert.deepEqual(radarInst.options.azimuthList, []);
  assert.deepEqual(radarInst.options.viewType, ['ppi']);
  assert.equal(radarInst.switches.length, 0);
  assert.equal(radarInst.centerVisible, true);
  assert.equal(radarInst.radarCircle, true);

  // 就地更新视觉参数，不重建实例
  radarElevation.value = 1.5;
  radarAzimuth.value = 120;
  radarPpiOpacity.value = 0.5;
  radarRhiOpacity.value = 0.6;
  radarViewType.value = ['ppi', 'rhi'];
  radarShowCenter.value = false;
  radarShowScope.value = false;
  await nextTick();
  assert.equal(singleRadar.layer.value, radarInst);
  assert.equal(radarInst.elevation, 1.5);
  assert.equal(radarInst.azimuth, 120);
  assert.equal(radarInst.ppiOpacity, 0.5);
  assert.equal(radarInst.rhiOpacity, 0.6);
  assert.deepEqual(radarInst.viewType, ['ppi', 'rhi']);
  assert.equal(radarInst.centerVisible, false);
  assert.equal(radarInst.radarCircle, false);

  // 触发方位线拖拽事件
  radarInst.listeners.get('azimuth')({ getValue: () => 135.6 });
  assert.equal(draggedAzimuth, 136);

  // 空时刻 data = null 时保留实例但清空回波
  radarData.value = null;
  await nextTick();
  assert.equal(singleRadar.layer.value, radarInst);
  assert.equal(radarInst.switches[radarInst.switches.length - 1].data, null);

  // 替换 config 触发重建
  radarData.value = { data: [3, 4], lon: 114, lat: 24 };
  await nextTick();
  radarConfig.value = { viewer: {}, wallHeight: 25000 };
  await nextTick();
  assert.equal(radarInst.destroyed, true);
  assert.notEqual(singleRadar.layer.value, radarInst);
  const rebuiltInst = singleRadar.layer.value;

  // 关闭时销毁
  radarEnabled.value = false;
  await nextTick();
  assert.equal(rebuiltInst.destroyed, true);
  assert.equal(singleRadar.layer.value, null);
  radarScope.stop();

  // useLayerPrimitive 多块数组、细粒度渲染选项、prepareNext 与 transitioning 行为验证
  const richInstances = [];
  let pendingResolve = null;
  class RichLayerPrimitive {
    constructor(options) {
      this.options = { ...options };
      this.destroyed = false;
      this.calls = [];
      richInstances.push(this);
    }
    update(options) {
      this.options = { ...this.options, ...options };
      this.calls.push('update');
      if (this.options.dataTransition) {
        return new Promise((resolve) => {
          pendingResolve = resolve;
        });
      }
    }
    updateOpacity(v) {
      this.options.opacity = v;
      this.calls.push(`opacity:${v}`);
    }
    updateColor(c) {
      this.options.colorConfig = c;
      this.calls.push('color');
    }
    switchDataSmoothness(v) {
      this.options.dataSmoothness = v;
      this.calls.push(`smooth:${v}`);
    }
    setDataSmoothnessStrength(v) {
      this.options.dataSmoothnessStrength = v;
      this.calls.push(`strength:${v}`);
    }
    setSpatialFilterRadius(v) {
      this.options.spatialFilterRadius = v;
      this.calls.push(`radius:${v}`);
    }
    switchColorSmoothness(v) {
      this.options.colorSmoothness = v;
      this.calls.push(`colorSmooth:${v}`);
    }
    setColorTransitionWidth(v) {
      this.options.colorTransitionWidth = v;
      this.calls.push(`colorWidth:${v}`);
    }
    switchGaussian(v) {
      this.options.gaussian = v;
      this.calls.push(`gaussian:${v}`);
    }
    changeGaussianNumber(v) {
      this.options.gaussianNumber = v;
      this.calls.push(`gaussianNum:${v}`);
    }
    switchDataTransition(v) {
      this.options.dataTransition = v;
      this.calls.push(`transition:${v}`);
    }
    prepareNextData(grid) {
      this.prepared = grid;
      this.calls.push('prepareNext');
      return true;
    }
    destroy() {
      this.destroyed = true;
    }
  }
  Module._load = function (name, ...args) {
    return name === 'rayshon-cesium-expander'
      ? {
          LayerPrimitive: RichLayerPrimitive,
          Wind: Primitive,
          Mark: Primitive,
          SingleRadarPrimitive: Primitive,
        }
      : originalLoad.call(this, name, ...args);
  };
  delete require.cache[require.resolve('../src/layers/renderers/expander.ts')];
  delete require.cache[
    require.resolve('../src/layers/renderers/useLayerPrimitive.ts')
  ];
  const { useLayerPrimitive: useRichLayer } = require('../src/layers/renderers/useLayerPrimitive.ts');
  Module._load = originalLoad;

  const richScope = effectScope();
  const multiGrid = ref([
    { positions: [120, 28, 121, 29], width: 2, height: 2, data: new Float32Array(4), scale: 1, offset: 0, invalid: -999 },
    { positions: [121, 28, 122, 29], width: 2, height: 2, data: new Float32Array(4), scale: 1, offset: 0, invalid: -999 },
  ]);
  const richEnabled = ref(true);
  const richColor = ref({ min: 0, max: 70, list: [], mode: 'CR' });
  const richOpacity = ref(0.9);
  const richSmooth = ref(false);
  const richRadius = ref(0);
  const richTransition = ref(false);

  const rich = richScope.run(() =>
    useRichLayer({
      viewer: {},
      data: multiGrid,
      enabled: richEnabled,
      colorConfig: richColor,
      opacity: richOpacity,
      dataSmoothness: richSmooth,
      spatialFilterRadius: richRadius,
      dataTransition: richTransition,
    }),
  );

  assert.equal(rich.layer.length, 2);
  assert.equal(rich.layer[0].options.opacity, 0.9);

  // 细粒度渲染选项仅更新 uniform，不重建原语
  richOpacity.value = 0.6;
  richSmooth.value = true;
  richRadius.value = 3;
  richColor.value = { min: 5, max: 75, list: [], mode: 'CR' };
  await nextTick();
  assert.equal(richInstances.length, 2);
  assert.equal(rich.layer[0].options.opacity, 0.6);
  assert.equal(rich.layer[0].options.dataSmoothness, true);
  assert.equal(rich.layer[0].options.spatialFilterRadius, 3);
  assert(rich.layer[0].calls.includes('color'));

  // 预上传下一帧（多块）
  const nextTiles = [
    { positions: [120, 28, 121, 29], width: 2, height: 2, data: new Float32Array(4), scale: 1, offset: 0, invalid: -999 },
    { positions: [121, 28, 122, 29], width: 2, height: 2, data: new Float32Array(4), scale: 1, offset: 0, invalid: -999 },
  ];
  assert.equal(rich.prepareNext(nextTiles), true);
  assert.equal(rich.layer[0].prepared, nextTiles[0]);
  assert.equal(rich.layer[1].prepared, nextTiles[1]);

  // 块数变化（2 -> 1）时销毁旧块并按单块重建
  multiGrid.value = nextTiles[0];
  await nextTick();
  assert.equal(richInstances[0].destroyed, true);
  assert.equal(richInstances[1].destroyed, true);
  assert.equal(rich.layer.length, 1);

  // 开启过渡后 update 返回 Promise，transitioning 自动切换
  richTransition.value = true;
  await nextTick();
  multiGrid.value = { ...nextTiles[0], scale: 2 };
  await nextTick();
  assert.equal(rich.transitioning.value, true);
  pendingResolve();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(rich.transitioning.value, false);

  richScope.stop();
  assert.equal(richInstances[2].destroyed, true);

  // 验证 IconPrimitive 实现 Cesium Primitive 的 isDestroyed() 协议及销毁安全性
  let billboardDestroyed = false;
  let removedFromPrimitives = false;
  let handlerDestroyed = false;
  class FakeBillboardCollection {
    constructor() {
      this.items = [];
    }
    add(item) {
      this.items.push(item);
      return item;
    }
    remove(item) {
      this.items = this.items.filter((i) => i !== item);
    }
    removeAll() {
      this.items = [];
    }
    update() {}
    isDestroyed() {
      return billboardDestroyed;
    }
    destroy() {
      billboardDestroyed = true;
    }
  }
  class FakeScreenSpaceEventHandler {
    setInputAction() {}
    destroy() {
      handlerDestroyed = true;
    }
  }
  Module._load = function (name, ...args) {
    if (name === 'cesium') {
      return {
        createGuid: () => 'icon-guid-1',
        BillboardCollection: FakeBillboardCollection,
        ScreenSpaceEventHandler: FakeScreenSpaceEventHandler,
        ScreenSpaceEventType: { MOUSE_MOVE: 0 },
        Cartesian3: { fromDegrees: (lon, lat, h) => ({ lon, lat, h }) },
      };
    }
    return originalLoad.call(this, name, ...args);
  };
  const iconPrimitivePath = require.resolve('../src/layers/renderers/icon/IconPrimitive.ts');
  delete require.cache[iconPrimitivePath];
  const { IconPrimitive: RealIconPrimitive } = require(iconPrimitivePath);
  Module._load = originalLoad;

  let viewerDestroyed = false;
  const fakeViewer = {
    isDestroyed: () => viewerDestroyed,
    scene: {
      canvas: {},
      primitives: {
        remove(primitive) {
          assert.equal(primitive.isDestroyed(), true);
          removedFromPrimitives = true;
        },
      },
    },
    container: { style: {}, appendChild() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) },
  };
  const iconPrimitive = new RealIconPrimitive({ viewer: fakeViewer, popup: false });
  assert.equal(typeof iconPrimitive.isDestroyed, 'function');
  assert.equal(iconPrimitive.isDestroyed(), false);
  iconPrimitive.destroy();
  assert.equal(iconPrimitive.isDestroyed(), true);
  assert.equal(removedFromPrimitives, true);
  assert.equal(billboardDestroyed, true);
  assert.equal(handlerDestroyed, true);

  // viewer 先销毁时调用 destroy() 不应访问 scene.primitives 导致抛错
  billboardDestroyed = false;
  handlerDestroyed = false;
  viewerDestroyed = true;
  const iconPrimitiveAfterViewer = new RealIconPrimitive({
    viewer: {
      isDestroyed: () => true,
      scene: {
        canvas: {},
        get primitives() {
          throw new Error('viewer already destroyed');
        },
      },
      container: fakeViewer.container,
    },
    popup: false,
  });
  iconPrimitiveAfterViewer.destroy();
  assert.equal(iconPrimitiveAfterViewer.isDestroyed(), true);
  assert.equal(billboardDestroyed, true);

  console.log(
    'PASS: portable dependency boundary, stale results, errors, disposal, request ownership, timeline cleanup, height binding, icon primitive lifecycle',
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
