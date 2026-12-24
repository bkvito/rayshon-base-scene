<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import type { Viewer } from 'cesium'
import { BaseMap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { useBasemapBinding, type BasemapConfig } from '@rayshon/map-switcher'

const initialView = { longitude: 120.5, latitude: 30.3, height: 900_000 }
const viewerRef = shallowRef<Viewer>()
const basemapValue = ref('satellite')
const terrainEnabled = ref(false)
const terrainUrl = ref('/terrain/unavailable-demo')
const logs = ref<string[]>(['切换底图或开启地形开关，观察 useBasemapBinding 与 useTerrain 的状态回写与失败自动回退'])

const config = computed<BasemapConfig>(() => ({
  terrainUrl: terrainUrl.value.trim() || undefined,
  tiles: {
    satellite: {
      typeMap: 'gaode',
      tile: `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    },
  },
}))

const binding = useBasemapBinding({
  viewer: () => viewerRef.value,
  config: () => config.value,
  value: basemapValue,
  terrainEnabled,
  onSuccess: (source) => {
    const time = new Date().toLocaleTimeString('zh-CN')
    logs.value = [`[${time}] ${source} 更新成功 (basemap=${basemapValue.value}, terrain=${terrainEnabled.value})`, ...logs.value].slice(0, 5)
  },
  onError: (err, source) => {
    const time = new Date().toLocaleTimeString('zh-CN')
    const msg = err instanceof Error ? err.message : String(err)
    logs.value = [`[${time}] ${source} 加载失败并自动回退：${msg}`, ...logs.value].slice(0, 5)
  },
})

const presets = [
  { value: 'satellite', label: '本地 NaturalEarthII 影像' },
  { value: '#1b3544', label: '纯色深青 #1b3544' },
  { value: '#234953', label: '纯色青灰 #234953' },
  { value: '#0f172a', label: '纯色深蓝 #0f172a' },
]
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <div class="btn-group">
        <button
          v-for="p in presets"
          :key="p.value"
          type="button"
          class="mini-btn"
          :class="{ active: basemapValue === p.value }"
          @click="binding.select(p.value)"
        >
          {{ p.label }}
        </button>
      </div>

      <label class="ctrl-check">
        <input v-model="terrainEnabled" type="checkbox" />
        <span>terrainEnabled（开启地形）</span>
      </label>

      <label class="ctrl-input">
        <span>terrainUrl</span>
        <input v-model="terrainUrl" type="text" class="text-input" placeholder="输入地形服务 URL" />
      </label>
    </div>

    <div class="scene-stage">
      <BaseMap
        :initial-view="initialView"
        :visibility="{ toolbar: false, selectedLayers: false, legend: false }"
        @viewer-ready="viewerRef = $event"
      />
    </div>

    <div class="telemetry-panel">
      <div class="kv-row">
        <span>binding.ready: <strong class="accent">{{ binding.ready }}</strong></span>
        <span>value: <code class="accent">{{ binding.value }}</code></span>
        <span>terrainEnabled: <strong class="accent">{{ binding.terrainEnabled }}</strong></span>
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

.btn-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mini-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  cursor: pointer;
}

.mini-btn.active {
  background: var(--accent);
  color: #101720;
  border-color: var(--accent);
  font-weight: 600;
}

.ctrl-check,
.ctrl-input {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cfe6ee;
}

.text-input {
  width: 220px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  font-family: ui-monospace, monospace;
}

.scene-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
}

.telemetry-panel {
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  display: grid;
  gap: 8px;
  font-size: 12px;
}

.kv-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  color: var(--muted);
}

.accent {
  color: var(--accent);
  font-family: ui-monospace, monospace;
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
