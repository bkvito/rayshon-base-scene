<script setup lang="ts">
import { shallowRef } from 'vue'
import { ColorBar, type LegendData } from '@rayshon/vue-color-batch'
import '@rayshon/vue-color-batch/style.css'

// 色标保留在宿主状态中，v-model 接收组件返回的新色阶数据。
const legend = shallowRef<LegendData>({
  name: '雷达反射率',
  unit: 'dBZ',
  list: [
    { value: 5, color: '#42c2fa' },
    { value: 15, color: '#28d3a1' },
    { value: 25, color: '#87d44b' },
    { value: 35, color: '#f4d654' },
    { value: 45, color: '#f39b42' },
    { value: 55, color: '#e85b68' },
  ],
})
</script>

<template>
  <section class="demo-card" aria-labelledby="color-title">
    <div class="demo-heading">
      <div>
        <h2 id="color-title">色标</h2>
        <code>@rayshon/vue-color-batch</code>
      </div>
    </div>
    <div class="legend">
      <ColorBar v-model:data="legend" font-color="#e9f1f5" position="center" cross />
    </div>
  </section>
</template>

<style scoped>
.legend {
  max-width: 400px;
  padding: 0 20px 24px;
}
</style>
