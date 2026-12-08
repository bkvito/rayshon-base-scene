# @rayshon/map-switcher

Vue 3 底图切换包，包含选择界面、实例级配置、普通瓦片/单色/水系底图切换及资源清理。
服务地址、令牌和水系标注数据均由宿主提供，不读取应用环境变量。
当前版本 `0.1.0-alpha.3`，仅本地打包，未发布 npm。

## 安装

```sh
npm install ./rayshon-map-switcher-0.1.0-alpha.4.tgz vue@3.5.26 cesium@1.140.0 rayshon-cesium-expander@1.22.4 rxjs@^7.4.0 simplify-js@^1.2.4
```

托管底图使用 Cesium 1.140.0 和 rayshon-cesium-expander 1.22.4。仅展示 `BasemapSwitcher` 的纯 Vue 宿主可省略两者。组合场景可使用 `useBasemapBinding` 将控制器和地形绑定到自己的 Vue 作用域，再将绑定交给工具栏。
宿主负责 Cesium 的静态资源路径、CSS 和 Viewer 创建。请设置 `baseLayer: false`，避免默认影像与包管理的底图叠加。

## 直接接入：传入 Viewer 与配置

```vue
<script setup lang="ts">
import { shallowRef } from 'vue';
import type { Viewer } from 'cesium';
import { CesiumBasemapSwitcher, type BasemapConfig } from '@rayshon/map-switcher';
import '@rayshon/map-switcher/style.css';

// viewer 在地图初始化后赋值；使用扩展 Viewer 时传入扩展实例的 .cesium。
const viewer = shallowRef<Viewer>();
const selected = shallowRef('street');
// config 是宿主的服务配置；替换整个对象可重新加载当前底图。
const config: BasemapConfig = {
  // 可选，指向包含 layer.json 的三维地形服务目录。
  terrainUrl: '/maps/terrain',
  tiles: {
    street: {
      typeMap: 'gaode2',
      tile: 'https://your-map-service/street/{z}/{x}/{y}.png',
      tileLabel: 'https://your-map-service/labels/{z}/{x}/{y}.png',
      style: { brightness: 1, contrast: 1.2, gamma: 0.8 },
    },
  },
  windy: {
    backgroundColor: '#a1beda',
    tiles: [
      { url: 'https://your-map-service/bmap-hdr/grayland/{z}/{x}/{y}.png', maximumLevel: 18 },
      { url: 'https://your-map-service/bmap-hdr/darkmap-retina/{z}/{x}/{y}.png', maximumLevel: 18 },
    ],
  },
};
// 地图初始化完成后执行：viewer.value = yourCesiumViewer。
function onError(error: unknown) { console.error('底图切换失败', error); }
</script>

<template>
  <CesiumBasemapSwitcher v-model="selected" :viewer="viewer" :config="config" @error="onError" />
</template>
```

组件在 Viewer 就绪时自动加载 `modelValue`，用户选择后自动切换并在成功后发出 `update:modelValue`、`change`。
外部修改 `modelValue` 也会切换地图；初始化和外部更新不发出 `change`。
失败通过 `error` 事件报告，用户点击失败时不更新选中值。瓦片后续 HTTP 请求失败由 Cesium 的 provider 错误事件报告，不等同于图层创建失败。
组件卸载会清理自身图层，不销毁 Viewer。未配置的默认选项自动隐藏；可传 `options` 覆盖。
配置按对象引用监听；修改配置后请传入新对象。Viewer 使用 `shallowRef` 或 `markRaw`。

配置 `terrainUrl` 后，底图列表最左侧会显示“三维地形”卡片。默认关闭，点击加载 Cesium 地形，再次点击恢复之前的地表。切换影像底图会保留地形状态。使用 `v-model:terrain-enabled` 可从宿主读写开关，地形服务初始化失败时开关自动关闭，并发出 `error`。本项目从 `VITE_MAP_TERRIAN_URL` 对应的数据根目录取 `terrain/` 子目录。

