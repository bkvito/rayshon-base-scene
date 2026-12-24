<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { Cartesian3, Cartographic, Color, Math as CesiumMath, Rectangle, type Entity, type Viewer } from 'cesium'
import { BaseMap, type LegendData, type MapLayerConfig, type MapPickOptions } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useViewportScope, type ViewportScope } from '@rayshon/base-hook'
import { matcher, parseTwoDimSliceResponse } from '@rayshon/base-hook/loader'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { ColorConfig, GridData } from '@rayshon/base-hook/rayshon-api'
import { sampleGrids } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'

// 2025-09-17 15:00:00 ~ 17:00:00 共 121 个 1 分钟间隔真实视口切片时次
const CASE_START_MS = new Date('2025-09-17T15:00:00+08:00').getTime()
const ACTIVE_TIMES: Date[] = Array.from({ length: 121 }, (_, i) => new Date(CASE_START_MS + i * 60_000))
const INITIAL_TIME = new Date('2025-09-17T16:00:00+08:00')
const LATEST_TIME = ACTIVE_TIMES[ACTIVE_TIMES.length - 1]

const initialView = { longitude: 119.8, latitude: 30.25, height: 180_000 }
const currentTime = shallowRef<Date>(INITIAL_TIME)
const viewerInst = shallowRef<Viewer>()

const rectangleOffset = ref(0.2)
const showBoundsOverlay = ref(true)
const opacity = ref(0.85)

const scopeData = shallowRef<ViewportScope | null>(null)
const loadingState = ref(false)
const transitioningState = ref(false)
const requestCount = ref(0)
const matchedTimeLabel = ref('2025-09-17 16:00:00')
const sliceSummary = ref('正在按时间轴与视口拉取真实切片回波...')
const lastError = ref('')
const logs = ref<string[]>(['拖动/缩放地图或切换时间轴，观察 useViewportScope + 时间轴共享取消管道实时更新回波'])

let manualRefresh: (() => void) | undefined

const stops = [
  { value: 5, color: '#01a0f6' },
  { value: 15, color: '#00ecec' },
  { value: 25, color: '#00d800' },
  { value: 35, color: '#ffff00' },
  { value: 45, color: '#ff9000' },
  { value: 55, color: '#ff0000' },
  { value: 65, color: '#d600ff' },
]

function formatCurTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function flyTo(lon: number, lat: number, height: number) {
  const viewer = viewerInst.value
  if (!viewer || viewer.isDestroyed()) return
  viewer.camera.setView({ destination: Cartesian3.fromDegrees(lon, lat, height) })
  viewer.scene.requestRender()
}

function canAdvanceTimeline() {
  return !loadingState.value && !transitioningState.value
}

