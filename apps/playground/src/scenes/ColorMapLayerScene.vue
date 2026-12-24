<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { Cartesian3, Cartographic, Math as CesiumMath } from 'cesium'
import { BaseMap, type LegendData, type MapLayerConfig, type MapPickOptions } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { ColorConfig, GridData } from '@rayshon/base-hook/rayshon-api'
import { sampleGrids } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'

const initialView = { longitude: 120.5, latitude: 30.4, height: 950_000 }
const currentTime = shallowRef<Date>()
const multiChunk = ref(false)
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

const colorMapLayer: MapLayerConfig = {
  key: 'demo-color-map-layer',
  label: '色斑栅格 (useColorMapLayer)',
  group: '雷达回波',
  defaultEnabled: true,
  setup(enabled, { viewerRef, currentTime: sceneTime }) {
    const legend = shallowRef<LegendData>({
      name: '组合反射率',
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

    const colorFilter = computed<[number, number][]>(() => {
      const list = legend.value.list
      const ranges: [number, number][] = []
      for (let i = 0; i < stops.length; i += 1) {
        if (list?.[i]?.checked === false) {
          ranges.push([stops[i].value, i < stops.length - 1 ? stops[i + 1].value : 100])
        }
      }
      return ranges
    })

    const gridData = computed<GridData | GridData[]>(() => {
      const phase = (sceneTime.value?.getMinutes() ?? 0) % 10
      if (!multiChunk.value) {
        return buildStormGrid(117.5, 28.0, 123.5, 32.8, 36, 36, phase)
      }
      return [
        buildStormGrid(117.5, 28.0, 120.5, 30.4, 24, 24, phase),
        buildStormGrid(120.5, 28.0, 123.5, 30.4, 24, 24, phase + 1),
        buildStormGrid(117.5, 30.4, 120.5, 32.8, 24, 24, phase + 2),
        buildStormGrid(120.5, 30.4, 123.5, 32.8, 24, 24, phase + 3),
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
      { immediate: true, flush: 'sync' },
    )

    const pickOptions = computed<MapPickOptions | undefined>(() => {
      if (!viewerRef.value) return undefined
      const base = createCesiumPickOptions(viewerRef.value)
      const list = Array.isArray(gridData.value) ? gridData.value : [gridData.value]
      return {
        ...base,
        revision: gridData.value,
        async resolve(context) {
          const result = await base.resolve(context)
          if (!result || context.signal.aborted) return result
          const world = base.captureAnchor?.(context.position)
          if (!(world instanceof Cartesian3)) return result
          const point = Cartographic.fromCartesian(world)
          const [sample] = sampleGrids(
            list.map((g) => ({
              ...g,
              type: 'reflectivity',
              startPoint: [g.positions[0], g.positions[1]] as [number, number],
              endPoint: [g.positions[2], g.positions[3]] as [number, number],
            })),
            [CesiumMath.toDegrees(point.longitude), CesiumMath.toDegrees(point.latitude)],
          )
          return {
            ...result,
            rows: [
              ...result.rows,
              {
                label: '色斑反射率',
                value: sample?.value ?? '暂无数据',
                unit: sample ? ' dBZ' : '',
              },
            ],
          }
        },
      }
    })

    return { legend, pickOptions }
  },
}

const layers = [colorMapLayer]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="multiChunk" type="checkbox" />
        <span>多块模式 (2×2 GridData[])</span>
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
      <code class="accent status-chip">layer.length = {{ primitiveCount }}</code>
    </div>

    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>

    <p class="demo-note">
      通过 <code>@rayshon/base-scene</code> <code>&lt;BaseMap :layers&gt;</code> 接入 <code>useColorMapLayer</code>：可在场景内直接使用时间轴切帧、图例色阶过滤与地图拾取采样。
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
.ctrl-range {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cfe6ee;
}

.status-chip {
  margin-left: auto;
  color: var(--accent);
  font-family: ui-monospace, monospace;
}

.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}
</style>
