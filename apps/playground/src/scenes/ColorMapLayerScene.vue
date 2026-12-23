<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import type { Viewer } from 'cesium'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { ColorConfig, GridData } from '@rayshon/base-hook/rayshon-api'
import CesiumSceneStage from './CesiumSceneStage.vue'

const viewerRef = shallowRef<Viewer>()
const enabled = ref(true)
const multiChunk = ref(false)
const frameIdx = ref(0)
const opacity = ref(0.85)
const dataSmoothness = ref(false)
const colorSmoothness = ref(false)
const spatialFilterRadius = ref(0)
const gaussian = ref(false)
const primitiveCount = ref(0)

const stops = [
  { value: 5, color: '#01a0f6' },
  { value: 15, color: '#00ecec' },
  { value: 25, color: '#00d800' },
  { value: 35, color: '#ffff00' },
  { value: 45, color: '#ff9000' },
  { value: 55, color: '#ff0000' },
]

const hiddenBands = ref<number[]>([])

function toggleBand(idx: number) {
  if (hiddenBands.value.includes(idx)) {
    hiddenBands.value = hiddenBands.value.filter((i) => i !== idx)
  } else {
    hiddenBands.value = [...hiddenBands.value, idx]
  }
}

const colorFilter = computed<[number, number][]>(() =>
  hiddenBands.value.map((idx) => [
    stops[idx].value,
    idx < stops.length - 1 ? stops[idx + 1].value : 100,
  ]),
)

const colorConfig = shallowRef<ColorConfig>({
  min: 5,
  max: 65,
  mode: 'interval',
  unit: 'dBZ',
  list: stops,
})

function buildStormGrid(
  west: number,
  south: number,
  east: number,
  north: number,
  width: number,
  height: number,
  phase: number,
): GridData {
  const arr = new Float32Array(width * height)
  const cx = 0.5 + Math.cos(phase * 0.7) * 0.14
  const cy = 0.5 + Math.sin(phase * 0.7) * 0.12
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const nx = c / (width - 1)
      const ny = r / (height - 1)
      const d1 = Math.hypot((nx - cx) * 1.4, (ny - cy) * 1.2)
      const d2 = Math.hypot((nx - 0.28) * 1.8, (ny - 0.68) * 1.6)
      const val = Math.max(0, 62 * Math.exp(-d1 * d1 * 6.5) + 38 * Math.exp(-d2 * d2 * 10))
      arr[r * width + c] = val < 5 ? -999 : val
    }
  }
  return {
    positions: [west, south, east, north],
    width,
    height,
    data: arr,
    scale: 1,
    offset: 0,
    invalid: -999,
  }
}

const gridData = computed<GridData | GridData[]>(() => {
  if (!multiChunk.value) {
    return buildStormGrid(117.5, 28.0, 123.5, 32.8, 36, 36, frameIdx.value)
  }
  return [
    buildStormGrid(117.5, 28.0, 120.5, 30.4, 24, 24, frameIdx.value),
    buildStormGrid(120.5, 28.0, 123.5, 30.4, 24, 24, frameIdx.value + 1),
    buildStormGrid(117.5, 30.4, 120.5, 32.8, 24, 24, frameIdx.value + 2),
    buildStormGrid(120.5, 30.4, 123.5, 32.8, 24, 24, frameIdx.value + 3),
  ]
})

watch(
  viewerRef,
  (viewer, _, onCleanup) => {
    if (!viewer) return
    const runner = effectScope()
    onCleanup(() => runner.stop())
    runner.run(() => {
      const { layer } = useColorMapLayer({
        viewer,
        data: gridData,
        enabled,
        colorConfig,
        opacity,
        dataSmoothness,
        colorSmoothness,
        spatialFilterRadius,
        gaussian,
        filter: colorFilter,
      })
      watch(
        [gridData, enabled, opacity, dataSmoothness, colorSmoothness, spatialFilterRadius, gaussian, colorFilter],
        () => {
          primitiveCount.value = layer.length
          if (!viewer.isDestroyed()) viewer.scene.requestRender()
        },
        { immediate: true, flush: 'post' },
      )
    })
  },
  { immediate: true },
)
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="enabled" type="checkbox" />
        <span>enabled</span>
      </label>
      <label class="ctrl-check">
        <input v-model="multiChunk" type="checkbox" />
        <span>多块模式 (2×2 GridData[])</span>
      </label>
      <label class="ctrl-range">
        <span>时次帧 T+{{ frameIdx }}</span>
        <input v-model.number="frameIdx" type="range" min="0" max="6" step="1" />
      </label>
      <label class="ctrl-range">
        <span>opacity {{ opacity.toFixed(2) }}</span>
        <input v-model.number="opacity" type="range" min="0.1" max="1" step="0.05" />
      </label>
      <label class="ctrl-check">
        <input v-model="dataSmoothness" type="checkbox" />
        <span>dataSmoothness</span>
      </label>
      <label class="ctrl-check">
        <input v-model="colorSmoothness" type="checkbox" />
        <span>colorSmoothness</span>
      </label>
      <label class="ctrl-check">
        <input v-model="gaussian" type="checkbox" />
        <span>gaussian</span>
      </label>
      <label class="ctrl-range">
        <span>spatialFilterRadius {{ spatialFilterRadius }}</span>
        <input v-model.number="spatialFilterRadius" type="range" min="0" max="4" step="1" />
      </label>
    </div>

    <CesiumSceneStage :longitude="120.5" :latitude="30.4" :height="950_000" @ready="viewerRef = $event" />

    <div class="scene-footer">
      <div class="filter-chips">
        <span class="muted">色阶过滤 (filter)：</span>
        <button
          v-for="(stop, idx) in stops"
          :key="stop.value"
          type="button"
          class="stop-chip"
          :class="{ mutedOut: hiddenBands.includes(idx) }"
          @click="toggleBand(idx)"
        >
          <span class="swatch" :style="{ background: stop.color }"></span>
          {{ stop.value }} dBZ
        </button>
      </div>
      <code class="accent">渲染原语数 layer.length = {{ primitiveCount }}</code>
    </div>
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
.ctrl-range {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cfe6ee;
}

.scene-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  font-size: 12px;
}

.filter-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.stop-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 11px;
  cursor: pointer;
}

.stop-chip.mutedOut {
  opacity: 0.35;
  text-decoration: line-through;
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
}

.muted {
  color: var(--muted);
}

.accent {
  color: var(--accent);
  font-family: ui-monospace, monospace;
}
</style>
