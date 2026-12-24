<script setup lang="ts">
import { onUnmounted, ref, shallowRef } from 'vue'
import { Cartesian3, Cartographic, Math as CesiumMath, type Viewer } from 'cesium'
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
const cameraInfo = ref('等待 Viewer 初始化...')
const logs = ref<string[]>([
  `使用 <RayshonViewer> 创建独立无业务 UI 底座（默认已挂载 ${DEFAULT_VIEWER_PLUGINS.length} 个内置插件），无内置时间轴/工具栏/底图控制器`,
])

let removeCameraListener: (() => void) | undefined

const basemapConfig: BasemapConfig = {
  tiles: {
    satellite: {
      typeMap: 'gaode',
      tile: `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    },
  },
}

// 演示与原子包 @rayshon/map-switcher 无冲突组合：底座不带内置底图控制器，由宿主自由接管。
const terrainEnabled = ref(false)
const basemap = useBasemapBinding({
  viewer: () => viewerRef.value,
  config: () => basemapConfig,
  value: basemapValue,
  terrainEnabled,
  onError: (err, source) => {
    appendLog(`底图/地形(${source})加载失败：${err instanceof Error ? err.message : String(err)}`)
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

function appendLog(text: string) {
  const time = new Date().toLocaleTimeString('zh-CN')
  logs.value = [`[${time}] ${text}`, ...logs.value].slice(0, 4)
}

function onViewerReady(viewer: Viewer) {
  viewerRef.value = viewer
  updateCameraInfo(viewer)
  removeCameraListener?.()
  removeCameraListener = viewer.camera.changed.addEventListener(() => {
    updateCameraInfo(viewer)
  })
  appendLog('@ready 触发：ExpanderViewer 初始化完成，默认请求按需渲染模式')
}

function onViewerError(message: string) {
  appendLog(`@error：${message}`)
}

function flyToCity(label: string, lon: number, lat: number, height: number, pitchDeg = -45) {
  const viewer = viewerRef.value
  if (!viewer || viewer.isDestroyed()) return
  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(lon, lat, height),
    orientation: {
      heading: 0,
      pitch: CesiumMath.toRadians(pitchDeg),
      roll: 0,
    },
  })
  viewer.scene.requestRender()
  updateCameraInfo(viewer)
  appendLog(`切换倾斜视角 -> ${label}（pitch=${pitchDeg}°，可点击 lookDown 恢复垂直俯视）`)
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
      >
        <template #default="{ ready, resetView, lookDown }">
          <div class="viewer-floating-bar">
            <span class="status-pill" :class="{ ok: ready }">
              {{ ready ? 'ready: true' : 'initializing...' }}
            </span>

            <button type="button" class="mini-btn" :disabled="!ready" @click="() => { resetView(); appendLog('调用 resetView() 复位初始视角') }">
              resetView（复位）
            </button>
            <button type="button" class="mini-btn" :disabled="!ready" @click="() => { lookDown(); appendLog('调用 lookDown() 保持位置垂直俯视') }">
              lookDown（垂直俯视）
            </button>
            <button type="button" class="mini-btn" :disabled="!ready" @click="flyToCity('杭州西湖', 120.15, 30.25, 180_000, -40)">
              倾斜定位杭州
            </button>
            <button type="button" class="mini-btn" :disabled="!ready" @click="flyToCity('北京', 116.4, 39.9, 320_000, -35)">
              倾斜定位北京
            </button>

            <span class="divider" />

            <button
              type="button"
              class="mini-btn"
              :class="{ active: basemapValue === 'satellite' }"
              @click="basemap.select('satellite')"
            >
              本地影像
            </button>
            <button
              type="button"
              class="mini-btn"
              :class="{ active: basemapValue === '#0f172a' }"
              @click="basemap.select('#0f172a')"
            >
              纯色 #0f172a
            </button>
          </div>
        </template>
      </RayshonViewer>
    </div>

    <div class="telemetry-panel">
      <div class="kv-row">
        <span>当前相机：<code class="accent">{{ cameraInfo }}</code></span>
        <span>内置插件：<strong class="accent">{{ DEFAULT_VIEWER_PLUGINS.length }}</strong> 个</span>
      </div>
      <ul class="log-list">
        <li v-for="(line, i) in logs" :key="i">{{ line }}</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}

.viewer-floating-bar {
  position: absolute;
  top: 14px;
  left: 14px;
  right: 14px;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(16, 23, 32, 0.84);
  border: 1px solid var(--border);
  backdrop-filter: blur(8px);
  font-size: 12px;
}

.status-pill {
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  color: var(--muted);
  font-family: ui-monospace, monospace;
}

.status-pill.ok {
  background: rgba(144, 225, 203, 0.16);
  color: var(--accent);
}

.divider {
  width: 1px;
  height: 16px;
  background: var(--border);
}

.mini-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  cursor: pointer;
}

.mini-btn:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}

.mini-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mini-btn.active {
  background: var(--accent);
  color: #101720;
  border-color: var(--accent);
  font-weight: 600;
}

.telemetry-panel {
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  display: grid;
  gap: 8px;
  font-size: 12px;
}

.kv-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 20px;
  color: var(--muted);
}

.accent {
  color: var(--accent);
  font-family: ui-monospace, monospace;
}

.log-list {
  margin: 0;
  padding: 8px 12px;
  list-style: none;
  border-radius: 8px;
  background: #101720;
  border: 1px solid var(--border);
  font-family: ui-monospace, monospace;
  color: var(--muted);
  display: grid;
  gap: 4px;
}
</style>
