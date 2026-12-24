<script setup lang="ts">
import { computed, reactive, shallowReadonly, shallowRef, useTemplateRef, watch } from 'vue'
import type { Viewer } from 'cesium'
import { useBasemapBinding } from '@rayshon/map-switcher'
import MapLegend from './components/MapLegend.vue'
import MapTimeline from './components/MapTimeline.vue'
import SceneLayersPanel from './components/SceneLayersPanel.vue'
import SceneToolbar from './components/SceneToolbar.vue'
import { createBasemapOptions, createLocalBasemap } from './basemaps'
import { useRayshonViewer } from '@rayshon/viewer'
import '@rayshon/viewer/style.css'
import { useSceneLayers } from './useSceneLayers'
import type { RayshonMapProps, SceneToolbarSlot, TimelineChange, TimelineRange } from './types'

const props = defineProps<RayshonMapProps>()
defineSlots<{ toolbar?(props: SceneToolbarSlot): unknown }>()
const emit = defineEmits<{
  'viewer-ready': [viewer: Viewer]
  'update:modelValue': [value: Date]
  change: [value: TimelineChange]
  refresh: []
  rangeChange: [value: TimelineRange]
}>()

// 画布、工具和要素共享当前组件的 Viewer，时间游标同样独立于其他地图实例。
const cesiumContainer = useTemplateRef<HTMLElement>('cesiumContainer')
const { ready, error, viewerRef, resetView, lookDown } = useRayshonViewer(cesiumContainer, {
  initialView: () => props.initialView,
})
const showTimeline = computed(() => props.visibility?.timeline !== false)
const initialModelTime = props.modelValue?.getTime()
const currentTime = shallowRef<Date | null>(
  initialModelTime !== undefined && Number.isFinite(initialModelTime) ? new Date(initialModelTime) : null,
)
const { error: productError, selectedLayers, legends, pickOptions } = useSceneLayers(props.layers ?? [], {
  viewerRef,
  currentTime: shallowReadonly(currentTime),
})
// 解构顶层 ref 供模板自动解包，事件仍调用包提供的适配动作。
const { items, available, toggle, remove, clear, add } = selectedLayers
const basemapConfig = computed(() => props.basemapConfig ?? createLocalBasemap())
const basemapOptions = computed(() => props.basemapOptions ?? createBasemapOptions(basemapConfig.value))
// 色卡的 value 是界面标识；底图控制器接收实际色值，兼容只配置单色底图的场景。
const initialBasemap = computed(() => {
  const value = props.initialBasemap ?? basemapOptions.value[0]?.value
  return !value || value === 'color' ? '#0d1631' : value
})
// 底图与地形归当前地图所有；首次隐藏或替换工具栏时仍根据配置初始化。
// 两种服务可并发加载，各自保留错误，直到同一服务重试成功。
const basemapErrors = reactive({ imagery: '', terrain: '' })
const binding = useBasemapBinding({
  viewer: () => viewerRef.value,
  config: () => basemapConfig.value,
  value: shallowRef(initialBasemap.value),
  terrainEnabled: shallowRef(Boolean(basemapConfig.value.terrainUrl)),
  onSuccess(source) { basemapErrors[source] = '' },
  onError(cause, source) {
    basemapErrors[source] = source === 'imagery' ? '底图加载失败，请检查影像服务。' : '地形加载失败，请检查地形服务。'
    console.error(basemapErrors[source], cause)
  },
})

function publish(value: TimelineChange) {
  const time = value.currentTime.getTime()
  // 重绘或自动刷新可能报告同一时次，保留游标引用以免要素重复请求。
  if (currentTime.value?.getTime() !== time) currentTime.value = new Date(time)
  emit('change', value)
}

// 隐藏时间轴时仍同步宿主传入的 modelValue，避免依赖 currentTime 的图层失去时次更新。
watch(() => props.modelValue, value => {
  if (!value) return
  const time = value.getTime()
  if (Number.isFinite(time) && currentTime.value?.getTime() !== time) currentTime.value = new Date(time)
})

