# @rayshon/viewer

基于 `rayshon-cesium-expander` 封装的 Vue 3 独立 Cesium Viewer Hook（`useRayshonViewer`）与极薄无业务 UI 底座组件（`<RayshonViewer>`）。

用于为 `@rayshon/base-scene` 及各类原子能力包（`@rayshon/map-switcher`、`@rayshon/pick`、`@rayshon/draw`、`@rayshon/base-hook` 等）提供统一、干净的地图实例生命周期，**不包含**底图切换、时间轴、工具栏或业务图层面板。

## 依赖与静态资源

- `peerDependencies`：`vue >=3.5.0 <4`、`cesium 1.140.0`、`rayshon-cesium-expander 1.22.5`
- 宿主需部署 Cesium 的 `Workers`、`ThirdParty`、`Assets`、`Widgets` 静态目录，并在入口处配置 `globalThis.CESIUM_BASE_URL`：

```html
<script>globalThis.CESIUM_BASE_URL = '%BASE_URL%cesium/'</script>
```

## 用法一：`<RayshonViewer>` 底座组件

适合快速挂载一个占满父容器的纯净地图画布，并通过默认插槽或 `@ready` 接入底图、拾取、标绘等原子组件：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { RayshonViewer } from '@rayshon/viewer'
import '@rayshon/viewer/style.css'
import { CesiumBasemapSwitcher } from '@rayshon/map-switcher'
import '@rayshon/map-switcher/style.css'

const basemap = ref('satellite')
const basemapConfig = {
  tiles: {
    satellite: { typeMap: 'gaode', tile: '/cesium/Assets/Textures/NaturalEarthII/' },
  },
}
</script>

<template>
  <div style="position: relative; height: 100dvh">
    <RayshonViewer :initial-view="{ longitude: 120.5, latitude: 30.3, height: 900_000 }">
      <template #default="{ viewer }">
        <CesiumBasemapSwitcher v-model="basemap" :viewer="viewer" :config="basemapConfig" />
      </template>
    </RayshonViewer>
  </div>
</template>
```

### Props / Events / Slots / Expose

| 类型 | 名称 | 说明 |
| --- | --- | --- |
| Prop | `initialView` | 初始相机位置 `{ longitude, latitude, height }`（WGS84 度 / 米），缺省为全球视角 |
| Prop | `viewerOptions` | 透传并覆盖默认的 `ExpanderViewer` 构造配置（默认 `baseLayer: false`、`requestRenderMode: true`） |
| Prop | `plugins` | 完全自定义要安装的 `ViewerPlugin[]`；省略时使用 `DEFAULT_VIEWER_PLUGINS` |
| Prop | `extraPlugins` | 在默认 6 个内置插件之后追加的扩展插件（仅在未传 `plugins` 时生效） |
| Prop | `debug` | 透传给 `ExpanderViewer.init(container, debug)`，默认 `false` |
| Prop | `minimumZoomDistance` | 相机最小缩放距离（米），默认 `200` |
| Prop | `ariaLabel` | 画布容器 `aria-label`，默认 `'三维地图'` |
| Event | `@ready` | Viewer 初始化完成后触发，载荷为 `Cesium.Viewer` |
| Event | `@error` | 初始化或渲染异常时触发，载荷为错误提示文本 `string` |
| Slot | `default` | 作用域 `{ viewer, ready, error, resetView, lookDown }` |
| Expose | — | `viewerRef`、`ready`、`error`、`resetView`、`lookDown` |

## 用法二：`useRayshonViewer` Hook

适合需要自行控制容器 DOM 结构（例如使用 `<Teleport>` 移动画布）的宿主或组合组件（`@rayshon/base-scene` 的 `<BaseMap>` 即基于此 Hook）：

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useRayshonViewer } from '@rayshon/viewer'
import '@rayshon/viewer/style.css'

const container = useTemplateRef<HTMLElement>('container')
const { ready, error, viewerRef, resetView, lookDown } = useRayshonViewer(container, {
  initialView: { longitude: 120.5, latitude: 30.3, height: 900_000 },
})
</script>

<template>
  <div ref="container" style="width: 100%; height: 100%" />
</template>
```

- 第二个参数 `options` 可选，既支持传入 `UseRayshonViewerOptions` 对象，也支持简写为 `() => InitialView | undefined` getter。
- 默认安装 `DEFAULT_VIEWER_PLUGINS`：`CameraPlugin`、`CursorPlugin`、`RangingPlugin`、`MouseValuePlugin`、`ProductBox`、`BoundaryPlugin`。
- 默认关闭 `baseLayer`（`baseLayer: false`），避免与 `@rayshon/map-switcher` 重复加载底图；单独使用时可配合 `useBasemapBinding` / `CesiumBasemapSwitcher`，或通过 `viewerOptions.baseLayer` 覆盖。
- 卸载时遵循安全清理时序：`onBeforeUnmount` 先置空 `viewerRef` 通知下游图层与交互适配器释放资源，`onUnmounted` 再销毁 `ExpanderViewer`。

## 与 `@rayshon/base-scene` 的选型

- 需要**开箱即用的完整业务地图**（内置工具栏、时间轴、色标、已选图层与拾取联调）：直接使用 `@rayshon/base-scene` 的 `<BaseMap>`。
- 需要**无业务 UI 壳子的纯净 Viewer 底座**，自行按需组合底图切换、拾取、标绘或图层 Hook：直接使用 `@rayshon/viewer`。
