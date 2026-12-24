import type { ApiPackageDoc } from './types'

export const otherPackagesDocs: ApiPackageDoc[] = [
  {
    id: 'rayshon-viewer',
    name: '@rayshon/viewer',
    version: '0.1.0-alpha.0',
    deps: 'peer: vue, cesium, rayshon-cesium-expander',
    summary: '基于 rayshon-cesium-expander 封装的独立 Cesium Viewer Hook 与无业务 UI 地图底座组件，供 @rayshon/base-scene 与原子能力包自由组合。',
    exportsList: [
      { subpath: '.', desc: 'useRayshonViewer、RayshonViewer、DEFAULT_VIEWER_PLUGINS 与完整类型' },
      { subpath: './style.css', desc: 'Cesium Widgets 与底座容器样式（必须由宿主引入）' },
    ],
    items: [
      {
        id: 'useRayshonViewer',
        name: 'useRayshonViewer',
        kind: 'Hook',
        entry: '@rayshon/viewer',
        env: 'cesium',
        styleImport: '@rayshon/viewer/style.css',
        summary: '在指定 DOM 容器上初始化并管理 ExpanderViewer 生命周期，提供统一画质参数、默认插件与安全卸载时序。',
        signature: `function useRayshonViewer(
  container: Readonly<Ref<HTMLElement | null>>,
  options?: UseRayshonViewerOptions | (() => InitialView | undefined),
): UseRayshonViewerReturn`,
        params: [
          { name: 'container', type: 'Readonly<Ref<HTMLElement | null>>', required: true, desc: '地图画布挂载容器引用（通常来自 useTemplateRef）' },
          { name: 'options.initialView', type: 'MaybeRefOrGetter<InitialView | undefined>', required: false, defaultValue: '全球视角', desc: '初始相机经纬度与高度，支持普通对象、Ref 或 getter' },
          { name: 'options.viewerOptions', type: 'ExpanderViewerOptions', required: false, desc: '覆盖默认的 ExpanderViewer 构造选项（默认关闭 baseLayer 并开启 requestRenderMode）' },
          { name: 'options.plugins', type: 'readonly ViewerPlugin[]', required: false, defaultValue: 'DEFAULT_VIEWER_PLUGINS', desc: '自定义完整插件列表；省略时安装默认 6 个内置插件' },
          { name: 'options.extraPlugins', type: 'readonly ViewerPlugin[]', required: false, desc: '在默认插件列表之后追加的扩展插件（未传 plugins 时生效）' },
          { name: 'options.debug', type: 'boolean', required: false, defaultValue: 'false', desc: '是否开启 ExpanderViewer 调试模式' },
          { name: 'options.minimumZoomDistance', type: 'number', required: false, defaultValue: '200', desc: '相机最小缩放距离（米）' },
        ],
        returns: [
          { name: 'viewerRef', type: 'Readonly<Ref<Viewer | undefined>>', desc: '浅层只读 Cesium Viewer 引用，onBeforeUnmount 时先置空以通知下游清理' },
          { name: 'ready', type: 'Readonly<Ref<boolean>>', desc: '地图是否初始化完成且渲染正常' },
          { name: 'error', type: 'Readonly<Ref<string>>', desc: '初始化或渲染失败时的错误提示文本' },
          { name: 'resetView', type: '() => void', desc: '按 initialView 复位相机为垂直俯视' },
          { name: 'lookDown', type: '() => void', desc: '保持当前位置与航向，仅将俯仰角切换为垂直俯视' },
        ],
        notes: [
          '默认设置 baseLayer: false，避免与 @rayshon/map-switcher 重复加载底图；单独使用时可搭配 useBasemapBinding 或通过 viewerOptions.baseLayer 覆盖。',
          '@rayshon/base-scene 的 <BaseMap> 底层直接基于此 Hook 构建。',
        ],
        demo: 'none',
        code: `<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useRayshonViewer } from '@rayshon/viewer'
import '@rayshon/viewer/style.css'

const container = useTemplateRef<HTMLElement>('container')
const { viewerRef, ready, error, resetView, lookDown } = useRayshonViewer(container, {
  initialView: { longitude: 120.5, latitude: 30.3, height: 900_000 },
})
<\/script>

<template>
  <div ref="container" style="width: 100%; height: 100%" />
</template>`,
      },
      {
        id: 'RayshonViewer',
        name: 'RayshonViewer',
        kind: 'Component',
        entry: '@rayshon/viewer',
        env: 'cesium',
        styleImport: '@rayshon/viewer/style.css',
        summary: '基于 useRayshonViewer 封装的极薄无业务 UI 地图容器组件，不包含底图切换、时间轴或工具栏，适合自由拼装原子能力包。',
        signature: `<RayshonViewer :initial-view="view" @ready="onReady">
  <template #default="{ viewer, ready, resetView }">
    <!-- 挂载任意原子组件 -->
  </template>
</RayshonViewer>`,
        props: [
          { name: 'initialView', type: 'InitialView', required: false, defaultValue: '全球视角', desc: '初始相机经纬度与高度（WGS84 度 / 米）' },
          { name: 'viewerOptions', type: 'ExpanderViewerOptions', required: false, desc: '覆盖默认的 ExpanderViewer 构造配置' },
          { name: 'plugins', type: 'readonly ViewerPlugin[]', required: false, defaultValue: 'DEFAULT_VIEWER_PLUGINS', desc: '自定义完整插件列表' },
          { name: 'extraPlugins', type: 'readonly ViewerPlugin[]', required: false, desc: '在默认插件基础上追加的扩展插件' },
          { name: 'debug', type: 'boolean', required: false, defaultValue: 'false', desc: '是否开启调试模式' },
          { name: 'minimumZoomDistance', type: 'number', required: false, defaultValue: '200', desc: '相机最小缩放距离（米）' },
          { name: 'ariaLabel', type: 'string', required: false, defaultValue: "'三维地图'", desc: '画布容器无障碍标签' },
        ],
        events: [
          { name: 'ready', payload: '[viewer: Cesium.Viewer]', desc: 'Viewer 初始化完成后触发' },
          { name: 'error', payload: '[message: string]', desc: '初始化或渲染失败时触发' },
        ],
        slots: [
          { name: 'default', payload: 'RayshonViewerSlot', desc: '暴露 { viewer, ready, error, resetView, lookDown } 供浮层原子组件接入' },
        ],
        notes: ['组件自身占满父级定位容器（width: 100%; height: 100%），通过 defineExpose 暴露 viewerRef / ready / error / resetView / lookDown。'],
        demo: 'cesium',
        code: `<script setup lang="ts">
import { ref } from 'vue'
import { RayshonViewer } from '@rayshon/viewer'
import '@rayshon/viewer/style.css'
import { CesiumBasemapSwitcher } from '@rayshon/map-switcher'
import '@rayshon/map-switcher/style.css'

const basemap = ref('#0d1631')
<\/script>

<template>
  <div style="position: relative; height: 520px">
    <RayshonViewer :initial-view="{ longitude: 120.5, latitude: 30.3, height: 900_000 }">
      <template #default="{ viewer }">
        <CesiumBasemapSwitcher v-model="basemap" :viewer="viewer" :config="{ tiles: {} }" />
      </template>
    </RayshonViewer>
  </div>
</template>`,
      },
      {
        id: 'DEFAULT_VIEWER_PLUGINS',
        name: 'DEFAULT_VIEWER_PLUGINS',
        kind: 'Util',
        entry: '@rayshon/viewer',
        env: 'cesium',
        summary: 'useRayshonViewer 默认安装的 6 个只读 rayshon-cesium-expander 插件集合，便于按需裁剪或扩展插件列表。',
        signature: `const DEFAULT_VIEWER_PLUGINS: readonly ViewerPlugin[]`,
        returns: [
          { name: 'DEFAULT_VIEWER_PLUGINS', type: 'readonly ViewerPlugin[]', desc: '包含 CameraPlugin、CursorPlugin、RangingPlugin、MouseValuePlugin、ProductBox、BoundaryPlugin' },
        ],
        demo: 'none',
        code: `import { DEFAULT_VIEWER_PLUGINS, useRayshonViewer } from '@rayshon/viewer'

const { viewerRef } = useRayshonViewer(container, {
  plugins: [...DEFAULT_VIEWER_PLUGINS, customPlugin],
})`,
      },
    ],
  },
  {
    id: 'base-scene',
    name: '@rayshon/base-scene',
    version: '0.1.0-alpha.2',
    deps: 'peer: vue, cesium, rayshon-cesium-expander',
    summary: '基于 @rayshon/viewer 装配的开箱即用三维气象底图场景包，内置工具栏、时间轴、色标、已选图层与拾取联调。',
    exportsList: [
      { subpath: '.', desc: 'BaseMap 组件、createBasemapOptions、createLocalBasemap 与完整类型' },
      { subpath: './style.css', desc: '组件配套样式（必须由宿主引入）' },
    ],
    items: [
      {
        id: 'BaseMap',
        name: 'BaseMap',
        kind: 'Component',
        entry: '@rayshon/base-scene',
        env: 'cesium',
        styleImport: '@rayshon/base-scene/style.css',
        summary: '集成 Cesium 场景、底图切换、地形、时间轴、工具栏与业务图层的顶层地图容器组件。',
        signature: `<BaseMap
  :initial-view="view"
  :layers="layers"
  :basemap-config="basemapConfig"
  @viewer-ready="onReady"
  @change="onTimeChange"
/>`,
        props: [
          { name: 'initialView', type: 'InitialView', required: false, defaultValue: '默认中国区视角', desc: '初始相机经纬度、高度与姿态配置' },
          { name: 'layers', type: 'MapLayerConfig[]', required: false, defaultValue: '[]', desc: '业务图层配置数组，自动同步至已选图层面板、色标与拾取' },
          { name: 'basemapConfig', type: 'BasemapConfig', required: false, defaultValue: 'createLocalBasemap()', desc: '影像、注记与地形服务地址配置' },
          { name: 'basemapOptions', type: 'BasemapOption[]', required: false, defaultValue: '自动推导', desc: '自定义底图切换面板选项列表' },
          { name: 'initialBasemap', type: 'string', required: false, defaultValue: '首项 value', desc: '默认激活底图标识或纯色色值（如 #0d1631）' },
          { name: 'visibility', type: 'MapVisibility', required: false, defaultValue: '全显', desc: '通过 { timeline?, toolbar?, legend?, selectedLayers? } 控制时间轴、工具栏、色标、图层面板显隐（设为 false 时隐藏）' },
        ],
        events: [
          { name: 'viewer-ready', payload: '[viewer: Cesium.Viewer]', desc: 'Cesium 场景初始化完成并可用时触发' },
          { name: 'update:modelValue', payload: '[value: Date]', desc: '时间轴当前游标变更（支持 v-model）' },
          { name: 'change', payload: '[value: TimelineChange]', desc: '时间切换，包含 currentTime / baseTime / isFuture' },
          { name: 'refresh', payload: '[]', desc: '点击时间轴刷新按钮时触发' },
          { name: 'rangeChange', payload: '[value: TimelineRange]', desc: '时间轴可视窗口起止范围变化时触发' },
        ],
        slots: [
          { name: 'toolbar', payload: 'SceneToolbarSlot', desc: '自定义替换或扩展默认地图工具栏，暴露 viewerRef / resetView / lookDown 等' },
        ],
        notes: [
          '每个 BaseMap 实例持有独立的 Viewer 与时间游标，支持同页多实例无冲突。',
          '设置 visibility.timeline = false 隐藏时间轴后，工具栏、色标及底部署名会自动下移，且仍同步外部传入的 modelValue 时次。',
        ],
        demo: 'cesium',
        code: `<script setup lang="ts">
import { BaseMap, createLocalBasemap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'

const basemapConfig = createLocalBasemap()
<\/script>

<template>
  <BaseMap :basemap-config="basemapConfig" @viewer-ready="(v) => console.log(v)" />
</template>`,
      },
      {
        id: 'createBasemapOptions',
        name: 'createBasemapOptions / createLocalBasemap',
        kind: 'Util',
        entry: '@rayshon/base-scene',
        env: 'pure',
        summary: '根据 BasemapConfig 生成标准底图切换选项，或构造离线/本地瓦片底图默认配置。',
        signature: `function createBasemapOptions(config: BasemapConfig): BasemapOption[]
function createLocalBasemap(): BasemapConfig`,
        params: [
          { name: 'config', type: 'BasemapConfig', required: true, desc: '包含影像、注记与地形 URL 的底图配置对象' },
        ],
        returns: [
          { name: 'options / config', type: 'BasemapOption[] | BasemapConfig', desc: '可供 BaseMap 或 BasemapSwitcher 使用的标准选项或本地配置' },
        ],
        demo: 'none',
        code: `import { createBasemapOptions, createLocalBasemap } from '@rayshon/base-scene'

const config = createLocalBasemap()
const options = createBasemapOptions(config)`,
      },
    ],
  },
  {
    id: 'timeline',
    name: '@rayshon/timeline',
    version: '0.1.2',
    deps: 'peer: vue ^3.5 | dep: dayjs',
    summary: '独立 Vue 3 气象时间轴组件与可脱离 UI 运行的 TimelineEngine 引擎。',
    exportsList: [
      { subpath: '.', desc: 'Timeline 组件与 TimelineEngine 类' },
      { subpath: './style.css', desc: '时间轴样式文件' },
    ],
    items: [
      {
        id: 'Timeline',
        name: 'Timeline',
        kind: 'Component',
        entry: '@rayshon/timeline',
        env: 'pure',
        styleImport: '@rayshon/timeline/style.css',
        summary: '支持拖拽、缩放范围、倍速播放、步长切换与预报延展的气象时间轴组件。',
        signature: `<Timeline
  v-model="currentTime"
  :latest-time="latestTime"
  :forecast="true"
  :initial-scope-seconds="10800"
  @change="onTimeChange"
/>`,
        props: [
          { name: 'modelValue', type: 'Date', required: false, defaultValue: 'latestTime ?? now', desc: '当前选中时间（支持 v-model）' },
          { name: 'latestTime', type: 'Date', required: false, defaultValue: 'new Date()', desc: '最新实况基准时间' },
          { name: 'forecast', type: 'boolean', required: false, defaultValue: 'false', desc: '是否向未来追加 1 小时预报窗口' },
          { name: 'canAdvance', type: '() => boolean', required: false, defaultValue: '() => true', desc: '播放推进前由宿主校验当前帧数据是否已加载' },
          { name: 'initialScopeSeconds', type: 'number', required: false, defaultValue: '10800', desc: '初始可视跨度（秒），支持 1800/3600/5400/7200/9000/10800' },
        ],
        events: [
          { name: 'update:modelValue', payload: '[value: Date]', desc: '时间游标变更时触发' },
          { name: 'change', payload: '[{ currentTime: Date, baseTime: Date, isFuture: boolean }]', desc: '携带基准时间与预报区间的完整变更事件' },
          { name: 'refresh', payload: '[]', desc: '点击刷新最新时次时触发' },
          { name: 'rangeChange', payload: '[{ startTime: number, stopTime: number }]', desc: '可视窗口起止时间戳（秒）变化时触发' },
        ],
        demo: 'jump-comp',
        code: `<script setup lang="ts">
import { ref } from 'vue'
import { Timeline } from '@rayshon/timeline'
import '@rayshon/timeline/style.css'

const time = ref(new Date())
<\/script>

<template>
  <Timeline v-model="time" :forecast="true" @change="(e) => console.log(e.isFuture)" />
</template>`,
      },
      {
        id: 'TimelineEngine',
        name: 'TimelineEngine',
        kind: 'Class',
        entry: '@rayshon/timeline',
        env: 'pure',
        summary: '纯 DOM/TS 驱动的时间轴核心引擎类，负责刻度渲染、拖拽映射、边界滚动与播放定时器管理。',
        signature: `new TimelineEngine(container: HTMLElement, options?: TimelineOptions)`,
        params: [
          { name: 'container', type: 'HTMLElement', required: true, desc: '引擎唯一挂载容器节点（请勿使用 reactive 深层代理实例）' },
          { name: 'options.scope', type: 'number', required: false, defaultValue: '10800', desc: '可视窗口范围（秒）' },
          { name: 'options.tickInterval', type: 'number', required: false, desc: '刻度间隔（秒）' },
          { name: 'options.labelStyle', type: 'LabelStyle', required: false, defaultValue: "'HH:mm'", desc: '刻度格式：HH:mm / HH:mm:ss / YYYY-MM-DD HH:mm 等' },
          { name: 'options.canAdvance', type: '() => boolean', required: false, desc: '每次播放步进前的门禁回调' },
          { name: 'options.step', type: 'number', required: false, defaultValue: '60', desc: '单步步进秒数' },
        ],
        returns: [
          { name: 'play() / stop()', type: '() => void', desc: '启动或暂停自动播放定时器' },
          { name: 'setScope(seconds)', type: '(s: number) => void', desc: '动态调整可视时间跨度并重绘刻度' },
          { name: 'destroy()', type: '() => void', desc: '解绑 DOM 事件并释放定时器' },
        ],
        demo: 'none',
        code: `import { TimelineEngine } from '@rayshon/timeline'

const engine = new TimelineEngine(containerEl, {
  scope: 7200,
  step: 300,
  labelStyle: 'HH:mm',
  canAdvance: () => !isLoading.value,
})`,
      },
    ],
  },
  {
    id: 'color-batch',
    name: '@rayshon/color-batch',
    version: '0.1.0-alpha.0',
    deps: 'peer: vue',
    summary: '气象色标图例组件（ColorBar / ColorGroup / LegendPanel）与色带 CSS 生成函数。',
    exportsList: [
      { subpath: '.', desc: 'ColorBar / ColorLegend / ColorGroup / LegendGroup / LegendPanel + 工具函数' },
      { subpath: './style.css', desc: '色标组件样式' },
    ],
    items: [
      {
        id: 'ColorBar',
        name: 'ColorBar / ColorGroup / LegendPanel',
        kind: 'Component',
        entry: '@rayshon/color-batch',
        env: 'pure',
        styleImport: '@rayshon/color-batch/style.css',
        summary: '气象色标展示组件族：ColorBar/ColorLegend 展示单条色标，ColorGroup/LegendGroup 多条分组，LegendPanel 带折叠按钮。',
        signature: `<ColorBar v-model:data="legend" font-color="#e9f1f5" position="center" cross />`,
        props: [
          { name: 'data', type: 'LegendData', required: true, desc: '色标数据对象（含 name / unit / list / mode，支持 v-model:data）' },
          { name: 'position', type: "'left' | 'center' | 'right'", required: false, defaultValue: "'center'", desc: '色标文本对齐位置' },
          { name: 'cross', type: 'boolean', required: false, defaultValue: 'false', desc: '是否横向排列展示' },
          { name: 'fontColor', type: 'string', required: false, desc: '刻度文本颜色' },
        ],
        events: [{ name: 'update:data', payload: '[value: LegendData]', desc: '色阶数据变更时触发' }],
        demo: 'jump-comp',
        code: `import { ColorBar, ColorGroup, LegendPanel } from '@rayshon/color-batch'
import '@rayshon/color-batch/style.css'`,
      },
      {
        id: 'legendBackground',
        name: 'legendBackground / formatLegendLabel / resolveLegends',
        kind: 'Util',
        entry: '@rayshon/color-batch',
        env: 'pure',
        summary: '根据 LegendStop 数组生成线性渐变或离散分段色带 CSS background，并提供刻度文本格式化与色标解析工具。',
        signature: `function legendBackground(stops: readonly LegendStop[], cross?: boolean): string
function formatLegendLabel(stop: LegendStop, data: LegendData): string | number
function resolveLegends(selections: readonly LegendSelection[], colors: Record<string, LegendData>)`,
        params: [
          { name: 'stops', type: 'readonly LegendStop[]', required: true, desc: '有序色阶节点数组，每项包含 color / value / label 等' },
          { name: 'cross', type: 'boolean', required: false, defaultValue: 'false', desc: 'true 为水平方向 (to right)，false 为垂直方向 (to bottom)' },
        ],
        returns: [{ name: 'background', type: 'string', desc: '可直接绑定到 CSS background 的 linear-gradient 值' }],
        demo: 'legend',
        code: `import { legendBackground, formatLegendLabel } from '@rayshon/color-batch'

const bg = legendBackground({
  name: '雷达反射率',
  list: [
    { value: 5, color: '#42c2fa' },
    { value: 25, color: '#87d44b' },
    { value: 45, color: '#f39b42' },
    { value: 55, color: '#e85b68' },
  ],
})`,
      },
    ],
  },
  {
    id: 'selected-layers',
    name: '@rayshon/selected-layers',
    version: '0.1.0-alpha.1',
    deps: 'peer: vue',
    summary: '已选图层管理列表、面板组件、useSelectedLayers 状态 Hook 与 formatLayerTime 工具。',
    exportsList: [
      { subpath: '.', desc: 'SelectedLayerList / SelectedLayersPanel / useSelectedLayers / formatLayerTime' },
      { subpath: './style.css', desc: '样式文件' },
    ],
    items: [
      {
        id: 'SelectedLayerList',
        name: 'SelectedLayerList / SelectedLayersPanel',
        kind: 'Component',
        entry: '@rayshon/selected-layers',
        env: 'pure',
        styleImport: '@rayshon/selected-layers/style.css',
        summary: '已选图层列表与可折叠悬浮面板组件，支持显隐勾选、移除单个图层与全部清空。',
        signature: `<SelectedLayerList :items="items" @toggle="toggleLayer" @remove="removeLayer" />`,
        props: [
          { name: 'items', type: 'SelectedLayerMap | SelectedLayerItem[]', required: true, desc: '已选图层集合' },
        ],
        events: [
          { name: 'toggle', payload: '[key: string]', desc: '切换指定图层的显隐勾选状态' },
          { name: 'remove', payload: '[key: string]', desc: '移除指定图层' },
        ],
        demo: 'jump-comp',
        code: `import { SelectedLayerList, SelectedLayersPanel } from '@rayshon/selected-layers'
import '@rayshon/selected-layers/style.css'`,
      },
      {
        id: 'useSelectedLayers',
        name: 'useSelectedLayers / formatLayerTime',
        kind: 'Hook',
        entry: '@rayshon/selected-layers',
        env: 'pure',
        summary: '管理已选图层增删改的响应式 Composable，以及统一格式化图层时间字符串的工具函数。',
        signature: `function useSelectedLayers(adapter: SelectedLayersAdapter)
function formatLayerTime(item: SelectedLayerItem): string`,
        params: [
          { name: 'adapter', type: 'SelectedLayersAdapter', required: true, desc: '宿主图层数据源与变更回调适配器' },
        ],
        returns: [
          { name: 'items / available / add / toggle / remove / clear', type: 'Object', desc: '响应式图层列表与操作方法' },
        ],
        demo: 'format-time',
        code: `import { useSelectedLayers, formatLayerTime } from '@rayshon/selected-layers'

const label = formatLayerTime('2026-12-17T15:30:00+08:00')`,
      },
    ],
  },
  {
    id: 'side-menu',
    name: '@rayshon/side-menu',
    version: '0.1.0-alpha.0',
    deps: 'peer: vue',
    summary: '气象产品侧边抽屉菜单（SideMenuDrawer 及 3 个可拆分子组件）与 useSideMenu 锚点滚动 Hook。',
    exportsList: [
      { subpath: '.', desc: 'SideMenuDrawer / MenuQuickNav / MenuSectionList / MenuProductGrid / useSideMenu' },
      { subpath: './style.css', desc: '样式文件' },
    ],
    items: [
      {
        id: 'SideMenuDrawer',
        name: 'SideMenuDrawer / MenuQuickNav / MenuSectionList / MenuProductGrid',
        kind: 'Component',
        entry: '@rayshon/side-menu',
        env: 'pure',
        styleImport: '@rayshon/side-menu/style.css',
        summary: '支持左侧快速索引条、折叠分区列表与网格产品选择的侧边抽屉菜单组件家族。',
        signature: `<SideMenuDrawer ref="drawer" v-model:open="open">
  <MenuSectionList v-model:expanded-keys="expandedKeys" :sections="sections">
    <template #section-body="{ section }">
      <MenuProductGrid v-model="selected" :items="products[section.key]" />
    </template>
  </MenuSectionList>
</SideMenuDrawer>`,
        props: [
          { name: 'open', type: 'boolean', required: false, defaultValue: 'false', desc: '抽屉展开状态（v-model:open）' },
          { name: 'showToggle', type: 'boolean', required: false, defaultValue: 'true', desc: '是否显示边缘折叠把手' },
        ],
        slots: [{ name: 'section-body', payload: '{ section: SideMenuSection }', desc: '自定义每个分区内部的产品网格内容' }],
        demo: 'jump-comp',
        code: `import { SideMenuDrawer, MenuQuickNav, MenuSectionList, MenuProductGrid } from '@rayshon/side-menu'
import '@rayshon/side-menu/style.css'`,
      },
      {
        id: 'useSideMenu',
        name: 'useSideMenu',
        kind: 'Hook',
        entry: '@rayshon/side-menu',
        env: 'pure',
        summary: '封装分区展开集合、快速导航锚点提取与先展开后滚动定位逻辑。',
        signature: `function useSideMenu(options: UseSideMenuOptions): {
  open: Ref<boolean>
  activeAnchor: Ref<string>
  expandedKeys: Ref<string[]>
  navItems: ComputedRef<SideMenuNavItem[]>
  selectAnchor: (key: string, opts?: ScrollToSectionOptions) => Promise<void>
}`,
        params: [
          { name: 'options.getSections', type: '() => SideMenuSection[]', required: true, desc: '菜单分区列表 getter' },
        ],
        returns: [
          { name: 'open / activeAnchor / expandedKeys / navItems / selectAnchor', type: 'Object', desc: '抽屉与快速导航联动状态' },
        ],
        demo: 'jump-comp',
        code: `const { open, activeAnchor, expandedKeys, navItems, selectAnchor } = useSideMenu({
  getSections: () => sections,
})`,
      },
    ],
  },
  {
    id: 'toolbar',
    name: '@rayshon/toolbar',
    version: '0.1.0-alpha.10',
    deps: 'peer: vue, cesium (可选)',
    summary: '地图工具栏（MapToolbar）、比例尺（ToolbarScale）与内置工具预设（defaultToolbarItems）。',
    exportsList: [
      { subpath: '.', desc: 'MapToolbar / ToolbarScale / defaultToolbarItems（并重导出 createBrushDrawAdapter、sampleGrids）' },
      { subpath: './style.css', desc: '样式文件' },
    ],
    items: [
      {
        id: 'MapToolbar',
        name: 'MapToolbar / ToolbarScale / defaultToolbarItems',
        kind: 'Component',
        entry: '@rayshon/toolbar',
        env: 'cesium',
        styleImport: '@rayshon/toolbar/style.css',
        summary: '集成复位、俯视、测距、拾取、绘制、底图与全屏的工具栏组件，以及独立比例尺状态条。',
        signature: `<MapToolbar :viewer="viewer" :visibility="visibility" :items="defaultToolbarItems" @action="onAction" />`,
        props: [
          { name: 'viewer', type: 'ToolbarViewer', required: false, desc: '原生 Cesium Viewer 或包含 .cesium 属性的包装实例' },
          { name: 'items', type: 'ToolbarItem[]', required: false, defaultValue: 'defaultToolbarItems', desc: '工具按钮列表，支持自定义扩展项' },
          { name: 'visibility', type: 'ToolbarVisibility', required: false, defaultValue: '全显', desc: '按 ToolbarToolId 控制内置按钮显隐' },
        ],
        events: [
          { name: 'action', payload: '[item: ToolbarItem]', desc: '点击 action 或 toggle 类按钮时触发' },
          { name: 'error', payload: '[cause: unknown]', desc: '全屏或工具初始化失败时触发' },
        ],
        demo: 'jump-comp',
        code: `import { MapToolbar, ToolbarScale, defaultToolbarItems } from '@rayshon/toolbar'
import '@rayshon/toolbar/style.css'`,
      },
    ],
  },
  {
    id: 'map-switcher',
    name: '@rayshon/map-switcher',
    version: '0.1.0-alpha.4',
    deps: 'peer: vue, cesium',
    summary: '底图切换面板、地形控制 Hook（useTerrain）、底图双向绑定（useBasemapBinding）与无 UI 控制器。',
    exportsList: [
      { subpath: '.', desc: 'BasemapSwitcher / CesiumBasemapSwitcher / useTerrain / useBasemapBinding / createBasemapController / defaultBasemaps' },
      { subpath: './style.css', desc: '底图面板样式' },
    ],
    items: [
      {
        id: 'useTerrain',
        name: 'useTerrain / useBasemapBinding',
        kind: 'Hook',
        entry: '@rayshon/map-switcher',
        env: 'cesium',
        summary: '响应式接管 Cesium 地形加载（关闭自动恢复原椭球地表）以及底图影像与注记图层的双向绑定。',
        signature: `function useTerrain(
  viewer: () => BasemapViewer | undefined,
  terrainUrl: () => string | undefined,
  enabled: Ref<boolean>,
  onError: (error: unknown) => void,
  onSuccess?: () => void
): void`,
        params: [
          { name: 'viewer', type: '() => BasemapViewer | undefined', required: true, desc: 'Cesium Viewer getter' },
          { name: 'terrainUrl', type: '() => string | undefined', required: true, desc: '地形服务 URL getter（独立监听，切换影像不重载高程）' },
          { name: 'enabled', type: 'Ref<boolean>', required: true, desc: '地形开关；加载失败时自动回退为 false' },
          { name: 'onError', type: '(error: unknown) => void', required: true, desc: '加载异常回调' },
        ],
        returns: [{ name: 'void', type: 'void', desc: '通过 watch + onCleanup 防竞态并恢复原地表' }],
        demo: 'cesium',
        code: `import { ref } from 'vue'
import { useTerrain } from '@rayshon/map-switcher'

const showTerrain = ref(true)
useTerrain(() => viewer.value, () => '/terrain/china', showTerrain, console.error)`,
      },
      {
        id: 'BasemapSwitcher',
        name: 'BasemapSwitcher / CesiumBasemapSwitcher / createBasemapController',
        kind: 'Component',
        entry: '@rayshon/map-switcher',
        env: 'cesium',
        styleImport: '@rayshon/map-switcher/style.css',
        summary: '底图切换 UI 组件与无 UI 控制器工厂（createBasemapController + defaultBasemaps）。',
        signature: `<CesiumBasemapSwitcher :viewer="viewer" v-model="basemap" :config="basemapConfig" />`,
        props: [
          { name: 'viewer', type: 'BasemapViewer', required: true, desc: 'Cesium Viewer 实例' },
          { name: 'modelValue', type: 'string', required: false, desc: '当前选中底图标识或色值' },
          { name: 'config', type: 'BasemapConfig', required: false, desc: '影像/注记/地形服务配置' },
        ],
        events: [{ name: 'update:modelValue', payload: '[value: string]', desc: '底图切换时触发' }],
        demo: 'cesium',
        code: `import { CesiumBasemapSwitcher, createBasemapController, defaultBasemaps } from '@rayshon/map-switcher'
import '@rayshon/map-switcher/style.css'`,
      },
    ],
  },
  {
    id: 'pick',
    name: '@rayshon/pick',
    version: '0.1.0-alpha.3',
    deps: 'peer: vue, cesium (仅 /cesium 入口)',
    summary: '地图点击拾取浮窗组件、useMapPick 状态 Hook、格点数值采样函数与 Cesium 拾取适配器。',
    exportsList: [
      { subpath: '.', desc: 'MapPick 组件、useMapPick、sampleGrids' },
      { subpath: './cesium', desc: 'createCesiumPickOptions（原生 Cesium 坐标/高程/Entity/3D Tiles 拾取）' },
      { subpath: './style.css', desc: '拾取弹窗样式' },
    ],
    items: [
      {
        id: 'sampleGrids',
        name: 'sampleGrids',
        kind: 'Util',
        entry: '@rayshon/pick',
        env: 'pure',
        summary: '按指定经纬度对气象格点数组（PickGrid[]）执行数值采样，输出可供 MapPick 展示的 PickRow[]。',
        signature: `function sampleGrids(grids: readonly PickGrid[], coordinates: readonly number[]): PickRow[]`,
        params: [
          { name: 'grids', type: 'readonly PickGrid[]', required: true, desc: '待采样的气象格点数组（含 startPoint、endPoint、width、height、data）' },
          { name: 'coordinates', type: 'readonly [lon: number, lat: number]', required: true, desc: '采样点经纬度二元组 [lon, lat]' },
        ],
        returns: [{ name: 'rows', type: 'PickRow[]', desc: '命中的格点键值行数组 { label, value, unit }' }],
        demo: 'sample',
        code: `import { sampleGrids } from '@rayshon/pick'

const rows = sampleGrids([radarGrid], 116.4, 39.9)`,
      },
      {
        id: 'MapPick',
        name: 'MapPick / useMapPick / createCesiumPickOptions',
        kind: 'Component',
        entry: '@rayshon/pick',
        env: 'cesium',
        styleImport: '@rayshon/pick/style.css',
        summary: '跟随地理锚点定位的拾取信息浮窗组件、拾取状态 Hook 与 @rayshon/pick/cesium 原生适配器。',
        signature: `function createCesiumPickOptions(viewer: Cesium.Viewer): MapPickOptions`,
        params: [
          { name: 'viewer', type: 'Cesium.Viewer', required: true, desc: 'Cesium Viewer 实例' },
        ],
        returns: [{ name: 'options', type: 'MapPickOptions', desc: '可直接传给 MapPick 或 MapToolbar 的拾取配置（经纬度/高程/Entity/3D Tiles）' }],
        demo: 'cesium',
        code: `import { MapPick, useMapPick } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import '@rayshon/pick/style.css'`,
      },
    ],
  },
  {
    id: 'draw',
    name: '@rayshon/draw',
    version: '0.1.0-alpha.2',
    deps: 'peer: vue, cesium (仅 /cesium 入口)',
    summary: '地图标绘工具条（MapDraw）、画笔适配器与原生 Cesium 贴地绘制适配器。',
    exportsList: [
      { subpath: '.', desc: 'MapDraw 组件与 createBrushDrawAdapter' },
      { subpath: './cesium', desc: 'createCesiumDrawAdapter(viewer)' },
      { subpath: './style.css', desc: '绘制工具栏样式' },
    ],
    items: [
      {
        id: 'createCesiumDrawAdapter',
        name: 'createCesiumDrawAdapter / MapDraw / createBrushDrawAdapter',
        kind: 'Util',
        entry: '@rayshon/draw/cesium',
        env: 'cesium',
        styleImport: '@rayshon/draw/style.css',
        summary: '原生 Cesium 贴地 Entity 绘制适配器（拖动期间自动锁定与恢复相机）及 MapDraw 标绘工具条组件。',
        signature: `function createCesiumDrawAdapter(viewer: Cesium.Viewer): DrawAdapter`,
        params: [{ name: 'viewer', type: 'Cesium.Viewer', required: true, desc: '未销毁的 Cesium Viewer 实例' }],
        returns: [
          { name: 'setTool(mode, style)', type: '(mode: DrawMode, style: DrawStyle) => void', desc: '切换 move / line / rect / circle 模式与颜色线宽' },
          { name: 'clear()', type: '() => void', desc: '清除当前适配器创建的 Entity' },
          { name: 'dispose()', type: '() => void', desc: '清空图形、销毁输入处理器并恢复相机权限' },
        ],
        demo: 'cesium',
        code: `import { MapDraw, createBrushDrawAdapter } from '@rayshon/draw'
import { createCesiumDrawAdapter } from '@rayshon/draw/cesium'
import '@rayshon/draw/style.css'`,
      },
    ],
  },
  {
    id: 'cesium-curtain',
    name: '@rayshon/cesium-curtain',
    version: '0.1.0-alpha.3',
    deps: 'peer: vue, cesium',
    summary: 'Cesium 双侧卷帘分屏对比组件，支持雷达波段与多产品左右拖拽比对。',
    exportsList: [
      { subpath: '.', desc: 'CesiumCurtain 组件与 CurtainProduct 类型' },
      { subpath: './style.css', desc: '卷帘样式' },
    ],
    items: [
      {
        id: 'CesiumCurtain',
        name: 'CesiumCurtain',
        kind: 'Component',
        entry: '@rayshon/cesium-curtain',
        env: 'cesium',
        styleImport: '@rayshon/cesium-curtain/style.css',
        summary: '在 Cesium 视图上叠加可拖拽分割线与左右两侧产品选择器，实现同屏分屏对比。',
        signature: `<CesiumCurtain :viewer="viewer" :products="products" @select="onSelect" />`,
        props: [
          { name: 'viewer', type: 'Cesium.Viewer', required: true, desc: 'Cesium Viewer 实例' },
          { name: 'products', type: 'CurtainProduct[]', required: true, desc: '左右下拉框可选产品列表（支持 group 分组）' },
        ],
        events: [
          { name: 'select', payload: '[{ side: "left" | "right", product: CurtainProduct }]', desc: '用户切换左侧或右侧对比产品时触发' },
        ],
        notes: ['业务网格图层可省略 product.layer，由宿主在 select 事件中按产品编码加载。'],
        demo: 'jump-comp',
        code: `import { CesiumCurtain } from '@rayshon/cesium-curtain'
import '@rayshon/cesium-curtain/style.css'`,
      },
    ],
  },
  {
    id: 'cesium-isosurface',
    name: '@rayshon/cesium-isosurface',
    version: '0.1.0-alpha.0',
    deps: 'dep: rayshon-high-performance-gis; peer: vue, cesium, three',
    summary: 'Cesium 三维等值面与体渲染面板封装包，支持可选风场联动、纯等值面模式及无业务 Store 耦合的时间轴与 URL 适配器。',
    exportsList: [
      { subpath: '.', desc: 'CesiumIsosurface / CesiumPureIsosurface、底层重导出组件与时间轴/URL 适配器' },
      { subpath: './adapter', desc: '纯函数时间与 URL 适配器（无 Cesium / Three / DOM 依赖）' },
      { subpath: './style.css', desc: '聚合底层三维等值面面板样式' },
    ],
    items: [
      {
        id: 'CesiumIsosurface',
        name: 'CesiumIsosurface',
        kind: 'Component',
        entry: '@rayshon/cesium-isosurface',
        env: 'cesium',
        styleImport: '@rayshon/cesium-isosurface/style.css',
        summary: '完整版三维等值面/体渲染面板（支持可选三维风场联动与 Viewer 延迟挂载）。',
        signature: `<CesiumIsosurface :viewer="viewer" :box-area-class="BoxArea" :request-data="requestData" :get-url-for-time="getUrlForTime" />`,
        props: [
          { name: 'viewer', type: 'Cesium.Viewer | null', desc: 'Cesium Viewer 实例，支持延迟传入' },
          { name: 'boxAreaClass', type: 'IsosurfaceBoxAreaClass', required: true, desc: '区域框选工具类（如 rayshon-cesium-expander 的 BoxArea）' },
          { name: 'currentTime', type: 'Date | string | { toDate(): Date } | null', desc: '当前展示时间' },
          { name: 'requestData', type: '(url: string, signal?: AbortSignal) => Promise<unknown>', required: true, desc: '产品数据加载函数' },
          { name: 'getUrlForTime', type: '(time: Date) => string', required: true, desc: '按时间生成产品 URL 的解析函数' },
          { name: 'requestWindData', type: '(url: string, signal?: AbortSignal) => Promise<unknown> | null', desc: '可选：三维风场数据加载函数' },
          { name: 'getWindUrlForTime', type: '(time: Date) => string | null', desc: '可选：三维风场 URL 解析函数' },
          { name: 'timeline', type: 'IsosurfaceTimelineController | null', desc: '可选：时间轴播放/暂停联动控制器' },
          { name: 'trigger', type: 'IsosurfaceTrigger | null', desc: '可选：Cesium 交互触发器（如 newTrigger）' },
          { name: 'initialMode', type: "'isosurface' | 'volume'", defaultValue: "'isosurface'", desc: '初始显示模式' },
        ],
        events: [
          { name: 'close', payload: '[]', desc: '点击关闭面板时触发' },
          { name: 'bounds-change', payload: '[IsosurfaceBounds | null]', desc: '区域框选范围变化时触发' },
        ],
        notes: [
          '内部在 viewer 与 boxAreaClass 就绪后才挂载底层 IsosurfacePanel，避免异步初始化报错。',
          '样式已聚合至 @rayshon/cesium-isosurface/style.css，宿主无需单独引入底层包样式。',
        ],
        demo: 'jump-comp',
        code: `import { CesiumIsosurface, createProductUrlResolver, formatCompactDateParts } from '@rayshon/cesium-isosurface'
import '@rayshon/cesium-isosurface/style.css'`,
      },
      {
        id: 'CesiumPureIsosurface',
        name: 'CesiumPureIsosurface',
        kind: 'Component',
        entry: '@rayshon/cesium-isosurface',
        env: 'cesium',
        styleImport: '@rayshon/cesium-isosurface/style.css',
        summary: '纯三维等值面面板（不含体渲染切换与风场联动，轻量接入）。',
        signature: `<CesiumPureIsosurface :viewer="viewer" :box-area-class="BoxArea" :request-data="requestData" :get-url-for-time="getUrlForTime" />`,
        props: [
          { name: 'viewer', type: 'Cesium.Viewer | null', desc: 'Cesium Viewer 实例，支持延迟传入' },
          { name: 'boxAreaClass', type: 'IsosurfaceBoxAreaClass', required: true, desc: '区域框选工具类' },
          { name: 'requestData', type: '(url: string, signal?: AbortSignal) => Promise<unknown>', required: true, desc: '等值面数据加载函数' },
          { name: 'getUrlForTime', type: '(time: Date) => string', required: true, desc: '按时间生成产品 URL 的解析函数' },
        ],
        events: [
          { name: 'close', payload: '[]', desc: '点击关闭面板时触发' },
          { name: 'bounds-change', payload: '[IsosurfaceBounds | null]', desc: '框选范围变更时触发' },
        ],
        demo: 'jump-comp',
        code: `import { CesiumPureIsosurface } from '@rayshon/cesium-isosurface'
import '@rayshon/cesium-isosurface/style.css'`,
      },
      {
        id: 'createProductUrlResolver',
        name: 'createProductUrlResolver / createTimelineController',
        kind: 'Util',
        entry: '@rayshon/cesium-isosurface',
        env: 'pure',
        summary: '剥离业务 Store 的纯函数适配器，提供按时次匹配/6 分钟兜底 URL 解析与 @rayshon/timeline 控制器桥接。',
        signature: `createProductUrlResolver(options: ProductUrlResolverOptions): (time: Date) => string`,
        params: [
          { name: 'baseUrl', type: 'string', desc: '产品服务根地址，可为空字符串' },
          { name: 'getActiveTimes', type: '() => Array<Date | string | number>', desc: '可选：返回宿主可用时次列表' },
          { name: 'matchTime', type: '(time, activeTimes) => Date | string | number | null', desc: '可选：自定义时次匹配函数（可接入 @rayshon/base-hook/loader 的 matcher）' },
          { name: 'buildPath', type: '(targetTime: Date) => string', required: true, desc: '根据目标时间构造产品路径' },
          { name: 'fallbackIntervalMinutes', type: 'number', defaultValue: '6', desc: '未命中时次的向下取整步长（分钟）' },
        ],
        demo: 'none',
        code: `import { createProductUrlResolver, createTimelineController, formatCompactDateParts } from '@rayshon/cesium-isosurface'

const getUrlForTime = createProductUrlResolver({
  baseUrl: 'https://radar.example.com',
  buildPath: (t) => {
    const { YYYYMMDD, YYYYMMDDHHmm } = formatCompactDateParts(t)
    return \`RadarProducts/FuseData/\${YYYYMMDD}/\${YYYYMMDDHHmm}00_FR.dat\`
  },
})`,
      },
    ],
  },
  {
    id: 'cesium-convection',
    name: '@rayshon/cesium-convection',
    version: '0.1.0-alpha.0',
    deps: 'peer: vue, cesium, rayshon-cesium-expander',
    summary: 'Cesium 强对流产品控制面板与图层 Hook（强对流识别、强对流追踪、未来 1h/2h 预测），内置分类解析器与图标资源。',
    exportsList: [
      { subpath: '.', desc: 'CesiumConvection 面板组件、3 个独立图层 Hook 与默认图标集' },
      { subpath: './parser', desc: '纯函数强对流分类、阈值拆分与 JSON 数据解析器（无 Cesium / DOM 依赖）' },
      { subpath: './style.css', desc: '深海蓝强对流产品面板样式' },
    ],
    items: [
      {
        id: 'CesiumConvection',
        name: 'CesiumConvection',
        kind: 'Component',
        entry: '@rayshon/cesium-convection',
        env: 'cesium',
        styleImport: '@rayshon/cesium-convection/style.css',
        summary: '强对流产品控制卡片与图层生命周期管理器，集成识别分类筛选、追踪与未来 1h/2h 预测。',
        signature: `<CesiumConvection :viewer="viewer" :current-time="currentTime" :load-identify="loadIdentify" :load-trace="loadTrace" :load-forecast="loadForecast" />`,
        props: [
          { name: 'viewer', type: 'Cesium.Viewer | null', desc: 'Cesium Viewer 实例，支持延迟传入' },
          { name: 'currentTime', type: 'Date | string | { toDate(): Date } | null', desc: '当前展示时间，变化时自动刷新已开启的产品' },
          { name: 'loadIdentify', type: '(time: Date, signal?: AbortSignal) => Promise<StormIdentifyItem[] | Record<string, unknown> | null>', desc: '强对流识别数据加载器' },
          { name: 'loadTrace', type: '(time: Date, signal?: AbortSignal) => Promise<StormTracePath[] | Record<string, unknown> | null>', desc: '强对流追踪数据加载器' },
          { name: 'loadForecast', type: '(time: Date, horizon: "00060" | "00120", signal?: AbortSignal) => Promise<StormForecastItem[] | Record<string, unknown> | null>', desc: '强对流未来 1h/2h 预测数据加载器' },
          { name: 'twinkleThresholds', type: 'Partial<StormTwinkleThresholds>', desc: '闪烁判断阈值（百分比），默认 HR/RG/HA=75, TVS=90' },
          { name: 'forecastBorder', type: 'boolean', defaultValue: 'true', desc: '未来预测区域是否显示边框' },
          { name: 'forecastFill', type: 'boolean', defaultValue: 'false', desc: '未来预测区域是否填充颜色' },
        ],
        events: [
          { name: 'state-change', payload: '[ConvectionPanelState]', desc: '面板开关或分类筛选状态变化时触发' },
          { name: 'identify-select', payload: '[StormIdentifySelection | null]', desc: '点击地图上强对流识别图标时触发' },
          { name: 'identify-dblclick', payload: '[{ index: number; item: StormIdentifyItem }]', desc: '双击识别图标时触发（可用于弹出详情表）' },
          { name: 'trace-select', payload: '[{ index: number; path: StormTracePath }]', desc: '点击强对流追踪轨迹时触发' },
        ],
        demo: 'jump-comp',
        code: `import { CesiumConvection } from '@rayshon/cesium-convection'
import '@rayshon/cesium-convection/style.css'`,
      },
      {
        id: 'parseStormIdentifyData',
        name: 'parseStormIdentifyData / parseStormTraceData / parseStormForecastData',
        kind: 'Util',
        entry: '@rayshon/cesium-convection/parser',
        env: 'pure',
        summary: '将后端强对流识别、追踪与未来 1h/2h 预测原始 JSON 转换为 Cesium 渲染所需结构，支持灾害分类与闪烁阈值拆分。',
        signature: `parseStormIdentifyData(raw): StormIdentifyItem[]`,
        demo: 'none',
        code: `import { parseStormIdentifyData, splitTwinkleStorms } from '@rayshon/cesium-convection/parser'

const list = parseStormIdentifyData(rawJson)
const { defaultData, twinkleData } = splitTwinkleStorms(list)`,
      },
    ],
  },
]
