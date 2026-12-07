# @rayshon/vue-selected-layers

Vue 3 已选图层模块。提供列表、完整面板、无状态适配 hook 和 TypeScript 类型。
当前仅在 `packages` 本地维护，`private: true` 阻止误发布；没有执行 npm publish。

## 边界

- `SelectedLayerList`：列表展示，接收 items，发出 toggle(key)、remove(key)。
- `SelectedLayersPanel`：标题栏和列表，额外提供 clear、close、update:visible 事件。
- `useSelectedLayers`：连接宿主状态及更新/删除动作；不创建全局 store。
- 运行时只依赖 Vue >= 3.5，不依赖 Pinia、Cesium、Ant Design、dayjs、全局字体或 `@/` 别名。
- 雷达互斥、地图显隐/销毁、数据请求、时间线、缓存、卷帘规则由宿主处理。包不会直接操作地图。
- 完整面板采用普通文档流，不自带拖拽；定位或拖拽由宿主包装。现有项目保留原 Panel，因此拖拽入口不变。

## 本地构建和打包

```sh
cd packages/vue-selected-layers
npm install
npm run build
npm test
npm pack
```

独立预览：在包目录运行 `node node_modules/vite/bin/vite.js`，打开 `/demo.html`。

`npm pack` 生成 `rayshon-vue-selected-layers-0.1.0-alpha.0.tgz`，不会上传注册表。
其他项目安装该本地 tgz 后使用：

```sh
npm install /path/to/rayshon-vue-selected-layers-0.1.0-alpha.0.tgz
```

## 最小接入示例

```vue
<script setup lang="ts">
import { reactive, ref } from 'vue';
import { SelectedLayersPanel, useSelectedLayers } from '@rayshon/vue-selected-layers';
import type { SelectedLayerMap } from '@rayshon/vue-selected-layers';
import '@rayshon/vue-selected-layers/style.css';

// visible 控制面板开关，不影响图层状态。
const visible = ref(true);
// layers 是宿主唯一状态源，键名用于关联地图上的实际图层。
const layers = reactive<SelectedLayerMap>({
  radar: { label: '组合回波', group: '天气雷达', checked: true, date: new Date() },
});
const { items, toggle, remove, clear } = useSelectedLayers({
  getItems: () => layers,
  update: (key, patch) => {
    Object.assign(layers[key], patch);
    // 在这里调用宿主地图的显隐接口，或让已有 watcher 监听 checked。
  },
  remove: (key) => {
    // 在这里销毁实际图层，或由已有 watcher 响应删除。
    delete layers[key];
  },
});
</script>

<template>
  <SelectedLayersPanel v-model:visible="visible" :items="items"
    @toggle="toggle" @remove="remove" @clear="clear" />
</template>
```

已有 Pinia/store 可直接把 getItems、update、remove 绑定其动作；不用复制状态。

## API

`items` 是 `Record<string, SelectedLayerItem>`，键必须稳定。字段均可选：

| 字段 | 含义 |
| --- | --- |
| label / group | 主标题 / 产品组 |
| checked | 图层是否开启，缺省关闭 |
| display | 是否展示条目，显式 false 隐藏；与 checked 独立 |
| date | Date、字符串或毫秒时间戳，本地时区 HH:mm，无效/缺失为 --:-- |
| timeRange | 时间段文本，默认优先于 date |

两个组件均支持 `emptyText`、`formatTime(item)`；自定义 formatTime 时由宿主决定完整时间文本。
完整面板额外支持 `title`（默认已选图层）和 `visible`（默认 true）。
组件只发事件，不修改 items。关闭只更新 visible，清空需要绑定 clear。
hook 的 clear 删除所有项，包括 display:false；若只想清空可见项，应自行提供 clear 处理函数。

样式通过 `--rsl-width`、`--rsl-max-height`、`--rsl-color`、`--rsl-background`、`--rsl-hover-color` 定制。
自定义面板外壳时只使用 SelectedLayerList 即可。

## 本仓库集成

`src/components/dynamicComponents/SelectedPanel` 作为业务适配层直接引用包源码，
保留原 Panel、全局关闭事件、位置与 selectedStore；业务调用方无需修改。
包的独立构建生成 ESM、CSS 和类型声明；发布产物不含源码路径或宿主引用。
本地开发配置将 Vue 去重，避免包开发依赖与宿主产生两份 Vue 实例。

未来发版前需确认包名归属、许可证和版本，再移除 private；本次不执行该流程。
