<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { BaseMap, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useWindLayer } from '@rayshon/base-hook/platform'
import type { WindData, WindOptions } from '@rayshon/base-hook/rayshon-api'

const initialView = { longitude: 120.5, latitude: 30.5, height: 950_000 }
const currentTime = shallowRef<Date>()
const viewType = ref<number>(0)
const heightIndex = ref(0)
const elevation = ref(1500)
const gridDensity = ref(2)
const heightList = ref<number[]>([])

function createSyntheticWindData(phase: number): WindData {
  const gridX = 16
  const gridY = 16
  const plies = 3
  const layerSize = gridX * gridY
  const u = new Float32Array(plies * layerSize)
  const v = new Float32Array(plies * layerSize)
  const heights = [500, 1500, 3000]

  for (let p = 0; p < plies; p++) {
    const angleShift = p * 0.55 + phase * 0.25
    const speedBoost = 6 + p * 5
    for (let y = 0; y < gridY; y++) {
      for (let x = 0; x < gridX; x++) {
        const dx = (x - gridX / 2) / (gridX / 2)
        const dy = (y - gridY / 2) / (gridY / 2)
        const angle = Math.atan2(dy, dx) + Math.PI / 2 + angleShift
        const mag = speedBoost + Math.hypot(dx, dy) * 8
        const idx = p * layerSize + y * gridX + x
        u[idx] = Math.cos(angle) * mag
        v[idx] = Math.sin(angle) * mag
      }
    }
  }

  return {
    dataList: [u, v],
    invalidList: [-999, -999],
    startLon: 117.5,
    startLat: 28.0,
    endLon: 123.5,
    endLat: 33.0,
    gridX,
    gridY,
    plies,
    pliesStep: 1000,
    heightList: heights,
    offset: [0, 0],
    scale: [1, 1],
  }
}

const windLayer: MapLayerConfig = {
  key: 'demo-wind-layer',
  label: '风场图层 (useWindLayer)',
  group: '风场',
  defaultEnabled: true,
  setup(enabled, { viewerRef, currentTime: sceneTime }) {
    const windData = computed<WindData>(() =>
      createSyntheticWindData((sceneTime.value?.getMinutes() ?? 0) % 12),
    )

    watch(
      viewerRef,
      (viewer, _, onCleanup) => {
        if (!viewer) return
        const runner = effectScope()
        onCleanup(() => runner.stop())
        runner.run(() => {
          const config = computed<WindOptions>(() => ({
            viewer,
            viewType: viewType.value,
            gridDensity: gridDensity.value,
            shaftColor: '#90e1cb',
            shaftOutColor: '#0c1824',
            shaftWidth: 0.45,
            arrowColors: ['#408aeb', '#35d0a2', '#f4d65c', '#ed6b68'],
            flowColors: ['#408aeb', '#35d0a2', '#f4d65c', '#ed6b68'],
            speedScope: [0, 40],
            flowDensity: 120,
            flowSpeed: 1.2,
          }))
          const { heightData } = useWindLayer({
            config,
            data: windData,
            enabled,
            heightIndex,
            elevation,
          })
          watch(
            heightData,
            (list) => {
              heightList.value = list
            },
            { immediate: true },
          )
          watch(
            [windData, enabled, viewType, heightIndex, elevation, gridDensity],
            () => {
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { flush: 'post' },
          )
        })
      },
      { immediate: true, flush: 'sync' },
    )

    return {}
  },
}

const layers = [windLayer]

const viewTypes = [
  { value: 0, label: '风羽 (shaft)' },
  { value: 1, label: '箭头 (arrow)' },
  { value: 2, label: '流线 (flow)' },
]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <div class="btn-group">
        <button
          v-for="vt in viewTypes"
          :key="vt.value"
          type="button"
          class="mini-btn"
          :class="{ active: viewType === vt.value }"
          @click="viewType = vt.value"
        >
          {{ vt.label }}
        </button>
      </div>

      <div class="btn-group">
        <span class="muted">高度层：</span>
        <button
          v-for="(h, idx) in heightList"
          :key="h"
          type="button"
          class="mini-btn"
          :class="{ active: heightIndex === idx }"
          @click="heightIndex = idx"
        >
          {{ h }}m
        </button>
      </div>

      <label class="ctrl-range">
        <span>elevation {{ elevation }}m</span>
        <input v-model.number="elevation" type="range" min="0" max="12000" step="500" />
      </label>

      <label class="ctrl-range">
        <span>gridDensity {{ gridDensity }}</span>
        <input v-model.number="gridDensity" type="range" min="1" max="4" step="1" />
      </label>
    </div>

    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>

    <p class="demo-note">
      通过 <code>@rayshon/base-scene</code> <code>&lt;BaseMap :layers&gt;</code> 接入 <code>useWindLayer</code>：拖动时间轴可观察风向随时间旋转，切换高度层走 <code>changeHeight</code> 就地更新。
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

.ctrl-range {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cfe6ee;
}

.btn-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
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

.mini-btn.active {
  background: var(--accent);
  color: #101720;
  border-color: var(--accent);
  font-weight: 600;
}

.muted {
  color: var(--muted);
}

.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}
</style>
