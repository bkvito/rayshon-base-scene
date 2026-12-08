# @rayshon/toolbar

Vue 3 地图业务工具栏，内置“还原、垂直、测距、拾取、画笔、地图、全屏”。无需传入按钮名称或 `items`。组件不依赖项目 Store、全局图标字体或 Cesium 单例。

## 安装与使用

```sh
pnpm --filter <宿主包名> add @rayshon/toolbar@workspace:*
```

```vue
<script setup lang="ts">
import { MapToolbar } from '@rayshon/toolbar';
import '@rayshon/toolbar/style.css';

// viewer 是应用已有的 Cesium Viewer，或带 .cesium 的扩展 Viewer。
// 地图实例建议通过 shallowRef/markRaw 保存，避免深度响应式代理。
defineProps<{ viewer: import('@rayshon/toolbar').ToolbarViewer }>();
</script>

<template>
  <MapToolbar :viewer="viewer">
    <template #extra><button type="button">扩展工具</button></template>
  </MapToolbar>
</template>
```

`<MapToolbar />` 即可展示全部七个按钮，地图按钮打开内置底图面板；折叠和开关在未绑定状态时由组件自行维护。

## 样式更新（alpha.7）

- 底图面板宽度由 240px 调整为 525px。
- 工具按钮容器不再设置相对定位，面板使用外层定位容器作为参照。
- 内联底图切换组件的选项间距由 10px 调整为 5px。

仓外开发可链接工作区中的 packages/toolbar。

## 内置底图切换（alpha.5）

安装底图运行时（仅事件模式无需 rayshon-cesium-expander）：

```sh
npm install cesium@1.140.0 rayshon-cesium-expander@1.22.4 rxjs@^7.4.0 simplify-js@^1.2.4
```

```vue
<script setup lang="ts">
import { shallowRef } from 'vue';
import { MapToolbar, type BasemapConfig, type ToolbarViewer } from '@rayshon/toolbar';
import '@rayshon/toolbar/style.css';
import conf from './cesium.conf';

// viewer 在地图初始化后由宿主提供；原生 Viewer 和带 .cesium 的扩展实例都可使用。
defineProps<{ viewer?: ToolbarViewer }>();
// selected 必须对应配置中的底图键；也可直接设为 windy 或十六进制单色。
const selected = shallowRef('street');
// 配置完全来自宿主；替换整个对象可重新加载当前底图。
const basemapConfig: BasemapConfig = {
  tiles: conf.TilePathMap,
  showLabels: false,
  showWindyLabels: true,
  windy: {
    backgroundColor: '#a1beda',
    tiles: [
      { url: '/maps/bmap-hdr/grayland/{z}/{x}/{y}.png', maximumLevel: 18 },
      { url: '/maps/bmap-hdr/darkmap-retina/{z}/{x}/{y}.png', maximumLevel: 18 },
    ],
  },
};
function onError(error: unknown) { console.error('地图工具执行失败', error); }
</script>

<template>
  <MapToolbar :viewer="viewer" :basemap-config="basemapConfig"
    v-model:basemap="selected" @error="onError" />
</template>
```

本项目也可直接使用 `createBasemapConfig()`（`src/conf/basemap.conf.ts`），复用现有底图服务、水系地址和色调。
宿主创建 Viewer 时设置 `baseLayer: false`，并按 Cesium 要求配置静态资源路径和 CSS。不要同时让 MapTools、另一底图控制器或 `viewer.tile.toggleTile()` 管理同一 Viewer 的底图。

- Viewer 与配置就绪后立即加载 `basemap`，不需要先打开地图面板；Viewer 可晚传入，建议使用 `shallowRef` / `markRaw`。
- 点击成功后更新 `v-model:basemap` 并发出 `basemap-change`；初始化、配置替换和外部模型更新不发出该点击通知，也不会因模型回写重复加载。
- 关闭底图面板、隐藏地图按钮、折叠工具栏均保留底图，外部模型更新仍可切换；`disabled.map` 只禁止用户选择，不阻止宿主更新模型。
- 工具栏卸载、移除配置或替换 Viewer 时清理旧控制器拥有的底图，保留宿主业务覆盖层，不销毁 Viewer；新 Viewer 自动加载当前选择。
- 快速选择只提交最后一次有效请求。配置错误或图层创建失败通过 `error` 上报，用户点击失败保留旧选中值和底图。瓦片后续 HTTP 请求失败仍由 Cesium provider 处理，不能视作图层构造失败。
- 配置按引用监听，请替换 `basemapConfig` 对象使修改生效。仅传 Viewer 而不传配置时仍使用旧版事件模式。

### 底图配置字段

`BasemapConfig`、`TileSource`、`WindySource`、`LayerStyle` 均可从 `@rayshon/toolbar` 导入。

