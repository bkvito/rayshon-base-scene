<script setup lang="ts">
import { shallowRef } from 'vue'
import { BaseMap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { reflectivityLayer } from './reflectivityLayer'

// 场景使用与栅格相同的经纬度中心（度）和相机高度（米），首次进入即可查看示例数据。
const initialView = { longitude: 120.5, latitude: 30.5, height: 1_000_000 }
const layers = [reflectivityLayer]
const currentTime = shallowRef<Date>()
</script>

<template>
  <main class="playground-content">
    <h1>完整地图场景</h1>
    <section class="demo-card">
      <div class="demo-heading">
        <div>
          <h2>组合反射率</h2>
          <code>@rayshon/base-scene</code>
        </div>
        <output class="demo-time">{{ currentTime?.toLocaleString('zh-CN') }}</output>
      </div>
      <div class="scene-stage">
        <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
      </div>
      <p class="demo-note">示例使用本地栅格。切换时次可查看数值变化，点击色阶可过滤地图，开启拾取可查看格点反射率。</p>
    </section>
  </main>
</template>

<style scoped>
.scene-stage {
  position: relative;
  height: clamp(480px, 68vh, 800px);
}
.demo-time { color: var(--accent); }
</style>
