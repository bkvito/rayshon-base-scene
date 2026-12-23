<script setup lang="ts">
import { computed, effectScope, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Cartesian3, Cartographic, Math as CesiumMath } from 'cesium'
import { BaseMap, type LegendData, type MapLayerConfig, type MapPickOptions } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useViewportScope, type ViewportScope } from '@rayshon/base-hook'
import { parseTwoDimSliceResponse } from '@rayshon/base-hook/loader'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { GridData } from '@rayshon/base-hook/rayshon-api'
import { createBinaryWorkerClient, type BinaryDataItem } from '@rayshon/base-hook/worker'
import { sampleGrids } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import EchoBinaryWorker from './echoBinary.worker?worker'

type EchoMode = 'viewport-slice' | 'static-binary'

// 初始视角同时覆盖杭州视口切片个例（119.4~120.1, 30.08~30.39）与越城静态二进制个例（119.5~121.7, 28.9~30.8）
const initialView = { longitude: 120.25, latitude: 30.0, height: 260_000 }
const currentTime = shallowRef<Date>()
const mode = ref<EchoMode>('viewport-slice')
const curTimeParam = ref('20250917160000')
const staticDatUrl = ref(
  'http://192.168.1.44:8700/239data6/RadarArray/YueChengLAC/YueChengOutputProducts/RadarProducts/BasicProductsX/20251213/20251213120000/ZJSXYCLAE_20251213120000_CR.dat',
)
const opacity = ref(0.85)
const dataSmoothness = ref(false)
const colorSmoothness = ref(false)
const spatialFilterRadius = ref(0)

// 实时遥测状态
const viewportInfo = shallowRef<ViewportScope | null>(null)
const requestCount = ref(0)
const activeTileCount = ref(0)
const lastGridSummary = ref('')
const lastError = ref('')

const workerClient = createBinaryWorkerClient({
  createWorker: () => new EchoBinaryWorker(),
})

onBeforeUnmount(() => {
  workerClient.dispose()
})

const stops = [
  { value: 5, color: '#01a0f6' },
  { value: 15, color: '#00ecec' },
  { value: 25, color: '#00d800' },
  { value: 35, color: '#ffff00' },
  { value: 45, color: '#ff9000' },
  { value: 55, color: '#ff0000' },
  { value: 65, color: '#d600ff' },
]

function binaryItemToGridData(item: BinaryDataItem): GridData {
  const {
    dimension_start,
    dimension_end,
    dimension_size,
    value_offset,
    value_scale,
    fill_value,
  } = item.META_DATA as {
    dimension_start: number[]
    dimension_end: number[]
    dimension_size: number[]
    value_offset: number
    value_scale: number
    fill_value: number
  }
  const content =
    item.DATA_CONTENT instanceof Float32Array
      ? item.DATA_CONTENT
      : new Float32Array(item.DATA_CONTENT as ArrayLike<number>)
  return {
    positions: [dimension_start[1], dimension_start[0], dimension_end[1], dimension_end[0]],
    width: dimension_size[1],
    height: dimension_size[0],
    data: content,
    scale: value_scale,
    offset: value_offset,
    invalid: fill_value,
  }
}

