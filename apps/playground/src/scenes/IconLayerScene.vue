<script setup lang="ts">
import { effectScope, ref, shallowRef, watch } from 'vue'
import { BaseMap, type MapLayerConfig } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useIconLayer } from '@rayshon/base-hook/platform'
import type { IconHoverInfo, IconItem, RiskLevelIcon } from '@rayshon/base-hook/rayshon-api'

function makeBadgeSvg(color: string, label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="${color}" stroke="#0d1721" stroke-width="2.5"/><text x="16" y="21" text-anchor="middle" fill="#0d1721" font-size="13" font-weight="700" font-family="sans-serif">${label}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const riskLevels: RiskLevelIcon[] = [
  { level: 1, icon: makeBadgeSvg('#38bdf8', '1') },
  { level: 2, icon: makeBadgeSvg('#facc15', '2') },
  { level: 3, icon: makeBadgeSvg('#fb923c', '3') },
  { level: 4, icon: makeBadgeSvg('#f87171', '4') },
]

const initialStations: IconItem[] = [
  {
    id: 'hz',
    lon: 120.15,
    lat: 30.28,
    riskLevel: 4,
    label: '杭州气象站',
    time: '16:00',
    info: { content: [{ type: '暴雨红色预警', content: '小时雨量 68mm' }] },
  },
  {
    id: 'sx',
    lon: 120.58,
    lat: 30.03,
    riskLevel: 3,
    label: '绍兴越城站',
    time: '16:00',
    info: { content: [{ type: '雷暴大风橙色', content: '阵风 9 级' }] },
  },
  {
    id: 'nb',
    lon: 121.55,
    lat: 29.87,
    riskLevel: 2,
    label: '宁波镇海站',
    time: '16:00',
    info: { content: [{ type: '短时强降水', content: '小时雨量 32mm' }] },
  },
  {
    id: 'sh',
    lon: 121.47,
    lat: 31.23,
    riskLevel: 1,
    label: '上海徐家汇',
    time: '16:00',
    info: { content: [{ type: '雷电蓝色', content: '局地弱回波' }] },
  },
  {
    id: 'jx',
    lon: 120.75,
    lat: 30.75,
    riskLevel: 3,
    label: '嘉兴南湖站',
    time: '16:00',
    info: { content: [{ type: '大风橙色', content: '偏东大风 8 级' }] },
  },
  {
    id: 'hu',
    lon: 120.09,
    lat: 30.89,
    riskLevel: 2,
    label: '湖州吴兴站',
    time: '16:00',
    info: { content: [{ type: '暴雨黄色', content: '累计雨量 45mm' }] },
  },
]

const initialView = { longitude: 120.7, latitude: 30.4, height: 480_000 }
const currentTime = shallowRef<Date>()
const flash = ref(true)
const stations = shallowRef<IconItem[]>(initialStations)
const hoverInfo = shallowRef<IconHoverInfo | null>(null)
let nextSeq = 1

function addRandomStation() {
  const lon = 119.2 + Math.random() * 2.8
  const lat = 29.2 + Math.random() * 2.4
  const level = ((nextSeq % 4) + 1) as 1 | 2 | 3 | 4
  const item: IconItem = {
    id: `dyn-${nextSeq++}`,
    lon: Number(lon.toFixed(3)),
    lat: Number(lat.toFixed(3)),
    riskLevel: level,
    label: `新增告警点 #${nextSeq - 1}`,
    time: new Date().toLocaleTimeString('zh-CN'),
    info: { content: [{ type: `等级 ${level} 告警`, content: '动态注入测试站点' }] },
  }
  stations.value = [...stations.value, item]
}

function resetStations() {
  stations.value = initialStations
}

const iconLayerConfig: MapLayerConfig = {
  key: 'demo-icon-layer',
  label: '告警图标 (useIconLayer)',
  group: '告警',
  defaultEnabled: true,
  setup(enabled, { viewerRef }) {
    watch(
      viewerRef,
      (viewer, _, onCleanup) => {
        if (!viewer) return
        const runner = effectScope()
        onCleanup(() => runner.stop())
        runner.run(() => {
          useIconLayer({
            viewer,
            data: stations,
            enabled,
            riskLevels,
            minPixelDistance: 24,
            flash,
            popup: true,
            onHover: (info) => {
              hoverInfo.value = info
            },
          })
          watch(
            [stations, enabled, flash],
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

const layers = [iconLayerConfig]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="flash" type="checkbox" />
        <span>flash（告警图标闪烁）</span>
      </label>
      <button type="button" class="ctrl-btn" @click="addRandomStation">+ 添加随机告警点</button>
      <button type="button" class="ctrl-btn secondary" @click="resetStations">重置站点 ({{ stations.length }})</button>
    </div>

    <div class="scene-stage">
      <BaseMap v-model="currentTime" :initial-view="initialView" :layers="layers" />
    </div>

    <div class="scene-footer">
      <span class="muted">鼠标悬停地图上的告警图标可查看内置弹窗与 <code>onHover</code> 回调：</span>
      <code class="accent">
        {{ hoverInfo ? `${hoverInfo.item.label} (level=${hoverInfo.item.riskLevel}) @ (${hoverInfo.screenX.toFixed(0)}, ${hoverInfo.screenY.toFixed(0)})` : '未悬停图标' }}
      </code>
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

.ctrl-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--accent);
  background: rgba(144, 225, 203, 0.14);
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.ctrl-btn.secondary {
  border-color: var(--border);
  background: #101720;
  color: #e9f1f5;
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
</style>
