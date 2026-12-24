<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { Cartesian3, Cartographic, Color, Math as CesiumMath, type Viewer } from 'cesium'
import { BaseMap, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { ColorConfig, GridData } from '@rayshon/base-hook/rayshon-api'
import { MapPick, sampleGrids, type MapPickOptions, type PickResult } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import '@rayshon/pick/style.css'

const initialView = { longitude: 120.5, latitude: 30.4, height: 900_000 }
const currentTime = shallowRef<Date>()
const viewerRef = shallowRef<Viewer>()
const active = ref(true)
const pickedResult = shallowRef<PickResult | null>(null)
const errorText = ref('')

const rasterGrid = shallowRef<GridData>({
  positions: [117.5, 28.0, 123.5, 32.8],
  width: 12,
  height: 12,
  scale: 1,
  offset: 0,
  invalid: -999,
  data: Float32Array.from({ length: 144 }, (_, i) => {
    const r = Math.floor(i / 12)
    const c = i % 12
    const d = Math.hypot((c - 5.5) / 5.5, (r - 5.5) / 5.5)
    return Math.max(5, Math.round(60 * Math.exp(-d * d * 2.2)))
  }),
})

const colorConfig = shallowRef<ColorConfig>({
  min: 5,
  max: 60,
  mode: 'gradient',
  unit: 'dBZ',
  list: [
    { value: 5, color: '#38bdf8' },
    { value: 25, color: '#34d399' },
    { value: 45, color: '#facc15' },
    { value: 60, color: '#f87171' },
  ],
})

const pickDemoLayer: MapLayerConfig = {
  key: 'demo-pick-layer',
  label: '示例反射率格点与测站',
  group: '雷达',
  defaultEnabled: true,
  setup(enabled, { viewerRef: layerViewerRef }) {
    watch(
      layerViewerRef,
      (viewer, _, onCleanup) => {
        if (!viewer) return
        const runner = effectScope()
        const stationEntity = viewer.entities.add({
          name: '杭州示例测站 (Entity)',
          position: Cartesian3.fromDegrees(120.15, 30.28, 0),
          point: {
            pixelSize: 12,
            color: Color.fromCssColorString('#facc15'),
            outlineColor: Color.fromCssColorString('#0f172a'),
            outlineWidth: 2,
          },
        })
        onCleanup(() => {
          if (!viewer.isDestroyed()) viewer.entities.remove(stationEntity)
          runner.stop()
        })
        runner.run(() => {
          useColorMapLayer({
            viewer,
            data: rasterGrid,
            colorConfig,
            enabled,
            opacity: ref(0.75),
          })
          watch(
            enabled,
            (visible) => {
              stationEntity.show = visible
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            },
            { immediate: true, flush: 'post' },
          )
        })
      },
      { immediate: true, flush: 'sync' },
    )
    return {}
  },
}

const layers = [pickDemoLayer]

const pickOptions = computed<MapPickOptions | undefined>(() => {
  const viewer = viewerRef.value
  if (!viewer) return undefined
  const base = createCesiumPickOptions(viewer)
  const raster = rasterGrid.value
  const [west, south, east, north] = raster.positions
  return {
    ...base,
    revision: raster,
    async resolve(context) {
      const res = await base.resolve(context)
      if (!res || context.signal.aborted) return res
      const world = base.captureAnchor?.(context.position)
      if (!(world instanceof Cartesian3)) return res
      const point = Cartographic.fromCartesian(world)
      const [sample] = sampleGrids(
        [{ ...raster, type: '组合反射率', startPoint: [west, south], endPoint: [east, north] }],
        [CesiumMath.toDegrees(point.longitude), CesiumMath.toDegrees(point.latitude)],
      )
      return {
        ...res,
        rows: [
          ...res.rows,
          {
            label: '格点反射率 (sampleGrids)',
            value: sample?.value ?? '超出范围',
            unit: sample ? ' dBZ' : '',
          },
        ],
      }
    },
  }
})
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="active" type="checkbox" />
        <span>active（开启拾取浮窗）</span>
      </label>
      <span class="muted">在地图色斑或黄色站点上移动鼠标实时拾取，左键点击可固定/取消固定浮窗。</span>
    </div>

    <div class="scene-stage">
      <BaseMap
        v-model="currentTime"
        :initial-view="initialView"
        :layers="layers"
        :toolbar-visibility="{ mouseValue: false }"
        @viewer-ready="viewerRef = $event"
      />
    </div>

    <MapPick
      :active="active"
      :options="pickOptions"
      @result="pickedResult = $event"
      @error="errorText = String($event)"
    />

    <div class="scene-footer">
      <span v-if="errorText" class="err">{{ errorText }}</span>
      <code v-else-if="pickedResult" class="accent">
        {{ pickedResult.rows.map((r) => `${r.label}: ${r.value}${r.unit ?? ''}`).join(' · ') }}
      </code>
      <span v-else class="muted">移动鼠标到地图上即可查看 @result 载荷</span>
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

.ctrl-check {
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
