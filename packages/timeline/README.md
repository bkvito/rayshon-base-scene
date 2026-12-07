# @dk-platform/timeline

Vue 3.5 时间轴组件。运行依赖仅为 Vue（peer dependency）和 dayjs，不依赖 Pinia、Cesium、项目别名或业务接口。包名为暂定内部命名，尚未发布到 npm registry。

## 构建与安装

在仓库根目录安装工作区依赖并构建时间轴。需要仓外快照时，可在构建后执行 `pnpm --filter @dk-platform/timeline pack`。

```sh
pnpm install --frozen-lockfile
pnpm exec turbo run build --filter=@dk-platform/timeline
```

在另一个 Vue 3.5 项目中安装生成的文件（替换成本机实际路径）：

```sh
npm install /path/to/dk-platform-timeline-0.1.1.tgz
```

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Timeline } from '@dk-platform/timeline'
import '@dk-platform/timeline/style.css'

// latest 是宿主接口返回的最新观测时间，不能使用目录配置更新时间代替。
const latest = new Date('2026-11-09T12:00:00+08:00')
// selected 是本页面选中时间，改变后可由宿主监听并请求业务数据。
const selected = ref(new Date(latest))
</script>

<template>
  <Timeline v-model="selected" :latest-time="latest" :initial-scope-seconds="3600" forecast />
</template>
```

## 属性与事件

| 属性 | 类型 | 含义 |
| --- | --- | --- |
| modelValue / v-model | Date，可选 | 当前选中时间；不传时内部独立维护 |
| latestTime | Date，可选 | 最新观测时次；不传时仅初始化使用本机时间 |
| forecast | boolean，默认 false | 是否允许进入最新时间之后一小时 |
| initialScopeSeconds / initial-scope-seconds | number，可选，默认 10800 | 组件初始化时的可见范围，单位为秒。可选档位为 `1800`、`3600`、`5400`、`7200`、`9000`、`10800`。省略或超出档位时使用默认值。 |
| canAdvance | () => boolean，可选 | 每次自动播放推进前同步检查；返回 false 等待下一轮；默认允许。手动选择不受此门控限制 |

| 事件 | 载荷 |
| --- | --- |
| update:modelValue | Date |
| change | { currentTime: Date, baseTime: Date, isFuture: boolean } |
| range-change | { startTime: number, stopTime: number }，Unix 秒 |
| refresh | 无载荷；自动刷新开启时每 30 秒通知宿主更新 latestTime |

时间显示使用浏览器本地时区。更新时请传入新的有效 `Date` 对象。默认步长为 60 秒。上例的初始显示范围为 1 小时，挂载后可通过控件切换步长和显示范围。超出最大时间的外部赋值会钳制到最新时间或预报上界。组件采用普通文档流布局，需要吸底时由宿主容器定位。

宿主通过 change 更新自己的 Pinia 或其他状态库。需要等待数据加载时，通过 canAdvance 返回加载是否完成；组件不会请求产品接口。每个实例独立维护状态，卸载时清理定时器与监听器。

## 工作区示例

在根目录执行 `pnpm dev` 并打开组件页。Playground 通过 `workspace:*` 连接包的正式入口，显示宿主接收到的当前时次。执行 `pnpm exec turbo run test --filter=@dk-platform/timeline` 可检查公开入口和构建样式。

## 发布说明

当前可通过 tgz 分发。正式发布前确认内部 scope、registry、访问权限及来源代码/字体的分发许可，再使用 npm publish；本次没有执行远程发布。构建工具版本沿用当前项目，消费者只需要支持 Vue 3.5 的构建环境。
