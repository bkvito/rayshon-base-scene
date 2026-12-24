<script setup lang="ts">
import { computed, effectScope, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Cartesian3, Cartographic, Math as CesiumMath } from 'cesium'
import { BaseMap, type LegendData, type MapLayerConfig, type MapPickOptions } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { createPathParser, matcher } from '@rayshon/base-hook/loader'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { ColorConfig, GridData } from '@rayshon/base-hook/rayshon-api'
import { createBinaryWorkerClient, type BinaryDataItem } from '@rayshon/base-hook/worker'
import { sampleGrids } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import EchoBinaryWorker from '../echoBinary.worker?worker'

const DEFAULT_PATH_TEMPLATE =
  'http://192.168.1.44:8700/239data6/RadarArray/YueChengLAC/YueChengOutputProducts/RadarProducts/BasicProductsX/${YYYYMMDD}/${YYYYMMDDHHmmss}/ZJSXYCLAE_${YYYYMMDDHHmmss}_CR.dat'

// 越城 2025-12-13 12:00:00 ~ 13:00:00 共 61 个真实 1 分钟间隔 .dat 时次
const CASE_START_MS = new Date('2025-12-13T12:00:00+08:00').getTime()
const ACTIVE_TIMES: Date[] = Array.from({ length: 61 }, (_, i) => new Date(CASE_START_MS + i * 60_000))
const LATEST_TIME = ACTIVE_TIMES[ACTIVE_TIMES.length - 1]

// 初始视角对准越城静态二进制回波覆盖区域（119.5~121.699°E, 28.9~30.799°N）
const initialView = { longitude: 120.6, latitude: 29.85, height: 280_000 }
const currentTime = shallowRef<Date>(new Date(CASE_START_MS))

const inputTemplate = ref(DEFAULT_PATH_TEMPLATE)
const activeTemplate = ref(DEFAULT_PATH_TEMPLATE)
const reloadToken = ref(0)

const opacity = ref(0.85)
const dataSmoothness = ref(false)
const colorSmoothness = ref(false)
const spatialFilterRadius = ref(0)
const gaussian = ref(false)
const dataTransition = ref(true)

const loadingState = ref(false)
const transitioningState = ref(false)
const tileCount = ref(0)
const matchedTimeLabel = ref('2025-12-13 12:00:00')
const gridSummary = ref('正在按时间轴加载越城静态二进制回波 (.dat)...')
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

function applyTemplate() {
  const trimmed = inputTemplate.value.trim()
  if (!trimmed) return
  activeTemplate.value = trimmed
  reloadToken.value += 1
}

function canAdvanceTimeline() {
  return !loadingState.value && !transitioningState.value
}

