# @rayshon/draw

独立 Vue 3 绘制面板，内置移动、矩形、椭圆、画笔、颜色、粗细、清空和退出。无全局组件、Store、事件总线或地图单例依赖。

```vue
<script setup lang="ts">
import { MapDraw, createBrushDrawAdapter } from '@rayshon/draw';
import { BrushPlugin } from 'rayshon-cesium-expander';
import '@rayshon/draw/style.css';
// viewer 为应用已有的原生 Cesium Viewer；工厂只在启用时调用，每次返回独立实例。
const factory = () => createBrushDrawAdapter(
  () => new BrushPlugin(viewer), viewer.scene.screenSpaceCameraController,
);
</script>
<template><MapDraw :factory="factory" /></template>
```

通过 `v-model:active` 控制启停；默认 true。工厂缺失时展示“尚未连接地图”并禁用绘制操作。

也可以直接实现 `DrawAdapter`：`setTool(mode, { color, size })`、`clear()`、`dispose()`，接入其他地图引擎。SDK 由应用持有，不在组件包中重复安装。

关闭、工厂替换、卸载会释放适配器。Brush 适配器销毁图形和专属输入处理器，恢复进入绘制前的相机交互权限。`clear` 只清空当前实例创建的图形。样式和选中模式按组件实例独立维护。

事件：`error(unknown)`、`clear()`、`change(mode)`、`update:active(boolean)`。

## 默认 Cesium 适配（alpha.1）

```ts
import { createCesiumDrawAdapter } from '@rayshon/draw/cesium';
const factory = () => createCesiumDrawAdapter(viewer);
```

原生适配器通过独立事件处理器和唯一 Entity 实现矩形、椭圆、自由线。矩形/椭圆以屏幕拖动范围投影地表；拖动期间锁定相机，抬起、失焦或退出时恢复原权限。清空/销毁只操作本实例图形。仓外验收使用 Vue 3.5.44 和 Cesium 1.140.0。工具栏传入 viewer 时自动加载原生适配器，只有选用上面的 BrushPlugin 示例时才需要扩展库。
