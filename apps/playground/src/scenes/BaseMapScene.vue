<script setup lang="ts">
import { shallowRef } from 'vue'
import { BaseMap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'

const initialView = { longitude: 120.5, latitude: 30.5, height: 1_000_000 }
const currentTime = shallowRef<Date>()
</script>

<template>
  <section class="demo-card">
    <div class="demo-heading">
      <div>
        <h2>BaseMap 综合地图场景</h2>
        <code>@rayshon/base-scene</code>
      </div>
      <output class="demo-time">{{ currentTime?.toLocaleString('zh-CN') }}</output>
    </div>
    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" />
    </div>
    <p class="demo-note">
      纯底图基础场景，默认不加载回波图层。可通过底部工具栏体验视角还原、垂直俯视、测距、拾取、标绘、底图切换与时间轴联动。
    </p>
  </section>
</template>

<style scoped>
.scene-stage {
  position: relative;
  height: clamp(480px, 68vh, 800px);
}
.demo-time {
  color: var(--accent);
  font-family: ui-monospace, monospace;
  font-size: 13px;
}
</style>
