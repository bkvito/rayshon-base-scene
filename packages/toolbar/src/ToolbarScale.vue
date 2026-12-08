<script setup lang="ts">
import type { ToolbarScaleState } from './types';
// scale 是地图引擎转换后的状态，组件不读取地图实例。
defineProps<{ scale: ToolbarScaleState }>();
</script>
<template>
  <div class="map-scale">
    <div
      v-if="
        scale.distanceLabel &&
        Number.isFinite(scale.barWidth) &&
        (scale.barWidth ?? 0) > 0
      "
      class="scale-box"
    >
      <p>{{ scale.distanceLabel }}</p>
      <span class="scale" :style="{ width: scale.barWidth + 'px' }"></span>
    </div>
    <div class="position-wrap">
      <p>经度 {{ scale.longitude }}</p>
      <p>纬度 {{ scale.latitude }}</p>
    </div>
  </div>
</template>
<style scoped>
.map-scale,
.position-wrap {
  display: flex;
  align-items: center;
}
.map-scale {
  color: var(--toolbar-color, #fff);
  pointer-events: none;
}
p {
  margin: 0;
  font-size: 12px;
  text-shadow:
    0 1px #000,
    1px 0 #000,
    0 -1px #000,
    -1px 0 #000;
}
p + p {
  margin-left: 6px;
}
.scale-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-right: 8px;
}
.scale {
  transform: var(--toolbar-scale-transform, none);
  transform-origin: center;
  display: block;
  height: 4px;
  background: #fff;
  border: 1px solid #000;
  box-sizing: border-box;
  position: relative;
}
.scale::before,
.scale::after {
  content: '';
  position: absolute;
  bottom: 2px;
  height: 4px;
  width: 2px;
  background: #fff;
  border: 1px solid #000;
  border-bottom: none;
}
.scale::before {
  left: -1px;
}
.scale::after {
  right: -1px;
}
</style>
