# @rayshon/pick

独立 Vue 3 拾取组件，无项目 Store、地图单例、接口或 Cesium 运行时依赖。

```vue
<script setup lang="ts">
import { MapPick } from '@rayshon/pick';
import '@rayshon/pick/style.css';
// target 指定地图画布；resolve 接收画布内 CSS 像素和用于取消旧请求的 signal。
const options = { target: () => document.querySelector('canvas'),
  resolve: async ({ position, signal }) => ({ rows: [{ label: 'X', value: position.x }] }) };
</script>
<template><MapPick :options="options" /></template>
```

Props：`active` 默认 true；`options` 含 `target`、`resolve`、可选 `revision` 与 `pinOnClick`（默认 true）。修改 revision 会重新查询最后位置；默认固定屏幕采样点；提供 `captureAnchor`、`projectAnchor` 和 `subscribeViewChange` 可固定地理位置并随地图相机移动，订阅需返回清理函数。取消固定后恢复跟随鼠标。

目标 getter 的晚创建需通过响应式 ref 或 reactive 字段触发更新。异步 resolver 即使忽略 signal，过期结果也不会写回。退出、目标切换及卸载释放监听并取消请求。鼠标移出时清空未固定面板。

事件：`result(PickResult | null)`、`error(unknown)`。默认插槽接收 `{ result, pinned, loading }`，可替换结果内容。

`sampleGrids(grids, [longitude, latitude])` 提供可选行优先格点查询；startPoint/endPoint 是单元格外边界，支持递减轴，终点边界不包含。解码约定 `(raw - offset) / scale`；无效值不返回。投影和产品格式化由调用方提供。

`useMapPick` 供其他 Vue 界面复用相同生命周期。

## 默认 Cesium 适配（alpha.1）

```ts
import { createCesiumPickOptions } from '@rayshon/pick/cesium';
const options = createCesiumPickOptions(viewer);
```

只需原生 Cesium Viewer，即可查询地理坐标、Entity 简单属性和 3D Tiles 属性。仓外验收使用 Vue 3.5.44 和 Cesium 1.140.0。传入 Viewer 的默认工具栏会自动调用此适配器，纯 UI 入口可省略 Cesium，两种用法均可省略扩展库。

## 浮层定位（alpha.2）

提示框通过 Vue Teleport 挂到 `body`，按视口 CSS 像素定位，避免工具栏祖先的 `transform` / `scale()` 造成偏移。默认插槽、事件和卸载清理保持不变。定制样式请使用全局 `.map-pick` 选择器，祖先 scoped 样式和局部 CSS 变量不会随 Teleport 继承。地图画布本身仍应放在不缩放的容器中。

为单个拾取组件传入 `panel-class`，可在同名全局类上设置 `--map-pick-background`、`--map-pick-min-width` 等变量，为该组件的浮层单独指定主题。