const dualModeEchoLayer: MapLayerConfig = {
  key: 'dual-mode-echo',
  label: '双模式组合反射率',
  group: '雷达回波',
  defaultEnabled: true,
  setup(enabled, { viewerRef }) {
    const legend = shallowRef<LegendData>({
      name: '组合反射率 (dBZ)',
      unit: 'dBZ',
      mode: 'interval',
      list: stops,
    })
    const colorConfig = shallowRef({
      min: 5,
      max: 70,
      mode: 'interval',
      unit: 'dBZ',
      list: stops,
    })
    const colorFilter = computed<[number, number][]>(() => {
      const list = legend.value.list
      const ranges: [number, number][] = []
      for (let i = 0; i < stops.length; i += 1) {
        if (list?.[i]?.checked === false) {
          const minVal = stops[i].value
          const maxVal = i < stops.length - 1 ? stops[i + 1].value : 100
          ranges.push([minVal, maxVal])
        }
      }
      return ranges
    })

    // 仅在「视口动态切片模式」下启用相机视口监听；静态二进制模式下自动挂起，拖动地图不发请求。
    const viewportEnabled = computed(() => enabled.value && mode.value === 'viewport-slice')
    const { scope } = useViewportScope({
      viewer: viewerRef,
      enabled: viewportEnabled,
      throttleMs: 120,
      rectangleOffset: 0.2,
      fallbackRange: [119.395, 30.082, 120.126, 30.387],
    })
    watch(scope, (val) => {
      viewportInfo.value = val
        ? {
            range: [...val.range] as [number, number, number, number],
            lodLayer: val.lodLayer,
            cameraHeight: val.cameraHeight,
          }
        : null
    }, { immediate: true })

    const query = computed(() => ({
      mode: mode.value,
      curTime: curTimeParam.value,
      staticUrl: staticDatUrl.value,
      viewport: mode.value === 'viewport-slice' ? scope.value : null,
    }))

    const currentGrids = shallowRef<GridData[]>([])

    watch(viewerRef, (viewer, _, onCleanup) => {
      if (!viewer) return
      const runner = effectScope()
      onCleanup(() => runner.stop())
      runner.run(() => {
        const echo = useColorMapLayer({
          viewer,
          enabled,
          colorConfig,
          filter: colorFilter,
          opacity,
          dataSmoothness,
          colorSmoothness,
          spatialFilterRadius,
          query,
          load: async (q, signal) => {
            lastError.value = ''
            requestCount.value += 1

            if (q.mode === 'static-binary') {
              try {
                const raw = await workerClient.request({
                  url: q.staticUrl,
                  useGpu: true,
                  split: true,
                  signal,
                })
                if (!raw) {
                  activeTileCount.value = 0
                  lastGridSummary.value = '静态二进制文件无有效数据'
                  return null
                }
                const list = Array.isArray(raw) ? raw : [raw]
                const grids = list.map(binaryItemToGridData)
                activeTileCount.value = grids.length
                lastGridSummary.value = `真实静态二进制（${grids.length} 块，${grids[0].width}×${grids[0].height}），拖动/缩放不重拉`
                return grids
              } catch (err: any) {
                if (err?.name === 'AbortError') throw err
                lastError.value = `静态 .dat 加载失败（${err?.message ?? err}），请确认 192.168.1.44:8700 可达`
                activeTileCount.value = 0
                return null
              }
            }

            if (!q.viewport) return null
            const [startLon, startLat, endLon, endLat] = q.viewport.range
            const params = new URLSearchParams({
              range: `${startLon},${endLon},${startLat},${endLat}`,
              cur_time: q.curTime,
              stype: 'cr',
              band: 'X',
              layer: String(q.viewport.lodLayer),
              hgt: '',
            })
            const url = `/radar-api/api/v1/radar_products/two_dim_data?${params.toString()}`
            try {
              const res = await fetch(url, { signal })
              if (!res.ok) throw new Error(`HTTP ${res.status}`)
              const json = await res.json()
              const grid = await parseTwoDimSliceResponse(json?.data)
              if (!grid) {
                activeTileCount.value = 0
                lastGridSummary.value = `当前视口无有效数据（LOD=${q.viewport.lodLayer}）`
                return null
              }
              activeTileCount.value = 1
              lastGridSummary.value = `真实视口切片 ${grid.width}×${grid.height}（LOD=${q.viewport.lodLayer}）`
              return grid
            } catch (err: any) {
              if (err?.name === 'AbortError') throw err
              lastError.value = `视口切片请求失败（${err?.message ?? err}），请确认 192.168.1.241:6175 可达且使用 pnpm dev 启动`
              activeTileCount.value = 0
              return null
            }
          },
        })

        watch(echo.data, (val) => {
          currentGrids.value = !val ? [] : Array.isArray(val) ? val : [val]
        }, { immediate: true })
      })
    }, { immediate: true, flush: 'sync' })

    const pickOptions = computed<MapPickOptions | undefined>(() => {
      if (!viewerRef.value || currentGrids.value.length === 0) return undefined
      const base = createCesiumPickOptions(viewerRef.value)
      const grids = currentGrids.value
      return {
        ...base,
        revision: grids,
        async resolve(context) {
          const result = await base.resolve(context)
          if (!result || context.signal.aborted) return result
          const world = base.captureAnchor?.(context.position)
          if (!(world instanceof Cartesian3)) return result
          const point = Cartographic.fromCartesian(world)
          const lon = CesiumMath.toDegrees(point.longitude)
          const lat = CesiumMath.toDegrees(point.latitude)
          const samples = sampleGrids(
            grids.map((g, idx) => ({
              ...g,
              type: `echo_${idx}`,
              startPoint: [g.positions[0], g.positions[1]],
              endPoint: [g.positions[2], g.positions[3]],
            })),
            [lon, lat],
          )
          const hit = samples.find(item => item?.value !== undefined && item?.value !== null)
          return {
            ...result,
            rows: [
              ...result.rows,
              {
                label: '组合反射率',
                value: hit ? Number(hit.value).toFixed(1) : '无回波',
                unit: hit ? ' dBZ' : '',
              },
            ],
          }
        },
      }
    })

    return { legend, pickOptions }
  },
}

