<script setup lang="ts">
import { effectScope, ref, shallowRef, watch } from 'vue'
import { Cartesian3, Color, Rectangle, type Entity, type Viewer } from 'cesium'
import { BaseMap, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useViewportScope, type ViewportScope } from '@rayshon/base-hook'

const initialView = { longitude: 120.5, latitude: 30.5, height: 950_000 }
const currentTime = shallowRef<Date>()
const viewerInst = shallowRef<Viewer>()
const rectangleOffset = ref(0.2)
const showBoundsOverlay = ref(true)
const scopeData = shallowRef<ViewportScope | null>(null)
const logs = ref<string[]>(['拖动或缩放 BaseMap 地图，观察 scope.range / lodLayer / cameraHeight 实时变化'])
let manualRefresh: (() => void) | undefined

function flyTo(lon: number, lat: number, height: number) {
  const viewer = viewerInst.value
  if (!viewer || viewer.isDestroyed()) return
  viewer.camera.setView({ destination: Cartesian3.fromDegrees(lon, lat, height) })
  viewer.scene.requestRender()
}

const viewportLayer: MapLayerConfig = {
  key: 'demo-viewport-scope',
  label: '视口范围监控 (useViewportScope)',
  group: '视口联调',
  defaultEnabled: true,
  setup(enabled, { viewerRef }) {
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
      const [west, south, east, north] = scope.range
      boundsEntity = viewer.entities.add({
        rectangle: {
          coordinates: Rectangle.fromDegrees(west, south, east, north),
          material: Color.fromCssColorString('#90e1cb').withAlpha(0.12),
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
            throttleMs: 100,
            rectangleOffset: offset,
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
              if (val) {
                const r = val.range.map((n) => n.toFixed(2)).join(', ')
                const line = `[${new Date().toLocaleTimeString('zh-CN')}] LOD=${val.lodLayer} · H=${Math.round(val.cameraHeight).toLocaleString()}m · range=[${r}]`
                logs.value = [line, ...logs.value].slice(0, 5)
              }
            },
            { immediate: true },
          )
        })
      },
      { immediate: true },
    )

    return {}
  },
}

const layers = [viewportLayer]

const presets = [
  { label: '全国全景', lon: 108.0, lat: 34.0, height: 4_500_000 },
  { label: '华东区域', lon: 120.5, lat: 30.5, height: 950_000 },
  { label: '杭州近景', lon: 120.15, lat: 30.25, height: 180_000 },
  { label: '城区高倍', lon: 120.15, lat: 30.25, height: 35_000 },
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
        :layers="layers"
        @viewer-ready="viewerInst = $event"
      />
    </div>

    <div class="telemetry-panel">
      <div class="kv-grid">
        <div>
          <span class="k">lodLayer</span>
          <strong class="v accent">{{ scopeData?.lodLayer ?? '—' }}</strong>
        </div>
        <div>
          <span class="k">cameraHeight</span>
          <strong class="v">{{ scopeData ? `${Math.round(scopeData.cameraHeight).toLocaleString()} m` : '—' }}</strong>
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
  gap: 12px 28px;
}

.k {
  color: var(--muted);
  margin-right: 8px;
  font-family: ui-monospace, monospace;
}

.v {
  color: #e9f1f5;
  font-family: ui-monospace, monospace;
}

.accent {
  color: var(--accent);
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
