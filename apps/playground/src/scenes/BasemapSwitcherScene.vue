<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { BaseMap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { CesiumBasemapSwitcher, type BasemapConfig } from '@rayshon/map-switcher'
import '@rayshon/map-switcher/style.css'

const initialView = { longitude: 120.5, latitude: 30.3, height: 950_000 }
const currentTime = shallowRef<Date>()
const basemap = ref('satellite')
const terrainEnabled = ref(false)
const lastEvent = ref('使用地图左下角 CesiumBasemapSwitcher 面板切换底图或纯色背景')

const basemapConfig: BasemapConfig = {
  tiles: {
    satellite: {
      typeMap: 'gaode',
      tile: `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    },
  },
}

function onBasemapChange(val: string) {
  lastEvent.value = `@change -> ${val}`
}

function onBasemapError(err: unknown) {
  lastEvent.value = `@error -> ${err instanceof Error ? err.message : String(err)}`
}
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <span class="muted">当前 v-model：</span>
      <code class="accent">{{ basemap }}</code>
      <button type="button" class="mini-btn" @click="basemap = 'satellite'">切回影像</button>
      <button type="button" class="mini-btn" @click="basemap = '#1e3a5f'">外部设置 #1e3a5f</button>
      <button type="button" class="mini-btn" @click="basemap = '#234953'">外部设置 #234953</button>
    </div>

    <div class="scene-stage">
      <BaseMap
        v-model="currentTime"
        :initial-view="initialView"
        :visibility="{ selectedLayers: false, legend: false }"
      >
        <template #toolbar="{ viewer }">
          <CesiumBasemapSwitcher
            v-model="basemap"
            v-model:terrain-enabled="terrainEnabled"
            :viewer="viewer"
            :config="basemapConfig"
            @change="onBasemapChange"
            @error="onBasemapError"
          />
        </template>
      </BaseMap>
    </div>

    <div class="scene-footer">
      <code class="accent">{{ lastEvent }}</code>
      <span class="muted">terrainEnabled: {{ terrainEnabled }}</span>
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

.mini-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  cursor: pointer;
}

.mini-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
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
