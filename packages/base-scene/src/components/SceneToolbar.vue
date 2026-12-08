<script setup lang="ts">
import { computed, reactive, shallowRef, toRef, watch } from 'vue'
import type { Viewer } from 'cesium'
import { MapToolbar, type ToolbarItem, type ToolbarScaleState } from '@rayshon/toolbar'
import '@rayshon/toolbar/style.css'
import type { BasemapConfig, BasemapOption, MapPickOptions, ToolbarVisibility } from '../types'
import { formatDistance, useMapInteractions } from '../useMapInteractions'

// props 提供宿主的同一个 Viewer；适配层只连接工具意图，不创建新的地图实例。
const props = defineProps<{
  viewer?: Viewer
  ready: boolean
  shown: boolean
  visibility?: ToolbarVisibility
  pickOptions?: MapPickOptions
  basemapConfig: BasemapConfig
  basemapOptions: BasemapOption[]
  initialBasemap: string
}>()
const emit = defineEmits<{ restore: []; top: [] }>()
// folded 由宿主持有，以满足工具栏受控组件的折叠契约。
const folded = shallowRef(false)
// basemapOpen 仅控制面板显隐；关闭面板不能改变内置控制器拥有的底图。
const basemapOpen = shallowRef(false)
// terrainEnabled 在配置高程服务时默认加载地形，不依赖地图面板是否展开。
const terrainEnabled = shallowRef(!!props.basemapConfig.terrainUrl)
// selected 通过模型接收成功切换结果；宿主不再响应点击重复创建图层。
const selected = shallowRef(props.initialBasemap)
// toolbarError 显示包上报的操作错误；成功切换底图后清除，允许用户重试。
const toolbarError = shallowRef('')
// 在父页面初始化 Viewer 前注册监听，沿用现有测距、坐标拾取与资源清理流程。
const { mode, drawing, position, distance, scale, hint, start, clear } = useMapInteractions(toRef(props, 'viewer'))
// interactiveTools 记录内置拾取和画笔的开启状态，按钮被隐藏时可同步结束交互。
const interactiveTools = reactive({ mouseValue: false, drawTool: false })
// disabled 从场景就绪状态派生，防止按钮向尚未初始化的地图发出命令。
const disabled = computed<ToolbarVisibility>(() => ({
  restoreView: !props.ready, topView: !props.ready, ranging: !props.ready, map: !props.ready,
}))
// scaleState 只适配包的字段契约；距离和像素宽度由既有地图算法提供，经纬度保留四位小数便于阅读。
const scaleState = computed<ToolbarScaleState>(() => ({
  longitude: position.value?.longitude.toFixed(4) ?? '—',
  latitude: position.value?.latitude.toFixed(4) ?? '—',
  distanceLabel: scale.value?.label,
  barWidth: scale.value?.width,
}))

function onCheckedChange(checked: ToolbarVisibility) {
  interactiveTools.mouseValue = checked.mouseValue ?? false
  interactiveTools.drawTool = checked.drawTool ?? false
}

// 隐藏整个工具栏或单个工具时释放相机和鼠标，底图控制器继续挂载，维持已加载的影像与地形。
watch([() => props.shown, () => props.visibility], ([shown, visibility]) => {
  if (!shown || visibility?.ranging === false) mode.value = ''
  if (!shown || visibility?.map === false) basemapOpen.value = false
  if (!shown || visibility?.mouseValue === false) interactiveTools.mouseValue = false
  if (!shown || visibility?.drawTool === false) interactiveTools.drawTool = false
}, { deep: true })

// item 是包发出的业务标识，checked 是期望开关状态；回写 mode 才能同步按钮与测距面板。
function onActivate(item: ToolbarItem, checked: boolean) {
  if (!props.ready) return
  basemapOpen.value = item.value === 'map' && checked
  if (item.value === 'ranging') {
    mode.value = checked ? 'ranging' : ''
    return
  }
  mode.value = ''
  if (item.value === 'restoreView') emit('restore')
  if (item.value === 'topView') emit('top')
}

// cause 由包的统一 error 事件提供；这里只反馈错误，不接管底图回滚和资源清理。
function onToolbarError(cause: unknown) {
  toolbarError.value = '地图工具操作失败，请重试或检查地图服务。'
  console.error('地图工具操作失败', cause)
}

// 绘制期间暂停相机拖动，避免左键标点同时移动地图；退出、切换实例或卸载时恢复原状态。
watch([toRef(props, 'viewer'), drawing], ([viewer, active], _previous, onCleanup) => {
  if (!viewer || viewer.isDestroyed() || !active) return
  const controller = viewer.scene.screenSpaceCameraController
  const previousInputs = controller.enableInputs
  controller.enableInputs = false
  onCleanup(() => {
    if (!viewer.isDestroyed()) controller.enableInputs = previousInputs
  })
}, { flush: 'sync' })
</script>

<template>
  <MapToolbar
    v-model:folded="folded"
    v-model:basemap="selected"
    v-model:terrain-enabled="terrainEnabled"
    class="weather-map-toolbar"
    :viewer="viewer"
    :basemap-config="basemapConfig"
    :basemap-options="basemapOptions"
    :visibility="visibility"
    :disabled="disabled"
    :checked="{ ranging: mode === 'ranging', map: basemapOpen, ...interactiveTools }"
    :scale="scaleState"
    :pick-options="pickOptions"
    :ranging="{ toolId: 'ranging', active: mode === 'ranging', drawing, hint: `${hint} · ${formatDistance(distance)}` }"
    @update:checked="onCheckedChange"
    @activate="onActivate"
    @draw="start"
    @clear="clear"
    @basemap-change="toolbarError = ''"
    @error="onToolbarError"
  >
    <template #panels>
      <p
        v-if="toolbarError"
        class="toolbar-error"
        role="alert"
      >
        {{ toolbarError }}
      </p>
    </template>
  </MapToolbar>
</template>

<style scoped>
.toolbar-error {
  /* 错误独立于底图面板，自动初始化失败时也能看到提示。 */
  position: absolute;
  left: 0;
  bottom: 52px;
  margin: 0;
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--map-panel);
  color: #ff9b91;
  font-size: 12px;
}

.weather-map-toolbar {
  /* 工具栏沿地图两侧留白，底部为时间轴预留空间。 */
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 66px;
  z-index: 3;
  gap: 16px;
  pointer-events: none;
  --toolbar-background: var(--map-panel);
  --toolbar-accent: #8dc9ff;
  --toolbar-button-size: 44px;
}

.weather-map-toolbar :deep(.ranging-actions),
.weather-map-toolbar :deep(.basemap-panel) {
  /* 色标位于工具栏上方，测距面板继续上移，避免遮挡色阶和数值。 */
  bottom: 140px;
}

.weather-map-toolbar :deep(.ranging-actions),
.weather-map-toolbar :deep(.basemap-panel),
.weather-map-toolbar :deep(.map-draw) {
  /* 工具栏包只提供按钮底色变量，展开面板在这里接入看板主题。 */
  background: var(--map-panel);
}

.weather-map-toolbar :deep(.basemap-panel.has-terrain) {
  /* 地形按钮与底图缩略图并排；宽度上限取工具栏可用宽度，超出时选项自动换行。 */
  min-width: min(525px, 100%);
  max-width: 100%;
}
</style>
