<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { Cartesian3, ImageryLayer, TileMapServiceImageryProvider, Viewer } from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import {
  CesiumConvection,
  type ConvectionPanelState,
  type StormForecastHorizon,
  type StormIdentifySelection,
  type StormTracePath,
} from '@rayshon/cesium-convection'
import '@rayshon/cesium-convection/style.css'

const container = useTemplateRef<HTMLDivElement>('map')
const viewer = shallowRef<Viewer | null>(null)
const currentTime = shallowRef(new Date('2025-06-14T14:00:00+08:00'))
const errorMessage = shallowRef('')
const panelState = ref<ConvectionPanelState>({
  identifyEnabled: true,
  selectedStormTypes: ['HR', 'RG', 'HA', 'TVS'],
  traceEnabled: true,
  forecastHorizon: '00060',
})
const selectedSummary = ref('')

// 覆盖浙江绍兴区域的演示强对流数据（直接采用后端原始 JSON 结构，验证内置解析器）。
const DEMO_IDENTIFY_RAW = {
  40: {
    storm_hr: {
      HRAcc: 0.84,
      RGAcc: 0.35,
      HAAcc: 0.2,
      TVSAcc: 0,
      centroid: [[120.48, 30.05]],
      futureCentroid: [[120.58, 30.12], [120.68, 30.18]],
      area: 26.4,
      meanIntensity: 48.6,
      maxDbzBbox: 58.2,
      maxDbzIndex: [6.2],
      massHgt: 4.5,
      POSH: 18,
      MEHS: 0.4,
      rainfallIntensity: 46.8,
      outline: [
        [120.38, 29.96],
        [120.58, 29.96],
        [120.6, 30.14],
        [120.39, 30.13],
        [120.38, 29.96],
      ],
    },
    storm_rg: {
      HRAcc: 0.4,
      RGAcc: 0.68,
      HAAcc: 0.2,
      TVSAcc: 0,
      centroid: [[120.78, 29.92]],
      futureCentroid: [[120.88, 29.97], [120.98, 30.03]],
      area: 19.2,
      meanIntensity: 44.3,
      maxDbzBbox: 53.5,
      maxDbzIndex: [5.1],
      massHgt: 3.8,
      POSH: 12,
      MEHS: 0.2,
      windIntensity: 21.5,
      outline: [
        [120.69, 29.84],
        [120.88, 29.85],
        [120.87, 30.0],
        [120.7, 29.99],
        [120.69, 29.84],
      ],
    },
    storm_ha: {
      HRAcc: 0.66,
      RGAcc: 0.2,
      HAAcc: 0.79,
      TVSAcc: 0,
      centroid: [[120.32, 29.78]],
      futureCentroid: [[120.42, 29.85], [120.52, 29.91]],
      area: 15.8,
      meanIntensity: 51.4,
      maxDbzBbox: 62.1,
      maxDbzIndex: [7.4],
      massHgt: 5.2,
      POSH: 64,
      MEHS: 1.6,
      rainfallIntensity: 34.2,
      outline: [
        [120.23, 29.7],
        [120.41, 29.71],
        [120.4, 29.86],
        [120.24, 29.85],
        [120.23, 29.7],
      ],
    },
  },
}

const DEMO_TRACE_RAW = {
  trace_1: {
    classify: 'HR',
    TraceData: {
      t0: { centroid: [120.22, 29.88] },
      t1: { centroid: [120.35, 29.97] },
      t2: { centroid: [120.48, 30.05] },
    },
  },
  trace_2: {
    classify: 'RG',
    TraceData: {
      t0: { centroid: [120.55, 29.78] },
      t1: { centroid: [120.66, 29.85] },
      t2: { centroid: [120.78, 29.92] },
    },
  },
}

const DEMO_FORECAST_RAW = {
  oneS: {
    f1: {
      HRAcc: 0.78,
      outline: [
        [120.56, 30.04],
        [120.78, 30.05],
        [120.8, 30.24],
        [120.57, 30.22],
        [120.56, 30.04],
      ],
    },
    f2: {
      RGAcc: 0.66,
      outline: [
        [120.84, 29.9],
        [121.05, 29.92],
        [121.04, 30.08],
        [120.85, 30.06],
        [120.84, 29.9],
      ],
    },
  },
  twoS: {
    f3: {
      HAAcc: 0.82,
      HRAcc: 0.68,
      outline: [
        [120.72, 30.14],
        [120.98, 30.15],
        [120.99, 30.36],
        [120.74, 30.34],
        [120.72, 30.14],
      ],
    },
  },
}

async function loadIdentify() {
  return DEMO_IDENTIFY_RAW
}

async function loadTrace() {
  return DEMO_TRACE_RAW
}

async function loadForecast(_time: Date, _horizon: Exclude<StormForecastHorizon, ''>) {
  return DEMO_FORECAST_RAW
}

function handleIdentifySelect(selection: StormIdentifySelection | null) {
  if (!selection) {
    selectedSummary.value = ''
    return
  }
  const label = selection.data.find((d) => d.key === 'classify')?.value ?? selection.item.classify
  selectedSummary.value = `选中识别风暴：${label} @ (${selection.coordinate[0].toFixed(2)}, ${selection.coordinate[1].toFixed(2)})`
}

function handleTraceSelect(payload: { index: number; path: StormTracePath }) {
  selectedSummary.value = `选中追踪轨迹 #${payload.index + 1}（共 ${payload.path.length} 个质心点）`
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
    instance.camera.setView({ destination: Cartesian3.fromDegrees(120.6, 30.0, 260_000) })
    viewer.value = instance
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
  }
})

onUnmounted(() => {
  viewer.value?.destroy()
  viewer.value = null
})
</script>

<template>
  <section class="demo-card" aria-labelledby="convection-title">
    <div class="demo-heading">
      <div>
        <h2 id="convection-title">Cesium 强对流产品</h2>
        <code>@rayshon/cesium-convection</code>
      </div>
    </div>

    <div class="convection-stage">
      <div ref="map" class="convection-map"></div>
      <div class="convection-panel-anchor">
        <CesiumConvection
          :viewer="viewer"
          :current-time="currentTime"
          :load-identify="loadIdentify"
          :load-trace="loadTrace"
          :load-forecast="loadForecast"
          :default-identify-enabled="true"
          :default-trace-enabled="true"
          default-forecast-horizon="00060"
          @state-change="(state) => panelState = state"
          @identify-select="handleIdentifySelect"
          @trace-select="handleTraceSelect"
        />
      </div>
    </div>

    <p v-if="errorMessage" class="demo-note" role="alert">{{ errorMessage }}</p>
    <p v-else class="demo-note">
      识别：<code>{{ panelState.identifyEnabled ? panelState.selectedStormTypes.join(',') : '关闭' }}</code>
      · 追踪：<code>{{ panelState.traceEnabled ? '开启' : '关闭' }}</code>
      · 预测：<code>{{ panelState.forecastHorizon === '00060' ? '未来1h' : panelState.forecastHorizon === '00120' ? '未来2h' : '关闭' }}</code>
      <span v-if="selectedSummary"> · {{ selectedSummary }}</span>
    </p>
  </section>
</template>

<style scoped>
.convection-stage {
  position: relative;
}
.convection-map {
  height: clamp(320px, 56vh, 600px);
  overflow: hidden;
}
.convection-panel-anchor {
  position: absolute;
  top: 48px;
  right: 16px;
  z-index: 10;
}
</style>
