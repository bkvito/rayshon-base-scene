<script setup lang="ts">
import { onUnmounted, ref, shallowRef } from 'vue'
import { Cartographic, Math as CesiumMath, type Viewer } from 'cesium'
import {
  DEFAULT_VIEWER_PLUGINS,
  RayshonViewer,
  type InitialView,
} from '@rayshon/viewer'
import '@rayshon/viewer/style.css'
import { useBasemapBinding, type BasemapConfig } from '@rayshon/map-switcher'

const initialView: InitialView = { longitude: 120.5, latitude: 30.3, height: 900_000 }
const viewerRef = shallowRef<Viewer>()
const basemapValue = ref('satellite')
const terrainEnabled = ref(false)
const cameraInfo = ref('等待 Viewer 初始化...')
const errorText = ref('')

let removeCameraListener: (() => void) | undefined

const basemapConfig: BasemapConfig = {
  tiles: {
    satellite: {
      typeMap: 'gaode',
      tile: `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    },
  },
}

// 底座不带内置底图控制器，这里搭配 @rayshon/map-switcher 加载本地离线影像。
useBasemapBinding({
  viewer: () => viewerRef.value,
  config: () => basemapConfig,
  value: basemapValue,
  terrainEnabled,
  onError: (err, source) => {
    errorText.value = `底图/地形(${source})加载失败：${err instanceof Error ? err.message : String(err)}`
  },
})

function updateCameraInfo(viewer: Viewer) {
  if (viewer.isDestroyed()) return
  const carto = Cartographic.fromCartesian(viewer.camera.positionWC)
  const lon = CesiumMath.toDegrees(carto.longitude).toFixed(3)
  const lat = CesiumMath.toDegrees(carto.latitude).toFixed(3)
  const altKm = (carto.height / 1000).toFixed(1)
  const pitchDeg = CesiumMath.toDegrees(viewer.camera.pitch).toFixed(1)
  cameraInfo.value = `经度 ${lon}° · 纬度 ${lat}° · 高度 ${altKm} km · 俯仰 ${pitchDeg}°`
}

function onViewerReady(viewer: Viewer) {
  viewerRef.value = viewer
  updateCameraInfo(viewer)
  removeCameraListener?.()
  removeCameraListener = viewer.camera.changed.addEventListener(() => {
    updateCameraInfo(viewer)
  })
}

function onViewerError(message: string) {
  errorText.value = message
}

onUnmounted(() => {
  removeCameraListener?.()
  removeCameraListener = undefined
})
</script>

<template>
  <section class="demo-card">
    <div class="scene-stage">
      <RayshonViewer
        :initial-view="initialView"
        @ready="onViewerReady"
        @error="onViewerError"
      />
    </div>

    <div class="scene-footer">
      <span v-if="errorText" class="err">{{ errorText }}</span>
      <span v-else class="muted">当前相机：<code class="accent">{{ cameraInfo }}</code></span>
      <span class="muted">内置插件：<strong class="accent">{{ DEFAULT_VIEWER_PLUGINS.length }}</strong> 个</span>
    </div>
  </section>
</template>

<style scoped>
.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}

.scene-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 20px;
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  font-size: 12px;
}

.muted {
  color: var(--muted);
}

.accent {
  color: var(--accent);
  font-family: ui-monospace, monospace;
}

.err {
  color: #fca5a5;
}
</style>
