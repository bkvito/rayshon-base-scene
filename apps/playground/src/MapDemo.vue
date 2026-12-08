<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { Cartesian3, Color, Viewer } from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import { MapToolbar, type BasemapConfig, type PickResult, type ToolbarItem } from '@rayshon/toolbar'
import '@rayshon/toolbar/style.css'
import MapLayerDemo from './MapLayerDemo.vue'

// 地图容器、Viewer 和释放时机归宿主，浅层引用让 Cesium 保持原生对象身份。
const container = useTemplateRef<HTMLDivElement>('viewer')
const viewer = shallowRef<Viewer>()
const basemap = shallowRef('#234953')
const picked = shallowRef<PickResult | null>(null)
const drawingCount = shallowRef(0)
const errorMessage = shallowRef('')
let unsubscribeEntities: (() => void) | undefined

// 示例用 Cesium 自带的低分辨率全球影像和纯色底图演示切换，无需业务服务。
const basemapConfig: BasemapConfig = {
  tiles: {
    satellite: {
      // 现有 gaode 适配入口读取 TMS 目录中的投影、行号及层级配置。
      typeMap: 'gaode',
      tile: `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    },
  },
}

function reportError(error: unknown) {
  errorMessage.value = error instanceof Error ? error.message : String(error)
}

function resetView(item?: ToolbarItem) {
  if (item && item.value !== 'restoreView' && item.value !== 'topView') return
  // 经纬度使用度、高度使用米，初始视角缩放至华东附近以便拾取和绘制。
  viewer.value?.camera.setView({ destination: Cartesian3.fromDegrees(120.58, 30.03, 1_200_000) })
}

onMounted(() => {
  if (!container.value) return
  try {
    const map = new Viewer(container.value, {
      baseLayer: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      fullscreenButton: false,
      navigationHelpButton: false,
      infoBox: false,
      selectionIndicator: false,
      animation: false,
      timeline: false,
      requestRenderMode: true,
    })
    map.scene.globe.baseColor = Color.fromCssColorString('#234953')
    unsubscribeEntities = map.entities.collectionChanged.addEventListener(() => {
      drawingCount.value = map.entities.values.length
    })
    viewer.value = map
    resetView()
  } catch (error) {
    reportError(error)
  }
})

onUnmounted(() => {
  unsubscribeEntities?.()
  if (viewer.value && !viewer.value.isDestroyed()) viewer.value.destroy()
  viewer.value = undefined
})
</script>

<template>
  <main class="playground-content">
    <h1>地图示例</h1>
    <section class="demo-card" aria-labelledby="map-title">
      <div class="demo-heading">
        <div>
          <h2 id="map-title">Cesium 地图工具栏</h2>
          <code>@rayshon/toolbar</code>
        </div>
        <output class="map-readout" aria-live="polite">底图 {{ basemap }} · 绘制实体 {{ drawingCount }}</output>
      </div>
      <div class="map-stage">
        <div ref="viewer" class="viewer" aria-label="Cesium 地图"></div>
        <div class="map-tools">
          <MapToolbar
            v-if="viewer"
            v-model:basemap="basemap"
            :viewer="viewer"
            :basemap-config="basemapConfig"
            :visibility="{ ranging: false }"
            @activate="resetView"
            @pick-result="picked = $event"
            @error="reportError"
          />
        </div>
      </div>
      <div v-if="viewer" class="demo-note"><MapLayerDemo :viewer="viewer" /></div>
      <p v-if="errorMessage" class="demo-note" role="alert">{{ errorMessage }}</p>
      <p v-else class="demo-note">
        <template v-if="picked">
          {{ picked.rows.map(row => `${row.label} ${row.value}${row.unit ?? ''}`).join(' · ') }}
        </template>
        <template v-else>开启拾取后在地图上移动鼠标，或打开画笔绘制图形。</template>
      </p>
    </section>
  </main>
</template>

<style scoped>
.map-stage {
  position: relative;
  height: clamp(360px, 62vh, 700px);
  background: #111c2b;
}

.viewer {
  width: 100%;
  height: 100%;
}

.map-tools {
  position: absolute;
  z-index: 1;
  left: 10px;
  bottom: 30px;
}

.map-readout {
  color: var(--accent);
  font: 14px ui-monospace, monospace;
}
</style>
