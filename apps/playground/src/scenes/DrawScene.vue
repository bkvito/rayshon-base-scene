<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import type { Viewer } from 'cesium'
import { BaseMap } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'
import { MapDraw, type DrawMode } from '@rayshon/draw'
import { createCesiumDrawAdapter } from '@rayshon/draw/cesium'
import '@rayshon/draw/style.css'

const initialView = { longitude: 120.5, latitude: 30.3, height: 900_000 }
const currentTime = shallowRef<Date>()
const viewerRef = shallowRef<Viewer>()
const active = ref(true)
const currentMode = ref<DrawMode>('line')
const entityCount = ref(0)
const logs = ref<string[]>(['在地图左下角选择画笔 / 矩形 / 椭圆模式并按住鼠标左键拖动绘制（拖动期间自动锁定相机）'])
let unsubscribeEntities: (() => void) | undefined

function onViewerReady(viewer: Viewer) {
  viewerRef.value = viewer
  unsubscribeEntities = viewer.entities.collectionChanged.addEventListener(() => {
    entityCount.value = viewer.entities.values.length
  })
}

onUnmounted(() => {
  unsubscribeEntities?.()
})

const drawFactory = computed(() => {
  const viewer = viewerRef.value
  if (!viewer) return undefined
  return () => createCesiumDrawAdapter(viewer)
})

function onModeChange(mode: DrawMode) {
  currentMode.value = mode
  logs.value = [`[${new Date().toLocaleTimeString('zh-CN')}] @change mode=${mode}`, ...logs.value].slice(0, 4)
}

function onClear() {
  logs.value = [`[${new Date().toLocaleTimeString('zh-CN')}] @clear 已清空全部标绘图形`, ...logs.value].slice(0, 4)
}

function onError(err: unknown) {
  logs.value = [`[${new Date().toLocaleTimeString('zh-CN')}] @error ${err instanceof Error ? err.message : String(err)}`, ...logs.value].slice(0, 4)
}
</script>

<template>
  <section class="demo-card">
    <div class="scene-toolbar">
      <label class="ctrl-check">
        <input v-model="active" type="checkbox" />
        <span>v-model:active（启用标绘工具栏）</span>
      </label>
      <span class="muted">当前模式：<code class="accent">{{ currentMode }}</code></span>
      <span class="muted">已绘制 Entity：<strong class="accent">{{ entityCount }}</strong></span>
    </div>

    <div class="scene-stage">
      <BaseMap
        v-model="currentTime"
        :initial-view="initialView"
        :visibility="{ selectedLayers: false, legend: false }"
        @viewer-ready="onViewerReady"
      >
        <template #toolbar>
          <MapDraw
            v-model:active="active"
            :factory="drawFactory"
            @change="onModeChange"
            @clear="onClear"
            @error="onError"
          />
        </template>
      </BaseMap>
    </div>

    <div class="telemetry-panel">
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
  gap: 10px 18px;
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

.telemetry-panel {
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  font-size: 12px;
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

.muted {
  color: var(--muted);
}

.accent {
  color: var(--accent);
  font-family: ui-monospace, monospace;
}
</style>
