# @rayshon/vue-color-batch

独立 Vue 3 色标组件包，主体是颜色条、刻度、名称和单位，运行时只依赖 Vue >= 3.5。无需 Pinia、Vue Router、事件总线、全局注册、拖拽指令或地图引擎。
当前为本地 alpha 版本，保留 private: true；只生成安装包，不发布 npm。

## 构建与安装

```sh
npm ci
npm pack
```

在其他项目中安装生成的文件：

```sh
npm install /path/to/rayshon-vue-color-batch-0.1.0-alpha.0.tgz
```

## 首选入口：单条色标 ColorBar

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { ColorBar, type LegendData } from '@rayshon/vue-color-batch';
import '@rayshon/vue-color-batch/style.css';
// legend 是当前页面拥有的色表，点击通过 v-model 返回新对象。
const legend = ref<LegendData>({ name: '温度', unit: '℃', list: [
  { value: 0, color: 'blue' }, { value: 30, color: 'red' },
] });
</script>
<template><ColorBar v-model:data="legend" :cross="true" /></template>
```

## 多条色标：ColorGroup

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { ColorGroup, type LegendData, type LegendToggle } from '@rayshon/vue-color-batch';
import '@rayshon/vue-color-batch/style.css';
// colors 是页面的色表目录；选择项 value 对应目录键名。
const colors = ref<Record<string, LegendData>>({ temperature: {
  name: '温度', list: [{value: 0, color: 'blue'}, {value: 30, color: 'red'}],
} });
function onToggle(change: LegendToggle) {
  // 如需地图联动，在这里调用本项目图层的方法；组件自身不认识地图或产品类型。
  console.log(change);
}
</script>
<template>
  <ColorGroup v-model:color-data="colors" :cross="true"
    :data="[{key: 'layer1', value: 'temperature'}]" @toggle="onToggle" />
</template>
```

## 可选附加组件：LegendPanel

仅在需要自带面板和“图例”显隐按钮时使用 `LegendPanel`。它不是色标主体，也不是必经入口。
`ColorBar` / `ColorGroup` 均直接展示色标，不渲染“图例”按钮。
色标外围的背景、边框、定位由使用方容器提供，默认 demo 演示单条色标嵌入背景容器。

## 公共接口

- `ColorBar` 与 `ColorLegend` 是同一组件：`v-model:data` 管理单条色表。
- `ColorGroup` 与 `LegendGroup` 是同一组件：`data` 是选择项清单，`v-model:color-data` 管理色表目录。
- `LegendPanel`：在图例组外提供面板和显隐按钮；额外支持 `v-model:visible`。
- 三者均支持 `interactive`（默认 true）、`formatLabel(stop, data)`、`cross`、`position`、`gradient`。
- 单条图例支持 `fontColor`、`showGradient`；图例组支持 `fontColor`、`fontSize`，从每个选择项或色表读取 `showGradient`。
- `toggle` 返回 `{index, checked, group, colorKey}`；状态更新事件先于 toggle 发出。
- 受控组件不会直接修改输入对象。仅传 `:data` / `:color-data` 而不接收更新时，点击只发事件，不改变显示状态。
- 图例组更新只替换目录中对应色表的 list，不将派生的 group、colorKey 或 showGradient 写回目录；共享同一目录键的图例同步更新。
- `LegendGroup` 默认插槽提供 `{item}`。覆盖插槽时，使用方负责自定义内容及事件处理。
- 渐变由 gradient 与 showGradient 共同控制，切换仅改变展示，不重置 checked，也不修改全局状态。
- 格式化默认优先 textDescription，middle 模式回退 label，其他模式回退 value。保留零值与空文本，不依据产品名称判断。
- 缺省 checked 表示启用；interactive=false 禁用色块交互。没有路由或 FR 限制。
- 定位由使用方负责；组件不包含拖拽。无需 app.use 或全局注册。

色表类型、选择项类型、事件类型以及 formatLegendLabel、legendBackground、resolveLegends 均从包入口导出。
样式通过 `@rayshon/vue-color-batch/style.css` 引入，面板可配置 `--legend-width`、`--legend-background`。

## 本项目迁移

原 ColorBatch 下两个包装组件已移除，index.ts 仅保留本地开发重导出。调用处局部导入；独立项目使用上面的包名导入。
图例包完全不依赖宿主 store；宿主仍可自行从 store 或接口准备数据。旧 colorBatchChange、产品白名单和雷达专用渐变重置不再由图例触发。
地图联动需要使用方接收 toggle 或观察自己的色表状态，本包不承诺旧事件总线触发的行为。
