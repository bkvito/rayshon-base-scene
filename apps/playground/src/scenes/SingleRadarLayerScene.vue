<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { BaseMap, type LegendData, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useSingleRadarLayer } from '@rayshon/base-hook/platform'
import type {
  ColorConfig,
  SingleRadarData,
  SingleRadarOptions,
  SingleRadarViewType,
} from '@rayshon/base-hook/rayshon-api'

const initialView = { longitude: 120.2, latitude: 29.9, height: 160_000 }
const currentTime = shallowRef<Date>()
const showPpi = ref(true)
const showRhi = ref(true)
const elevation = ref(0.5)
const azimuth = ref(45)
const ppiOpacity = ref(0.85)
const rhiOpacity = ref(0.85)
const showCenter = ref(true)
const showScope = ref(true)

const viewType = computed<SingleRadarViewType[]>(() => {
  const list: SingleRadarViewType[] = []
  if (showPpi.value) list.push('ppi')
  if (showRhi.value) list.push('rhi')
  return list
})

const elevationList = [0.5, 1.5, 2.4, 3.4]
const stops = [
  { value: 5, color: '#01a0f6' },
  { value: 15, color: '#00ecec' },
  { value: 25, color: '#00d800' },
  { value: 35, color: '#ffff00' },
  { value: 45, color: '#ff9000' },
  { value: 55, color: '#ff0000' },
]

function createSyntheticRadarData(): SingleRadarData {
  const azimuthList = Array.from({ length: 180 }, (_, i) => i * 2)
  const allDis = 64
  const total = elevationList.length * azimuthList.length * allDis
  const data = new Float32Array(total)

  for (let e = 0; e < elevationList.length; e++) {
    for (let a = 0; a < azimuthList.length; a++) {
      const rad = (azimuthList[a] * Math.PI) / 180
      for (let d = 0; d < allDis; d++) {
        const idx = (e * azimuthList.length + a) * allDis + d
        const rNorm = d / allDis
        const core = Math.exp(-Math.pow((rNorm - 0.45) * 4.5, 2)) * (0.6 + 0.4 * Math.sin(rad * 2 - e * 0.6))
        const val = core * 62 - e * 4
        data[idx] = val < 5 ? -999 : val
      }
    }
  }

  return {
    data,
    type: 'Z',
    center: [120.2, 30.25],
    height: 120,
    radius: 60_000,
    elevationList,
    azimuthList,
    allDis,
    scale: 1,
    offset: 0,
    invalid: -999,
    radarName: '杭州 X 波段示例雷达',
    ppiCircles: [15_000, 30_000, 45_000, 60_000],
  }
}

const radarData = shallowRef<SingleRadarData>(createSyntheticRadarData())

const singleRadarLayer: MapLayerConfig = {
  key: 'demo-single-radar',
  label: '单站雷达体扫 (useSingleRadarLayer)',
  group: '单雷达',
  defaultEnabled: true,
  setup(enabled, { viewerRef }) {
    const legend = shallowRef<LegendData>({
      name: '单站反射率',
      unit: 'dBZ',
      mode: 'interval',
      list: stops,
    })

    const colorConfig = shallowRef<ColorConfig>({
      min: 5,
      max: 65,
      mode: 'interval',
      unit: 'dBZ',
      list: stops,
    })

    watch(
      viewerRef,
      (viewer, _, onCleanup) => {
        if (!viewer) return
        const runner = effectScope()
        onCleanup(() => runner.stop())
        runner.run(() => {
          const config = shallowRef<SingleRadarOptions>({
            viewer,
            wallHeight: 15_000,
            wallHeightScale: 2,
            viewWall: true,
            ppiCircles: [15_000, 30_000, 45_000, 60_000],
          })
          useSingleRadarLayer({
            config,
            colorConfig,
            data: radarData,
            enabled,
            viewType,
            elevation,
            azimuth,
            ppiOpacity,
            rhiOpacity,
            showCenter,
            showScope,
            onAzimuthChange: (nextAzimuth) => {
              azimuth.value = Math.round(nextAzimuth)
            },
          })
          watch(
            [enabled, viewType, elevation, azimuth, ppiOpacity, rhiOpacity, showCenter, showScope],
            () => {
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { flush: 'post' },
          )
        })
      },
      { immediate: true, flush: 'sync' },
    )

    return { legend }
  },
}

const layers = [singleRadarLayer]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="showPpi" type="checkbox" />
        <span>PPI</span>
      </label>
      <label class="ctrl-check">
        <input v-model="showRhi" type="checkbox" />
        <span>RHI</span>
      </label>
      <label class="ctrl-check">
        <input v-model="showCenter" type="checkbox" />
        <span>站点中心</span>
      </label>
      <label class="ctrl-check">
        <input v-model="showScope" type="checkbox" />
        <span>距离圈</span>
      </label>
      <label class="ctrl-select">
        <span>仰角</span>
        <select v-model.number="elevation" class="mini-select">
          <option v-for="el in elevationList" :key="el" :value="el">{{ el }}°</option>
        </select>
      </label>
      <label class="ctrl-range">
        <span>方位角 {{ azimuth }}°</span>
        <input v-model.number="azimuth" type="range" min="0" max="358" step="2" />
      </label>
      <label class="ctrl-range">
        <span>PPI 透明 {{ ppiOpacity.toFixed(2) }}</span>
        <input v-model.number="ppiOpacity" type="range" min="0.1" max="1" step="0.05" />
      </label>
      <label class="ctrl-range">
        <span>RHI 透明 {{ rhiOpacity.toFixed(2) }}</span>
        <input v-model.number="rhiOpacity" type="range" min="0.1" max="1" step="0.05" />
      </label>
    </div>

    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>

    <p class="demo-note">
      通过 <code>@rayshon/base-scene</code> <code>&lt;BaseMap :layers&gt;</code> 接入 <code>useSingleRadarLayer</code>：调整仰角、方位角与 PPI/RHI 透明度均就地更新，不重建原语。
    </p>
  </section>
</template>

<style scoped>
.scene-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
}

.ctrl-check,
.ctrl-range,
.ctrl-select {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cfe6ee;
}

.mini-select {
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
}

.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}
</style>
