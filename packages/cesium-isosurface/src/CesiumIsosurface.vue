<script setup lang="ts">
import { computed, ref } from 'vue'
import { IsosurfacePanel } from 'rayshon-high-performance-gis'
import { useContainedPanelDrag } from './panelDrag'
import type { CesiumIsosurfaceProps, IsosurfaceBounds } from './types'

const props = withDefaults(defineProps<CesiumIsosurfaceProps>(), {
  viewer: null,
  currentTime: null,
  requestWindData: null,
  getWindUrlForTime: null,
  timeline: null,
  smoothIterations: 2,
  initialMode: 'isosurface',
})

const emit = defineEmits<{
  close: []
  'bounds-change': [bounds: IsosurfaceBounds | null]
}>()

// 底层 IsosurfacePanel 在 setup 阶段即强依赖 viewer 与 boxAreaClass，就绪后再挂载可支持宿主延迟传入。
const isReady = computed(() => Boolean(props.viewer && props.boxAreaClass))
const wrapperRef = ref<HTMLElement | null>(null)
useContainedPanelDrag(wrapperRef, isReady)
</script>

<template>
  <div v-if="isReady" ref="wrapperRef" class="rayshon-isosurface-host">
    <IsosurfacePanel
      :viewer="props.viewer"
      :box-area-class="props.boxAreaClass"
      :current-time="props.currentTime"
      :request-data="props.requestData"
      :get-url-for-time="props.getUrlForTime"
      :request-wind-data="props.requestWindData"
      :get-wind-url-for-time="props.getWindUrlForTime"
      :timeline="props.timeline"
      :smooth-iterations="props.smoothIterations"
      :trigger="props.trigger"
      :initial-mode="props.initialMode"
      @close="emit('close')"
      @bounds-change="(bounds: IsosurfaceBounds | null) => emit('bounds-change', bounds)"
    />
  </div>
</template>

<style>
.rayshon-isosurface-host {
  display: contents;
}
</style>
