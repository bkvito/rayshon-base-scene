<script setup lang="ts">
import { computed, effectScope, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { BaseMap, type LegendData, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { createPathParser, matcher } from '@rayshon/base-hook/loader'
import { useSingleRadarLayer } from '@rayshon/base-hook/platform'
import type {
  ColorConfig,
  SingleRadarData,
  SingleRadarOptions,
  SingleRadarViewType,
} from '@rayshon/base-hook/rayshon-api'
import { createBinaryWorkerClient, type BinaryDataItem } from '@rayshon/base-hook/worker'
import EchoBinaryWorker from '../echoBinary.worker?worker'

const DEFAULT_PATH_TEMPLATE =
  'http://192.168.1.44:8700/239data6/RadarArray/ArrayAlgBasic/radarData/OutputProducts/RadarProducts/RadarProbe/ZK413/${YYYYMMDD}/${YYYYMMDDHHmmss}/ZJSXAA_${YYYYMMDDHHmmss}_R.dat'

// ZK413 单雷达 2025-06-14 12:00:00 ~ 14:00:00 共 121 个真实 1 分钟间隔 .dat 体扫时次
const CASE_START_MS = new Date('2025-06-14T12:00:00+08:00').getTime()
const DEFAULT_TIME_MS = new Date('2025-06-14T13:56:00+08:00').getTime()
const ACTIVE_TIMES: Date[] = Array.from({ length: 121 }, (_, i) => new Date(CASE_START_MS + i * 60_000))
const LATEST_TIME = ACTIVE_TIMES[ACTIVE_TIMES.length - 1]

// 初始视角对准 ZK413 雷达站址（120.5088°E, 30.3626°N，探测半径 44.16km）
const initialView = { longitude: 120.5088, latitude: 30.3626, height: 130_000 }
const currentTime = shallowRef<Date>(new Date(DEFAULT_TIME_MS))

const inputTemplate = ref(DEFAULT_PATH_TEMPLATE)
const activeTemplate = ref(DEFAULT_PATH_TEMPLATE)
const reloadToken = ref(0)

const showPpi = ref(true)
const showRhi = ref(true)
const elevationList = ref<number[]>([0.75])
// SingleRadarPrimitive.elevation 为 elevationList 的下标索引（0 起），非角度值。
const elevation = ref(0)
const azimuth = ref(45)
const ppiOpacity = ref(0.85)
const rhiOpacity = ref(0.85)
const showCenter = ref(true)
const showScope = ref(true)

const loadingState = ref(false)
const matchedTimeLabel = ref('2025-06-14 13:56:00')
const radarSummary = ref('正在按时间轴加载 ZK413 单雷达体扫 (.dat)...')
const lastError = ref('')

const workerClient = createBinaryWorkerClient({
  createWorker: () => new EchoBinaryWorker(),
})

onBeforeUnmount(() => {
  workerClient.dispose()
})

const viewType = computed<SingleRadarViewType[]>(() => {
  const list: SingleRadarViewType[] = []
  if (showPpi.value) list.push('ppi')
  if (showRhi.value) list.push('rhi')
  return list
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

interface SingleRadarBinaryMeta {
  dimension_size?: number[]
  dimension_end?: number[]
  dimension_res?: number[]
  dimension_values?: number[][]
  value_name?: string
  value_scale?: number
  value_offset?: number
  fill_value?: number
  pixel_datatype?: string
  pixel_format?: string
  radar_name?: string
  radar_lon?: number
  radar_lat?: number
  radar_alt?: number
}

function binaryItemToSingleRadarData(item: BinaryDataItem): SingleRadarData {
  const meta = item.META_DATA as SingleRadarBinaryMeta
  const dims = meta.dimension_size ?? []
  const values = meta.dimension_values ?? []
  const elList = Array.isArray(values[0]) && values[0].length ? values[0] : [0.75]
  const azList = Array.isArray(values[1]) ? values[1] : []
  const allDis = dims[2] ?? (Array.isArray(values[2]) ? values[2].length : 1472)
  const rangeRes = meta.dimension_res?.[2] ?? 30
  // 极坐标探测半径 = 最后一库起始距离 + 库长（例如 44130 + 30 = 44160m），与 allDis * rangeRes 一致。
  const radius =
    typeof meta.dimension_end?.[2] === 'number'
      ? meta.dimension_end[2] + rangeRes
      : allDis * rangeRes
  // 保留原始 TypedArray（如 Int8Array）直传 WebGL 3D 纹理，避免放大 4 倍成 Float32Array 导致显存暴涨。
  const data = item.DATA_CONTENT as ArrayLike<number>

  return {
    data,
    type: meta.value_name ?? 'R',
    center: [meta.radar_lon ?? 120.5088, meta.radar_lat ?? 30.3626],
    height: meta.radar_alt ?? 0,
    radius,
    elevationList: elList,
    azimuthList: azList,
    allDis,
    scale: meta.value_scale ?? 1,
    offset: meta.value_offset ?? 0,
    invalid: meta.fill_value ?? 125,
    pixelDatatype: meta.pixel_datatype ?? 'BYTE',
    pixelFormat: meta.pixel_format ?? 'RED',
    radarName: meta.radar_name ?? 'ZK413',
    ppiCircles: [15_000, 30_000, Math.round(radius)],
  }
}

function applyTemplate() {
  const trimmed = inputTemplate.value.trim()
  if (!trimmed) return
  activeTemplate.value = trimmed
  reloadToken.value += 1
}

function canAdvanceTimeline() {
  return !loadingState.value
}

const singleRadarLayer: MapLayerConfig = {
  key: 'demo-single-radar',
  label: 'ZK413 单站雷达体扫 (R)',
  group: '单雷达',
  defaultEnabled: true,
  setup(enabled, { viewerRef, currentTime: sceneTime }) {
    const legend = shallowRef<LegendData>({
      name: '单站反射率 (R)',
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

    // 将 BaseMap 时间轴 currentTime 经 matcher 归一化为有效体扫时次，同一时次内不重复请求。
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
            ppiCircles: [15_000, 30_000, 44_160],
          })

          const radar = useSingleRadarLayer({
            config,
            colorConfig,
            enabled,
            viewType,
            elevation,
            azimuth,
            ppiOpacity,
            rhiOpacity,
            showCenter,
            showScope,
            query,
            load: async (q, signal) => {
              lastError.value = ''
              if (q.matchedTs === null) {
                matchedTimeLabel.value = '无匹配时次'
                radarSummary.value = '当前时间轴位置超出 ZK413 个例区间（2025-06-14 12:00 ~ 14:00）'
                return null
              }

              const matchDate = new Date(q.matchedTs)
              matchedTimeLabel.value = matchDate.toLocaleString('zh-CN', { hour12: false })
              const url = createPathParser(q.template, {}, matchDate)
              const fileName = url.split('/').pop() ?? url

              try {
                // 极坐标体扫为 (el, az, range) 3D 纹理，保持原始 Int8Array（useGpu: false）以降低 75% 显存占用，且不按经纬度 XY 切块。
                const raw = await workerClient.request({
                  url,
                  useGpu: false,
                  split: false,
                  signal,
                })
                if (!raw) {
                  radarSummary.value = `${fileName} 无有效数据`
                  return null
                }
                const item = Array.isArray(raw) ? raw[0] : raw
                const parsed = binaryItemToSingleRadarData(item)
                const nextElevations = parsed.elevationList ?? [0.75]
                elevationList.value = nextElevations
                if (elevation.value >= nextElevations.length) {
                  elevation.value = 0
                }
                const radiusKm = ((parsed.radius ?? 0) / 1000).toFixed(1)
                radarSummary.value = `${fileName}（${parsed.radarName} · ${nextElevations.length} 仰角 × ${parsed.azimuthList?.length ?? 0} 方位 × ${parsed.allDis ?? 0} 库 · ${radiusKm} km）`
                return parsed
              } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') throw err
                const msg = err instanceof Error ? err.message : String(err)
                lastError.value = `加载 ${fileName} 失败（${msg}），请确认 192.168.1.44:8700 可达`
                return null
              }
            },
            onAzimuthChange: (nextAzimuth) => {
              azimuth.value = Math.round(nextAzimuth)
            },
          })

          watch(
            radar.loading,
            (val) => {
              loadingState.value = val
            },
            { immediate: true },
          )

          watch(
            radar.data,
            () => {
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { immediate: true },
          )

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
          <option v-for="(el, idx) in elevationList" :key="el" :value="idx">{{ el }}°</option>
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
      <BaseMap
        v-model="currentTime"
        :initial-view="initialView"
        :latest-time="LATEST_TIME"
        :initial-scope-seconds="7200"
        :can-advance="canAdvanceTimeline"
        :layers="layers"
      />
    </div>

    <div class="scene-footer">
      <span v-if="lastError" class="err">{{ lastError }}</span>
      <span v-else class="muted">
        <strong class="accent">{{ loadingState ? 'Worker 解码中...' : '已就绪' }}</strong>
        · 匹配时次 <code class="accent">{{ matchedTimeLabel }}</code>
        · {{ radarSummary }}
      </span>
      <code class="accent">121 时次 (2025-06-14 12:00~14:00)</code>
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