watch(viewerRef, viewer => {
  if (viewer) emit('viewer-ready', viewer)
})
</script>
<template>
  <div class="base-map" :class="{ 'is-timeline-hidden': !showTimeline }">
    <!-- canvasTarget 可把画布移到不参与 CSS 缩放的容器。defer 支持同一轮渲染中新建的目标。 -->
    <Teleport
      defer
      :to="canvasTarget ?? 'body'"
      :disabled="!canvasTarget"
    >
      <div
        ref="cesiumContainer"
        class="base-map-canvas"
        :class="{ 'is-timeline-hidden': !showTimeline }"
        aria-label="三维地图"
      />
    </Teleport>
    <div
      v-if="error || productError || basemapErrors.imagery || basemapErrors.terrain"
      class="map-error"
      role="alert"
    >
      {{ error || productError || basemapErrors.imagery || basemapErrors.terrain }}
    </div>

    <SceneLayersPanel
      v-if="visibility?.selectedLayers !== false"
      :items="items"
      :available="available"
      @toggle="toggle"
      @remove="remove"
      @clear="clear"
      @add="add"
    />
    <div
      v-if="visibility?.legend !== false && legends.length"
      class="weather-legends"
    >
      <MapLegend
        v-for="legend in legends"
        :key="legend.key"
        v-model:data="legend.data.value"
      />
    </div>
    <template v-if="visibility?.toolbar !== false">
      <div v-if="$slots.toolbar" class="custom-toolbar">
        <slot name="toolbar" :viewer="viewerRef" :basemap="binding" />
      </div>
      <SceneToolbar
        v-else
        :viewer="viewerRef"
        :ready="ready"
        :visibility="toolbarVisibility"
        :pick-options="pickOptions"
        :basemap-config="basemapConfig"
        :basemap-options="basemapOptions"
        :binding="binding"
        @restore="resetView"
        @top="lookDown"
      />
    </template>
    <MapTimeline
      v-if="showTimeline"
      :latest-time="latestTime"
      :model-value="modelValue"
      :forecast="forecast"
      :initial-scope-seconds="initialScopeSeconds"
      :can-advance="canAdvance"
      @update:model-value="emit('update:modelValue', $event)"
      @change="publish"
      @refresh="emit('refresh')"
      @range-change="emit('rangeChange', $event)"
    />
  </div>
</template>
<style scoped>
.base-map {
  --map-panel: var(--base-map-panel, var(--panel, rgb(28 41 53 / 80%)));
  --timeline-offset: 56px;
  position: absolute;
  inset: 0;
  /* 全屏工具容器不拦截地图输入，只有实际工具与图例接收鼠标事件。 */
  pointer-events: none;
}
.base-map.is-timeline-hidden {
  --timeline-offset: 0px;
}
.base-map > *:not(.weather-map-toolbar) {
  pointer-events: auto;
}
.custom-toolbar {
  /* 将插槽放在画布上方，只让工具实际占用的区域拦截地图操作。 */
  position: absolute;
  left: 10px;
  bottom: calc(10px + var(--timeline-offset, 56px));
  z-index: 3;
  max-width: calc(100% - 20px);
}
.weather-legends {
  position: absolute;
  left: 10px;
  bottom: calc(68px + var(--timeline-offset, 56px));
  z-index: 3;
  width: 460px;
  max-width: calc(100% - 20px);
  display: grid;
  gap: 6px;
}
.base-map-canvas {
  position: absolute;
  inset: 0;
  pointer-events: auto;
}
.base-map-canvas :deep(.cesium-viewer-bottom) {
  /* 画布使用实际像素，署名偏移乘以设计画布缩放系数，使左缘与工具栏对齐并避开时间轴。 */
  left: calc(10px * var(--base-map-scale, 1)) !important;
  bottom: calc(112px * var(--base-map-scale, 1)) !important;
}
.base-map-canvas.is-timeline-hidden :deep(.cesium-viewer-bottom) {
  bottom: calc(56px * var(--base-map-scale, 1)) !important;
}
.map-error {
  position: absolute;
  top: 100px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1;
  padding: 12px 20px;
  border-radius: 8px;
  background: var(--map-panel);
  color: #ff9b91;
}
</style>

<style>
/* 拾取面板挂到 body，通过视口像素定位，避免被地图外层缩放二次变换。 */
.base-scene-pick-panel {
  --map-pick-background: var(--base-map-panel, var(--panel, rgb(28 41 53 / 80%)));
  --map-pick-min-width: 220px;
  --map-pick-padding: 12px 16px;
  --map-pick-font-size: 16px;
  --map-pick-line-height: 1.6;
  --map-pick-title-margin: 8px;
  --map-pick-title-weight: 600;
}
</style>