| 字段 | 含义 |
| --- | --- |
| `tiles` | 按底图标识保存服务配置，兼容 `cesium.conf.ts` 的 `TilePathMap` |
| `tiles[key].tile / tileLabel` | 主瓦片 URL 与可选标注 URL |
| `tiles[key].typeMap` | 省略或 tianditu 为 WMTS；gaode 为 TMS；gaode2 为 XYZ；baidu、mapbox 使用扩展库适配 |
| `format / formatLabel / params` | 沿用扩展库格式参数；mapbox 样式通过 `params.style` 传入 |
| `style` | 可选 brightness、contrast、hue、saturation、gamma、alpha |
| `windy.tiles` | 按顺序叠加的水系瓦片，每项传 url、可选 maximumLevel 和 style |
| `windy.labels.load(x,y,level)` | 可选异步城市标注，返回 `{name,lon,lat,type?}[]`，经纬度单位为度 |
| `showLabels / showWindyLabels` | 普通标注默认 false；水系标注默认 true |

水系图选择值固定为 `windy`；不提供标注加载函数时显示空标注层，不请求默认城市数据服务。单色选择值支持 `#RGB` / `#RRGGBB`。

自定义面板仍使用同一控制器：

```vue
<MapToolbar :viewer="viewer" :basemap-config="basemapConfig" v-model:basemap="selected">
  <template #map-panel="{ basemap, select }">
    <button :aria-pressed="basemap === 'windy'" @click="select('windy')">水系图</button>
  </template>
</MapToolbar>
```

## 工具标识

| 标识 | 名称 | 行为 |
| --- | --- | --- |
| restoreView | 还原 | 每次点击发出命令 |
| topView | 垂直 | 每次点击发出命令 |
| ranging | 测距 | 开关 |
| mouseValue | 拾取 | 开关 |
| drawTool | 画笔 | 开关 |
| map | 地图 | 开关，显示底图面板 |
| fullScreen | 全屏 | 内置 Fullscreen API 切换，状态以浏览器为准 |

还原、垂直和测距通过事件对接宿主。全屏、拾取与画笔由工具栏内部执行：全屏使用浏览器 Fullscreen API；拾取默认集成 @rayshon/pick；画笔默认集成 @rayshon/draw。只需传入 viewer 即可启用默认拾取与绘制，无需在 activate 中重复执行这三个功能。

## Props 与模型

- `viewer: ToolbarViewer`：原生 Cesium Viewer 或 `{ cesium: Viewer }` 扩展实例；自动提供默认拾取与画笔。可晚传入或替换，旧实例的监听和工具图形会清理。
- `visibility: ToolbarVisibility`：按上述标识控制显隐，未配置项全部显示；动态更新即时生效。隐藏按钮不自动停止宿主地图功能。
- `disabled: ToolbarVisibility`：按标识禁用，默认全部可用。
- `checked / v-model:checked: ToolbarChecked`：按标识控制选中状态；未提供的字段由组件内部维护。
- `v-model:folded: boolean`：折叠状态，默认 false。
- `showFold: boolean`：是否显示折叠按钮，默认 true。
- `v-model:basemap: string`：底图选中值，默认 `satellite`。
- `basemapOptions: BasemapOption[]`：自定义底图选项；事件模式默认七种皮肤，内置切换模式只显示配置中存在的默认底图（单色始终可用）。
- `basemapConfig: BasemapConfig`：开启内置底图切换，支持普通瓦片、单色、水系图；与 `viewer` 一起传入。
- `ranging: ToolbarRanging`：测距子面板配置，例 `{ toolId: 'ranging', active: true, drawing: false }`。
- `scale: ToolbarScaleState`：比例尺与经纬度展示。
- `label: string`：无障碍工具组名称，默认“地图工具栏”。

事件：`activate(item, checked)`、`basemap-change(value)`、`draw()`、`clear()`，以及对应模型更新事件。未传 `basemapConfig` 时，底图切换事件需要宿主接入实际图层切换；传入后此事件仅为成功通知，请勿再次执行切换。失败统一通过 `error(error)` 上报。

## 插槽

`before`（工具前）、默认插槽和 `extra`（工具后）、`icon({ item })`、`fold-icon({ folded })`、`map-panel({ basemap, select })`（替换底图面板，通过 `select(value)` 调用统一切换逻辑）、`status`（替换比例尺）、`panels({ basemap, select, options })`（常驻业务面板，复用同一底图控制器）。扩展插槽不受内置工具显隐配置影响。

工具栏通过公开入口依赖 @rayshon/map-switcher、@rayshon/pick 和 @rayshon/draw。宿主导入 `@rayshon/toolbar/style.css` 即可加载三者的界面样式。界面事件模式需要 Vue 3.5；传入 Viewer 时再安装地图运行时。

## 本地构建

