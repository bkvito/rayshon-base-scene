<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import type { Viewer } from 'cesium'
import { useRayshonViewer } from './useRayshonViewer'
import type { RayshonViewerProps, RayshonViewerSlot } from './types'

const props = defineProps<RayshonViewerProps>()
defineSlots<{ default?(props: RayshonViewerSlot): unknown }>()
const emit = defineEmits<{
  ready: [viewer: Viewer]
  error: [message: string]
}>()

const container = useTemplateRef<HTMLElement>('container')
const { ready, error, viewerRef, resetView, lookDown } = useRayshonViewer(container, {
  initialView: () => props.initialView,
  viewerOptions: props.viewerOptions,
  plugins: props.plugins,
  extraPlugins: props.extraPlugins,
  debug: props.debug,
  minimumZoomDistance: props.minimumZoomDistance,
})

watch(viewerRef, viewer => {
  if (viewer) emit('ready', viewer)
})

watch(error, message => {
  if (message) emit('error', message)
})

defineExpose({
  viewerRef,
  ready,
  error,
  resetView,
  lookDown,
})
</script>

<template>
  <div class="rayshon-viewer">
    <div
      ref="container"
      class="rayshon-viewer-canvas"
      :aria-label="ariaLabel ?? '三维地图'"
    />
    <div
      v-if="error"
      class="rayshon-viewer-error"
      role="alert"
    >
      {{ error }}
    </div>
    <slot
      :viewer="viewerRef"
      :ready="ready"
      :error="error"
      :reset-view="resetView"
      :look-down="lookDown"
    />
  </div>
</template>

<style scoped>
.rayshon-viewer {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.rayshon-viewer-canvas {
  position: absolute;
  inset: 0;
}

.rayshon-viewer-error {
  position: absolute;
  inset: 16px;
  z-index: 1;
  display: grid;
  place-items: center;
  padding: 12px 20px;
  border-radius: 8px;
  background: rgb(28 41 53 / 85%);
  color: #ff9b91;
  font-size: 13px;
}
</style>