const viewportSliceLayer: MapLayerConfig = {
  key: 'demo-viewport-scope-slice',
  label: '视口动态切片回波 (useViewportScope)',
  group: '视口联调',
  defaultEnabled: true,
  setup(enabled, { viewerRef, currentTime: sceneTime }) {
    const legend = shallowRef<LegendData>({
      name: '视口切片反射率 (CR)',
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

    const matchedTime = computed<Date | null>(() => {
      const target = sceneTime.value ?? currentTime.value
      if (!target) return null
      return matcher(target, ACTIVE_TIMES, 'floor', 180) ?? null
    })

    const currentGrids = shallowRef<GridData[]>([])
    let boundsEntity: Entity | undefined

    function updateBoundsEntity(
      viewer: Viewer,
      scope: { readonly range: readonly [number, number, number, number] } | null,
    ) {
      if (boundsEntity) {
        viewer.entities.remove(boundsEntity)
        boundsEntity = undefined
      }
      if (!showBoundsOverlay.value || !enabled.value || !scope) {
        viewer.scene.requestRender()
        return
      }
      const west = Math.max(-180, Math.min(180, scope.range[0]))
      const south = Math.max(-90, Math.min(90, scope.range[1]))
      const east = Math.max(-180, Math.min(180, scope.range[2]))
      const north = Math.max(-90, Math.min(90, scope.range[3]))
      if (east <= west || north <= south) {
        viewer.scene.requestRender()
        return
      }
      boundsEntity = viewer.entities.add({
        rectangle: {
          coordinates: Rectangle.fromDegrees(west, south, east, north),
          material: Color.fromCssColorString('#90e1cb').withAlpha(0.06),
          outline: true,
          outlineColor: Color.fromCssColorString('#90e1cb'),
          outlineWidth: 2,
          height: 0,
        },
      })
      viewer.scene.requestRender()
    }

    watch(
      [viewerRef, rectangleOffset],
      ([viewer, offset], _, onCleanup) => {
        if (!viewer) return
        const runner = effectScope()
        onCleanup(() => {
          if (boundsEntity && !viewer.isDestroyed()) {
            viewer.entities.remove(boundsEntity)
            boundsEntity = undefined
          }
          runner.stop()
          manualRefresh = undefined
        })
        runner.run(() => {
          const { scope, refresh } = useViewportScope({
            viewer: viewerRef,
            enabled,
            throttleMs: 120,
            rectangleOffset: offset,
            fallbackRange: [119.395, 30.082, 120.126, 30.387],
          })
          manualRefresh = refresh

          watch(
            [scope, showBoundsOverlay, enabled],
            ([val]) => {
              scopeData.value = val
                ? {
                    range: [...val.range] as [number, number, number, number],
                    lodLayer: val.lodLayer,
                    cameraHeight: val.cameraHeight,
                  }
                : null
              if (!viewer.isDestroyed()) updateBoundsEntity(viewer, val)
            },
            { immediate: true },
          )

          const query = computed(() => ({
            matchedTs: matchedTime.value?.getTime() ?? null,
            viewport: scope.value,
          }))

          const echo = useColorMapLayer({
            viewer,
            enabled,
            colorConfig,
            filter: colorFilter,
            opacity,
            query,
            load: async (q, signal) => {
              lastError.value = ''
              if (q.matchedTs === null) {
                matchedTimeLabel.value = '无匹配时次'
                sliceSummary.value = '当前时间轴位置超出视口切片个例区间（2025-09-17 15:00 ~ 17:00）'
                return null
              }
              if (!q.viewport) return null

              const matchDate = new Date(q.matchedTs)
              const curTime = formatCurTime(matchDate)
              matchedTimeLabel.value = matchDate.toLocaleString('zh-CN', { hour12: false })
              const [west, south, east, north] = q.viewport.range
              requestCount.value += 1

              const params = new URLSearchParams({
                range: `${west},${east},${south},${north}`,
                cur_time: curTime,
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
                const logLine = `[${new Date().toLocaleTimeString('zh-CN')}] cur_time=${curTime} · LOD=${q.viewport.lodLayer} · ${grid ? `${grid.width}×${grid.height}` : '空切片'}`
                logs.value = [logLine, ...logs.value].slice(0, 5)
                if (!grid) {
                  sliceSummary.value = `当前视口无有效回波（LOD=${q.viewport.lodLayer}）`
                  return null
                }
                sliceSummary.value = `真实视口切片 ${grid.width}×${grid.height}（LOD=${q.viewport.lodLayer}）`
                return grid
              } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') throw err
                const msg = err instanceof Error ? err.message : String(err)
                lastError.value = `视口切片请求失败（${msg}），请确认 192.168.1.241:6175 可达且通过 pnpm dev 访问`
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
            [enabled, opacity, colorFilter],
            () => {
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { flush: 'post' },
          )
        })
      },
      { immediate: true },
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
          const samples = sampleGrids(
            grids.map((g, idx) => ({
              ...g,
              type: `slice_${idx}`,
              startPoint: [g.positions[0], g.positions[1]] as [number, number],
              endPoint: [g.positions[2], g.positions[3]] as [number, number],
            })),
            [CesiumMath.toDegrees(point.longitude), CesiumMath.toDegrees(point.latitude)],
          )
          const hit = samples.find((item) => item?.value !== undefined && item?.value !== null)
          return {
            ...result,
            rows: [
              ...result.rows,
              {
                label: '视口切片反射率',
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

const layers = [viewportSliceLayer]

const presets = [
  { label: '全国全景', lon: 108.0, lat: 34.0, height: 4_500_000 },
  { label: '华东区域', lon: 120.2, lat: 30.2, height: 650_000 },
  { label: '杭州近景', lon: 119.8, lat: 30.25, height: 180_000 },
  { label: '城区高倍', lon: 119.8, lat: 30.25, height: 38_000 },
]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="showBoundsOverlay" type="checkbox" />
        <span>绘制外扩范围框</span>
      </label>
      <label class="ctrl-range">
        <span>rectangleOffset: {{ rectangleOffset.toFixed(2) }}</span>
        <input v-model.number="rectangleOffset" type="range" min="0" max="0.5" step="0.05" />
      </label>
      <label class="ctrl-range">
        <span>opacity: {{ opacity.toFixed(2) }}</span>
        <input v-model.number="opacity" type="range" min="0.1" max="1" step="0.05" />
      </label>
      <button type="button" class="ctrl-btn" @click="manualRefresh?.()">手动 refresh()</button>
      <div class="preset-group">
        <button
          v-for="p in presets"
          :key="p.label"
          type="button"
          class="preset-btn"
          @click="flyTo(p.lon, p.lat, p.height)"
        >
          {{ p.label }}
        </button>
      </div>
    </div>

    <div class="scene-stage">
      <BaseMap
        v-model="currentTime"
        :initial-view="initialView"
        :latest-time="LATEST_TIME"
        :initial-scope-seconds="3600"
        :can-advance="canAdvanceTimeline"
        :layers="layers"
        @viewer-ready="viewerInst = $event"
      />
    </div>

    <div class="telemetry-panel">
      <div v-if="lastError" class="err">{{ lastError }}</div>
      <div class="kv-grid">
        <div>
          <span class="k">状态</span>
          <strong class="v accent">{{ loadingState ? '切片拉取中...' : sliceSummary }}</strong>
        </div>
        <div>
          <span class="k">匹配时次</span>
          <code class="v accent">{{ matchedTimeLabel }}</code>
        </div>
        <div>
          <span class="k">lodLayer</span>
          <strong class="v accent">{{ scopeData?.lodLayer ?? '—' }}</strong>
        </div>
        <div>
          <span class="k">cameraHeight</span>
          <strong class="v">{{ scopeData ? `${Math.round(scopeData.cameraHeight).toLocaleString()} m` : '—' }}</strong>
        </div>
        <div>
          <span class="k">请求次数</span>
          <strong class="v">{{ requestCount }}</strong>
        </div>
        <div>
          <span class="k">range [W, S, E, N]</span>
          <code class="v accent">
            {{ scopeData ? scopeData.range.map((n) => n.toFixed(3)).join(', ') : 'null' }}
          </code>
        </div>
      </div>
      <ul class="log-list">
        <li v-for="(line, i) in logs" :key="i">{{ line }}</li>
      </ul>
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

.ctrl-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--accent);
  background: rgba(144, 225, 203, 0.14);
  color: var(--accent);
  font-size: 12px;
  font-family: ui-monospace, monospace;
  cursor: pointer;
}

.preset-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}

.preset-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  cursor: pointer;
}

.preset-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}

.telemetry-panel {
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  display: grid;
  gap: 10px;
  font-size: 12px;
}

.kv-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
}

.k {
  color: var(--muted);
  margin-right: 6px;
  font-family: ui-monospace, monospace;
}

.v {
  color: #e9f1f5;
  font-family: ui-monospace, monospace;
}

.accent {
  color: var(--accent);
}

.err {
  color: #fca5a5;
}

.log-list {
  margin: 0;
  padding: 8px 12px;
  list-style: none;
  border-radius: 8px;
  background: #101720;
  border: 1px solid var(--border);
  font-family: ui-monospace, monospace;
  color: var(--muted);
  display: grid;
  gap: 4px;
}
</style>