const colorMapLayer: MapLayerConfig = {
  key: 'demo-color-map-static-binary',
  label: '越城全量静态回波 (CR)',
  group: '雷达回波',
  defaultEnabled: true,
  setup(enabled, { viewerRef, currentTime: sceneTime }) {
    const legend = shallowRef<LegendData>({
      name: '组合反射率 (CR)',
      unit: 'dBZ',
      mode: 'interval',
      list: stops,
    })

    const colorConfig = shallowRef<ColorConfig>({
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
          ranges.push([stops[i].value, i < stops.length - 1 ? stops[i + 1].value : 100])
        }
      }
      return ranges
    })

    // 将 BaseMap 时间轴的 currentTime 经 matcher 归一化为有效产品时次，同一时次内不重复请求
    const matchedTime = computed<Date | null>(() => {
      const target = sceneTime.value ?? currentTime.value
      if (!target) return null
      return matcher(target, ACTIVE_TIMES, 'floor', 180) ?? null
    })

    const query = computed(() => ({
      matchedTs: matchedTime.value?.getTime() ?? null,
      template: activeTemplate.value,
      seq: reloadToken.value,
    }))

    const currentGrids = shallowRef<GridData[]>([])

    watch(
      viewerRef,
      (viewer, _, onCleanup) => {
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
            gaussian,
            dataTransition,
            query,
            load: async (q, signal) => {
              lastError.value = ''
              if (q.matchedTs === null) {
                matchedTimeLabel.value = '无匹配时次'
                tileCount.value = 0
                gridSummary.value = '当前时间轴位置超出越城个例区间（2025-12-13 12:00 ~ 13:00）'
                return null
              }

              const matchDate = new Date(q.matchedTs)
              matchedTimeLabel.value = matchDate.toLocaleString('zh-CN', { hour12: false })
              const url = createPathParser(q.template, {}, matchDate)
              const fileName = url.split('/').pop() ?? url

              try {
                const raw = await workerClient.request({
                  url,
                  useGpu: true,
                  split: true,
                  signal,
                })
                if (!raw) {
                  tileCount.value = 0
                  gridSummary.value = `${fileName} 无有效数据`
                  return null
                }
                const list = Array.isArray(raw) ? raw : [raw]
                const grids = list.map(binaryItemToGridData)
                tileCount.value = grids.length
                gridSummary.value = `${fileName}（${grids.length} 块，${grids[0].width}×${grids[0].height}）`
                return grids
              } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') throw err
                const msg = err instanceof Error ? err.message : String(err)
                lastError.value = `加载 ${fileName} 失败（${msg}），请确认 192.168.1.44:8700 可达`
                tileCount.value = 0
                return null
              }
            },
          })

          watch(
            echo.loading,
            (val) => {
              loadingState.value = val
            },
            { immediate: true },
          )

          watch(
            echo.transitioning,
            (val) => {
              transitioningState.value = val
            },
            { immediate: true },
          )

          watch(
            echo.data,
            (val) => {
              currentGrids.value = !val ? [] : Array.isArray(val) ? val : [val]
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { immediate: true },
          )

          watch(
            [enabled, opacity, dataSmoothness, colorSmoothness, spatialFilterRadius, gaussian, dataTransition, colorFilter],
            () => {
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { flush: 'post' },
          )
        })
      },
      { immediate: true, flush: 'sync' },
    )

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
              startPoint: [g.positions[0], g.positions[1]] as [number, number],
              endPoint: [g.positions[2], g.positions[3]] as [number, number],
            })),
            [lon, lat],
          )
          const hit = samples.find((item) => item?.value !== undefined && item?.value !== null)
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

const layers = [colorMapLayer]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="url-ctrl">
        <span class="muted">路径模板</span>
        <input
          v-model="inputTemplate"
          type="text"
          class="url-input"
          @keydown.enter="applyTemplate"
        />
      </label>
      <button type="button" class="ctrl-btn" @click="applyTemplate">应用</button>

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
      <label class="ctrl-check">
        <input v-model="dataTransition" type="checkbox" />
        <span>dataTransition</span>
      </label>
      <label class="ctrl-range">
        <span>spatialFilterRadius {{ spatialFilterRadius }}</span>
        <input v-model.number="spatialFilterRadius" type="range" min="0" max="4" step="1" />
      </label>
    </div>

    <div class="scene-stage">
      <BaseMap
        v-model="currentTime"
        :initial-view="initialView"
        :latest-time="LATEST_TIME"
        :initial-scope-seconds="3600"
        :can-advance="canAdvanceTimeline"
        :layers="layers"
      />
    </div>

    <div class="scene-footer">
      <span v-if="lastError" class="err">{{ lastError }}</span>
      <span v-else class="muted">
        <strong class="accent">{{ loadingState ? 'Worker 解码中...' : transitioningState ? '双纹理过渡中...' : '已就绪' }}</strong>
        · 匹配时次 <code class="accent">{{ matchedTimeLabel }}</code>
        · {{ gridSummary }}
      </span>
      <code class="accent">61 时次 (12:00~13:00) · 分块 {{ tileCount }}</code>
    </div>
  </section>
</template>

<style scoped>
.scene-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
}

.url-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 320px;
  min-width: 240px;
}

.url-input {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  font-family: ui-monospace, monospace;
}

.ctrl-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--accent);
  background: rgba(144, 225, 203, 0.14);
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.ctrl-check,
.ctrl-range {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cfe6ee;
}

.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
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