在 Monorepo 根目录执行以下命令。Turbo 先构建三个基础包，再生成工具栏产物。

```sh
pnpm install --frozen-lockfile
pnpm exec turbo run build test --filter=@rayshon/toolbar
pnpm exec turbo watch build --filter=@rayshon/toolbar
```

跨仓链接时按宿主包管理器连接 `packages/toolbar`，并让 Vite 对 Vue 去重。工具栏的声明入口为 `dist/index.d.ts`。分发工作区快照时，三个基础包需随工具栏一起提供。

## 从旧包迁移

迁移后从 `@rayshon/toolbar` 导入，工作区目录为 `packages/toolbar`。移除旧 `items` 配置，改用 `visibility`、`checked`、`disabled`；额外按钮通过插槽添加。样式导入改为 `@rayshon/toolbar/style.css`。

## 默认接入（alpha.3）

```vue
<MapToolbar :viewer="viewer" />
```

- 默认拾取：鼠标位置的经度、纬度、高程，以及命中的实体名称、标识、简单属性或 3D Tiles 属性。支持固定地理位置和随相机更新。
- 默认画笔：移动、矩形、椭圆、自由线、颜色、粗细、清空和退出。采用原生 Cesium 适配器，不需要外部传入 BrushPlugin；仅删除本工具创建的图形。
- 纯 UI 工具栏只需要 Vue。内置原生拾取和画笔使用宿主的 `cesium@1.140.0`，按需加载。启用内置底图服务按上文安装 `rayshon-cesium-expander@1.22.4` 及其 peer。三种组合的 Vue 验收版本均为 3.5.44。
- 默认由工具栏创建和释放自己的底图控制器。宿主已持有 `BasemapBinding` 时，可通过 `basemap-binding` 传入，面板直接读取其状态并调用切换动作。卸载工具栏后由宿主继续管理底图和地形。
- `pickOptions`、`drawFactory` 均为可选高级覆盖项，传入时优先于 viewer 生成的默认配置。
- 气象格点等未加载到地图对象中的业务数据，仍通过 pickOptions 接入；默认坐标/实体拾取不要求这些配置。

- `fullscreenTarget`：元素或元素 getter，省略时为 document.documentElement；null 表示目标未就绪。状态以 fullscreenchange 为准，Esc 退出同步更新，失败通过 error 事件上报。
- `pickOptions`（可选）：覆盖默认 @rayshon/pick 配置，包含目标画布、查询函数、数据 revision 等；异步查询可使用 signal 中止网络请求。
- `drawFactory`（可选）：覆盖默认绘制工厂；返回 @rayshon/draw 的 DrawAdapter。可使用内置 createBrushDrawAdapter 适配 BrushPlugin，也可实现其他地图引擎适配器。
- `pick-result`、`fullscreen-change`、`error`：结果/状态/错误通知。`activate` 对内置功能仅作点击通知，勿再执行相同动作。
- 使用受控 `checked` 时必须响应 `update:checked`（推荐 v-model:checked），才能同步画笔面板的“退出”。
- 绘制期间暂停拾取，退出后按原拾取开关恢复。隐藏按钮只控制可见性，不停止已经启用的操作；停用请更新 checked。
- 未传 viewer 且未提供覆盖配置时，不会自动创建地图；等待应用传入实例即可。

alpha.4 内置 `@rayshon/pick@0.1.0-alpha.2`，拾取浮层挂到 body，修复工具栏位于 CSS transform 容器时的定位偏移。

## 绍兴宿主接入示例（alpha.6）

`src/components/platform/Tool/src/index.vue` 通过 `useBasemapBinding` 传入就绪后的原生 Viewer、复用现有服务的 basemapConfig 和 Pinia 底图模型。父级 Viewer 在挂载时初始化，因此绑定在 nextTick 后提供实例。

原有 MapTools 仍通过 panels 插槽常驻，面板的 `basemap-select` 事件连接插槽 `select`；只保留选择界面和边界、建筑、飞行信息等业务，没有自己的底图控制器。关闭面板不卸载控制器，选择成功后工具栏回写 Store。

在线地图、普通标注和城市标注由 Store 更新配置，高度自适应仅更新 Store 的底图标识，边界颜色监听该标识。配置 `basemapConfig.terrainUrl` 后，地图面板提供独立的三维地形开关，默认关闭。宿主的自定义面板通过 `v-model:terrain-enabled` 与工具栏共享开关状态。宿主不监听 basemap-change 再次切换图层。

```vue
<MapToolbar :viewer="toolbarViewer" :basemap-config="basemapConfig" v-model:basemap="basemap">
  <template #map-panel><span /></template>
  <template #panels="{ basemap: selected, select, options }">
    <MapTools v-show="checkedMap" :basemap="selected" :basemap-options="options" @basemap-select="select" />
  </template>
</MapToolbar>
```
