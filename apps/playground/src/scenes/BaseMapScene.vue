<script setup lang="ts">
import { shallowRef } from 'vue'
import { BaseMap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { reflectivityLayer } from '../reflectivityLayer'

const initialView = { longitude: 120.5, latitude: 30.5, height: 1_000_000 }
const layers = [reflectivityLayer]
const currentTime = shallowRef<Date>()
</script>

<template>
  <section class="demo-card">
    <div class="demo-heading">
      <div>
        <h2>BaseMap 综合地图场景（组合反射率）</h2>
        <code>@rayshon/base-scene</code>
      </div>
      <output class="demo-time">{{ currentTime?.toLocaleString('zh-CN') }}</output>
    </div>
    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>
    <p class="demo-note">
      示例使用本地栅格。切换时间轴时次可查看数值变化，点击色阶图例可过滤地图显示，开启拾取工具可在地图上实时采样格点反射率。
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
