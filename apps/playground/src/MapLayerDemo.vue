<script setup lang="ts">
import { shallowRef } from 'vue'
import type { Viewer } from 'cesium'
import { useColorMapLayer } from '@rayshon/vue-map-hooks/platform'
import type { ColorConfig, GridData } from '@rayshon/vue-map-hooks/rayshon-api'

const { viewer } = defineProps<{ viewer: Viewer }>()
const enabled = shallowRef(false)
// 以华东为中心的 4×4 内存栅格，positions 是西、南、东、北边界。数值已是物理量，所以比例为 1、偏移为 0。
const data = shallowRef<GridData>({
  positions: [116, 27, 125, 34],
  width: 4,
  height: 4,
  data: new Float32Array([5, 15, 25, 15, 15, 35, 45, 25, 15, 45, 55, 35, 5, 25, 35, 15]),
  scale: 1,
  offset: 0,
  invalid: -999,
})
const colorConfig = shallowRef<ColorConfig>({
  min: 0, max: 60, mode: 'gradient', unit: 'dBZ',
  list: [
    { value: 0, color: '#408aeb' },
    { value: 20, color: '#35d0a2' },
    { value: 40, color: '#f4d65c' },
    { value: 60, color: '#ed6b68' },
  ],
})
const { layer } = useColorMapLayer({ viewer, data, enabled, colorConfig })

function toggleLayer(event: Event) {
  enabled.value = (event.target as HTMLInputElement).checked
  viewer.scene.requestRender()
}
</script>

<template>
  <label class="raster-control">
    <input type="checkbox" :checked="enabled" @change="toggleLayer">
    内存色斑图层
    <output>渲染原语 {{ layer.length }}</output>
  </label>
</template>

<style scoped>
.raster-control {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
}

.raster-control output {
  margin-inline-start: 6px;
  color: var(--muted);
}
</style>
