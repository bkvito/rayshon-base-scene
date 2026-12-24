<script setup lang="ts">
import { computed, ref } from 'vue'
import { PureIsosurfacePanel } from 'rayshon-high-performance-gis'
import { useContainedPanelDrag } from './panelDrag'
import type { CesiumPureIsosurfaceProps, IsosurfaceBounds } from './types'

const props = withDefaults(defineProps<CesiumPureIsosurfaceProps>(), {
  viewer: null,
  currentTime: null,
  timeline: null,
  smoothIterations: 2,
})

const emit = defineEmits<{
  close: []
  'bounds-change': [bounds: IsosurfaceBounds | null]
}>()

const isReady = computed(() => Boolean(props.viewer && props.boxAreaClass))
const wrapperRef = ref<HTMLElement | null>(null)
useContainedPanelDrag(wrapperRef, isReady)
</script>

<template>
  <div v-if="isReady" ref="wrapperRef" class="rayshon-isosurface-host">
    <PureIsosurfacePanel
      :viewer="props.viewer"
      :box-area-class="props.boxAreaClass"
      :current-time="props.currentTime"
      :request-data="props.requestData"
      :get-url-for-time="props.getUrlForTime"
      :timeline="props.timeline"
      :smooth-iterations="props.smoothIterations"
      :trigger="props.trigger"
      @close="emit('close')"
      @bounds-change="(bounds: IsosurfaceBounds | null) => emit('bounds-change', bounds)"
    />
  </div>
</template>