## 使用现有 cesium.conf.ts

```ts
import conf from './cesium.conf';
import type { BasemapConfig } from '@rayshon/map-switcher';

// 配置结构可直接复用 TilePathMap；水系瓦片另行传入。
const config: BasemapConfig = {
  tiles: conf.TilePathMap,
  windy: { tiles: [{ url: '/maps/water/{z}/{x}/{y}.png' }] },
};
```

`tiles` 的键对应选项的 `value`。条目支持 `tile`、可选 `tileLabel`、`typeMap`、`format`、`formatLabel`、`params`、`style`。

| typeMap | 服务格式 |
| --- | --- |
| 省略或 tianditu | WMTS，沿用扩展库的 4326/3857 配置 |
| gaode | TMS，使用 TileMapServiceImageryProvider.fromUrl |
| gaode2 | XYZ URL 模板 |
| baidu | 扩展库百度瓦片适配器 |
| mapbox | 扩展库矢量瓦片，传入 params.style |

水系图固定标识为 `windy`。`windy.tiles` 按顺序叠加，每层可传 `maximumLevel` 和 `style`。
`windy.labels.load(x, y, level)` 可返回 Promise，内容为 `{ name, lon, lat, type? }[]`，经纬度使用角度。
未提供标注加载函数时返回空列表，不请求任何默认标注服务。
`showLabels` 控制普通标注，默认 false；`showWindyLabels` 控制水系标注，默认 true。
`#RGB` 或 `#RRGGBB` 选择值使用地球背景色，清理控制器自己的影像层。

## 已有业务逻辑：使用控制器

```ts
import { createBasemapController } from '@rayshon/map-switcher';

// controller 由地图生命周期持有，同一 Viewer 只创建一个底图控制器。
const controller = createBasemapController({ viewer: yourCesiumViewer, config });
await controller.switchTo('windy');
await controller.switchTo('street');
await controller.switchTo('#0d1631');
controller.setLabels(true);
controller.setWindyLabels(false);
controller.setConfig(nextConfig);
await controller.switchTo('street');
// 在宿主 Viewer 销毁前等待底图清理。
await controller.destroy();
```

`switchTo` 返回 true 表示已提交；快速切换时，被更新请求替代的调用返回 false；配置错误或创建失败会 reject。
`setConfig` 只更新实例配置并取消过期请求，需要调用 `switchTo` 重新加载。
控制器按顺序创建图层，成功后替换旧底图；失败保留旧底图。只清理自身图层，保留业务覆盖层并将底图放到它们下方。
请勿同时使用 `viewer.tile.toggleTile()` 管理同一底图，也不要同时对同一 Viewer 使用托管组件和另一控制器。
当前项目由 MapToolbar 内部使用此 API；MapTools 仅通过工具栏插槽提交选择。`src/conf/basemap.conf.ts` 复用 `cesium.conf.ts` 并集中提供水系地址和色调。
边界颜色、建筑和高度自适应仍由宿主维护。

## 仅使用选择界面（兼容原版本）

`BasemapSwitcher` 保留原有纯 UI 行为：`modelValue` 必传，`options`、`disabled` 可选，发出 `update:modelValue` 和 `change`。
它不自动加载地图；宿主监听一次 `change` 调用控制器即可。
`BasemapOption` 包含 `value`、`label`、`thumbnail`，可选 `kind: 'map' | 'color'`、`disabled`。
默认七项为单色、卫星图、街道图、街道图2、高清图、地形地图、水系图。
纯 UI 组件通过 `show-terrain` 显示最左侧的“三维地形”卡片，通过 `v-model:terrain-enabled` 同步状态。

## 验证与打包

```sh
npm run build
npm test
npm pack
```

产物包含 ESM、类型声明和独立 CSS；Cesium、扩展库和 Vue 不打入包中。