const layers = [dualModeEchoLayer]
</script>

<template>
  <section class="demo-card" aria-labelledby="echo-dual-title">
    <div class="demo-heading">
      <div>
        <h2 id="echo-dual-title">回波双模式地图渲染演示</h2>
        <code>@rayshon/base-hook + @rayshon/base-scene</code>
      </div>
      <div class="mode-switch">
        <button
          type="button"
          :class="{ active: mode === 'viewport-slice' }"
          @click="mode = 'viewport-slice'"
        >
          视口动态切片（MultiBand 模式）
        </button>
        <button
          type="button"
          :class="{ active: mode === 'static-binary' }"
          @click="mode = 'static-binary'"
        >
          全量静态二进制（ARRAY 模式）
        </button>
      </div>
    </div>

    <div class="echo-controls">
      <label v-if="mode === 'viewport-slice'">
        个例时次
        <input v-model="curTimeParam" type="text" style="width: 130px;" />
      </label>
      <label v-else style="flex: 1 1 320px;">
        静态 .dat 地址
        <input v-model="staticDatUrl" type="text" style="flex: 1; min-width: 240px;" />
      </label>
      <label>
        透明度 {{ opacity.toFixed(2) }}
        <input v-model.number="opacity" type="range" min="0.1" max="1" step="0.05" />
      </label>
      <label>
        <input v-model="dataSmoothness" type="checkbox" />
        数据平滑 (LINEAR)
      </label>
      <label>
        <input v-model="colorSmoothness" type="checkbox" />
        色标渐变
      </label>
      <label>
        空间滤波半径 {{ spatialFilterRadius }}
        <input v-model.number="spatialFilterRadius" type="range" min="0" max="4" step="1" />
      </label>
    </div>

    <div class="echo-telemetry">
      <span>累计加载次数：<strong>{{ requestCount }}</strong></span>
      <span>当前渲染原语数：<strong>{{ activeTileCount }}</strong></span>
      <span>状态：<strong>{{ lastGridSummary || '加载中...' }}</strong></span>
      <span v-if="mode === 'viewport-slice' && viewportInfo">
        相机高度：<strong>{{ (viewportInfo.cameraHeight / 1000).toFixed(0) }} km</strong>
        · LOD：<strong>{{ viewportInfo.lodLayer }}</strong>
      </span>
    </div>
    <p v-if="lastError" class="echo-error">{{ lastError }}</p>

    <div class="echo-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>

    <p class="demo-note">
      两种模式均已接入真实数据：「视口动态切片」请求 <code>192.168.1.241:6175/api/v1/radar_products/two_dim_data</code>（随视口与 LOD 实时重拉）；「全量静态二进制」通过 Web Worker（<code>@rayshon/base-hook/worker</code> + <code>rayshon-binary2json</code>）拉取 <code>192.168.1.44:8700</code> 的 <code>ZJSXYCLAE_20251213120000_CR.dat</code>（2200×1900 全量格点，拖动/缩放不重拉）。
    </p>
  </section>
</template>

<style scoped>
.mode-switch {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.mode-switch button.active {
  background: var(--accent, #38bdf8);
  color: #0b1220;
  border-color: transparent;
  font-weight: 600;
}
.echo-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  margin-bottom: 10px;
  font-size: 13px;
}
.echo-controls label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.echo-telemetry {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding: 8px 12px;
  margin-bottom: 10px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.55);
  font-size: 12px;
  color: #cbd5e1;
}
.echo-telemetry strong {
  color: #38bdf8;
}
.echo-error {
  margin: 0 0 10px;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(239, 68, 68, 0.16);
  color: #fca5a5;
  font-size: 12px;
}
.echo-stage {
  position: relative;
  height: clamp(460px, 62vh, 720px);
}
</style>
