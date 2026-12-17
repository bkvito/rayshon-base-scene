<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { Cartesian3, Color, ImageryLayer, Rectangle, TileMapServiceImageryProvider, Viewer } from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import { BoxArea, newTrigger } from 'rayshon-cesium-expander'
import rawConverter from 'rayshon-binary2json'
import { transformBinaryData, type BinaryConverter } from '@rayshon/base-hook/worker'
import {
  CesiumIsosurface,
  CesiumPureIsosurface,
  createProductUrlResolver,
  createTimelineController,
  formatCompactDateParts,
  type IsosurfaceBounds,
} from '@rayshon/cesium-isosurface'
import '@rayshon/cesium-isosurface/style.css'

// 兼容 Webpack UMD (__esModule) 在不同打包器下的单层/双层 default 导出。
const converter: BinaryConverter =
  typeof rawConverter === 'function'
    ? rawConverter
    : (rawConverter as { default: BinaryConverter }).default

const PRODUCT_BASE_URL =
  'http://192.168.1.67:8699/product/239data6/RadarArray/ArrayAlgBasic/radarData/OutputProducts'

const container = useTemplateRef<HTMLDivElement>('map')
const viewer = shallowRef<Viewer | null>(null)
const panelOpen = ref(false)
const panelVariant = ref<'full' | 'pure'>('full')
const playing = ref(false)
const currentTime = shallowRef(new Date('2025-06-14T14:00:00+08:00'))
const lastRequestedUrl = ref('')
const lastBounds = ref<IsosurfaceBounds | null>(null)
const errorMessage = shallowRef('')

const timelineController = createTimelineController({
  isPlaying: () => playing.value,
  pause: () => { playing.value = false },
  resume: () => { playing.value = true },
})

const getUrlForTime = createProductUrlResolver({
  baseUrl: PRODUCT_BASE_URL,
  buildPath: (targetTime) => {
    const { YYYYMMDD, YYYYMMDDHHmm } = formatCompactDateParts(targetTime)
    return `RadarProducts/FuseDataX/${YYYYMMDD}/ZJSXAA_${YYYYMMDDHHmm}00_FR.dat`
  },
})

const getWindUrlForTime = createProductUrlResolver({
  baseUrl: PRODUCT_BASE_URL,
  buildPath: (targetTime) => {
    const { YYYYMMDD, YYYYMMDDHHmm } = formatCompactDateParts(targetTime)
    return `RadarProducts/awrWindX/${YYYYMMDD}/ZJSXAA_${YYYYMMDDHHmm}00_AUVW_L.dat`
  },
})

async function requestRadarData(url: string, signal?: AbortSignal) {
  lastRequestedUrl.value = url
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`雷达数据请求失败 (${response.status}): ${url}`)
  }
  const buffer = await response.arrayBuffer()
  return transformBinaryData(buffer, converter, false)
}

onMounted(async () => {
  try {
    const imagery = await TileMapServiceImageryProvider.fromUrl(
      `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    )
    if (!container.value) return
    const instance = new Viewer(container.value, {
      baseLayer: new ImageryLayer(imagery),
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
    })
    // 标出 ZJSXAA_20250614140000_FR.dat 实际覆盖范围，方便框选时落在有效数据区内。
    instance.entities.add({
      rectangle: {
        coordinates: Rectangle.fromDegrees(119.76, 29.193, 121.365, 30.759),
        fill: false,
        outline: true,
        outlineColor: Color.CYAN.withAlpha(0.5),
      },
    })
    instance.camera.setView({ destination: Cartesian3.fromDegrees(120.56, 29.98, 280_000) })
    viewer.value = instance
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
  }
})

onUnmounted(() => {
  panelOpen.value = false
  viewer.value?.destroy()
  viewer.value = null
})
</script>

<template>
  <section class="demo-card" aria-labelledby="isosurface-title">
    <div class="demo-heading">
      <div>
        <h2 id="isosurface-title">Cesium 三维等值面</h2>
        <code>@rayshon/cesium-isosurface</code>
      </div>
      <div class="isosurface-actions">
        <label>
          面板模式
          <select v-model="panelVariant">
            <option value="full">完整面板（等值面 / 体渲染 / 风场）</option>
            <option value="pure">纯等值面（CesiumPureIsosurface）</option>
          </select>
        </label>
        <button type="button" @click="panelOpen = !panelOpen">
          {{ panelOpen ? '关闭等值面面板' : '打开等值面面板' }}
        </button>
      </div>
    </div>

    <div class="isosurface-stage">
      <div ref="map" class="isosurface-map"></div>
      <CesiumIsosurface
        v-if="panelOpen && panelVariant === 'full'"
        :viewer="viewer"
        :box-area-class="BoxArea"
        :trigger="newTrigger"
        :current-time="currentTime"
        :timeline="timelineController"
        :request-data="requestRadarData"
        :get-url-for-time="getUrlForTime"
        :request-wind-data="requestRadarData"
        :get-wind-url-for-time="getWindUrlForTime"
        @close="panelOpen = false"
        @bounds-change="(bounds) => lastBounds = bounds"
      />
      <CesiumPureIsosurface
        v-else-if="panelOpen && panelVariant === 'pure'"
        :viewer="viewer"
        :box-area-class="BoxArea"
        :trigger="newTrigger"
        :current-time="currentTime"
        :timeline="timelineController"
        :request-data="requestRadarData"
        :get-url-for-time="getUrlForTime"
        @close="panelOpen = false"
        @bounds-change="(bounds) => lastBounds = bounds"
      />
    </div>

    <p v-if="errorMessage" class="demo-note" role="alert">{{ errorMessage }}</p>
    <p v-else class="demo-note">
      示例时次：<code>{{ currentTime.toLocaleString('zh-CN') }}</code>
      · 解析地址：<code>{{ lastRequestedUrl || getUrlForTime(currentTime) }}</code>
      <span v-if="lastBounds"> · 框选范围：<code>{{ lastBounds.map((v) => v.toFixed(3)).join(', ') }}</code></span>
    </p>
  </section>
</template>

<style scoped>
.isosurface-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.isosurface-stage {
  position: relative;
}
.isosurface-map {
  height: clamp(320px, 56vh, 600px);
  overflow: hidden;
}
</style>
