<script setup lang="ts">
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { BaseMap, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import {
  useIconApi,
  useLayerPrimitive,
  useMark,
  type ColorConfig,
  type GridData,
  type IconItem,
  type RiskLevelIcon,
} from '@rayshon/base-hook/rayshon-api'

function makePinSvg(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="${color}" stroke="#0b1520" stroke-width="2.5"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const initialView = { longitude: 120.6, latitude: 30.3, height: 620_000 }
const currentTime = shallowRef<Date>()
const lastClickedMark = ref('尚未点击站点 Mark')

const gridData = shallowRef<GridData>({
  positions: [118.5, 29.0, 122.5, 31.8],
  width: 8,
  height: 8,
  scale: 1,
  offset: 0,
  invalid: -999,
  data: Float32Array.from({ length: 64 }, (_, i) => {
    const r = Math.floor(i / 8)
    const c = i % 8
    return 10 + (r + c) * 3.5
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

const markItems = [
  { label: '杭州站 (Mark #0)', icon: makePinSvg('#90e1cb'), center: [120.15, 30.28] },
  { label: '绍兴站 (Mark #1)', icon: makePinSvg('#38bdf8'), center: [120.58, 30.03] },
  { label: '宁波站 (Mark #2)', icon: makePinSvg('#facc15'), center: [121.55, 29.87] },
]

const iconItems: IconItem[] = [
  {
    id: 'prim-1',
    lon: 120.75,
    lat: 30.75,
    riskLevel: 1,
    label: '底层 useIconApi 点位',
    info: { content: [{ type: '自定义 popupRender', content: '手动挂载至 viewer.scene.primitives' }] },
  },
]

const riskLevels: RiskLevelIcon[] = [{ level: 1, icon: makePinSvg('#f87171') }]

const layers: MapLayerConfig[] = [
  {
    key: 'prim-raster',
    label: 'useLayerPrimitive（底层栅格）',
    group: '底层原语',
    defaultEnabled: true,
    setup(enabled, { viewerRef }) {
      watch(
        viewerRef,
        (viewer, _, onCleanup) => {
          if (!viewer) return
          const runner = effectScope()
          onCleanup(() => runner.stop())
          runner.run(() => {
            useLayerPrimitive({
              viewer,
              data: gridData,
              enabled,
              colorConfig,
            })
            watch(enabled, () => {
              if (!viewer.isDestroyed()) viewer.scene.requestRender()
            })
          })
        },
        { immediate: true, flush: 'sync' },
      )
      return {}
    },
  },
  {
    key: 'prim-mark',
    label: 'useMark（站点标点）',
    group: '底层原语',
    defaultEnabled: true,
    setup(enabled, { viewerRef }) {
      watch(
        viewerRef,
        (viewer, _, onCleanup) => {
          if (!viewer) return
          const runner = effectScope()
          onCleanup(() => runner.stop())
          runner.run(() => {
            const markModel = computed(() => (enabled.value ? 'stations' : ''))
            useMark({
              id: 'playground-mark',
              model: markModel,
              dataList: markItems,
              viewer,
              scaleRate: 1.25,
              checkedCallback: (index) => {
                const hit = markItems[index]
                lastClickedMark.value = hit
                  ? `点击了 index=${index} · ${hit.label}`
                  : `点击了 index=${index}`
              },
            })
          })
        },
        { immediate: true, flush: 'sync' },
      )
      return {}
    },
  },
  {
    key: 'prim-icon',
    label: 'useIconApi（手动 add 原语）',
    group: '底层原语',
    defaultEnabled: true,
    setup(enabled, { viewerRef }) {
      watch(
        viewerRef,
        (viewer, _, onCleanup) => {
          if (!viewer) return
          const runner = effectScope()
          onCleanup(() => runner.stop())
          runner.run(() => {
            const activeIcons = computed(() => (enabled.value ? iconItems : []))
            const { iconLayer } = useIconApi({
              viewer,
              data: activeIcons,
              riskLevels,
              popup: true,
              popupRender: (item) =>
                `<div style="padding:6px 10px;background:#101720;color:#90e1cb;border:1px solid #90e1cb;border-radius:6px;font-size:12px;">${item.label}</div>`,
            })
            if (iconLayer.value) {
              viewer.scene.primitives.add(iconLayer.value)
            }
          })
        },
        { immediate: true, flush: 'sync' },
      )
      return {}
    },
  },
]
</script>

<template>
  <section class="demo-card">
    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>

    <div class="scene-footer">
      <span class="muted">
        在左侧 BaseMap 图层面板可独立开关 3 个底层原语；点击地图站点 Mark 触发 <code>checkedCallback</code>：
      </span>
      <code class="accent">{{ lastClickedMark }}</code>
    </div>
  </section>
</template>

<style scoped>
.scene-stage {
  position: relative;
  height: clamp(480px, 68vh, 780px);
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
</style>
