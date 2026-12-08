<script setup lang="ts">
import { ColorBar } from '@rayshon/vue-color-batch'
import '@rayshon/vue-color-batch/style.css'
import type { LegendData } from '../types'

// data 由接入要素持有；双向绑定把各色阶的勾选状态传回要素自己的展示逻辑。
const data = defineModel<LegendData>('data', { required: true })
</script>

<template>
  <aside
    class="reflectivity-legend"
    :aria-label="`${data.name}色标`"
  >
    <ColorBar
      v-model:data="data"
      cross
      font-color="#eef2f8"
    />
  </aside>
</template>

<style scoped>
.reflectivity-legend {
  padding: 12px 16px;
  border: 1px solid #ffffff26;
  border-radius: 8px;
  background: var(--map-panel);
}
</style>
