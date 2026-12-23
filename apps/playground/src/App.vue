<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, shallowRef } from 'vue'
import ColorDemo from './ColorDemo.vue'
import HooksDemo from './HooksDemo.vue'
import SelectedLayersDemo from './SelectedLayersDemo.vue'
import SideMenuDemo from './SideMenuDemo.vue'
import TimelineDemo from './TimelineDemo.vue'

// 地图示例依赖 Cesium，异步加载让其他组件示例先显示。
const MapToolbarDemo = defineAsyncComponent(() => import('./MapToolbarDemo.vue'))
const CurtainDemo = defineAsyncComponent(() => import('./CurtainDemo.vue'))
const IsosurfaceDemo = defineAsyncComponent(() => import('./IsosurfaceDemo.vue'))
const ConvectionDemo = defineAsyncComponent(() => import('./ConvectionDemo.vue'))
const EchoDualModeDemo = defineAsyncComponent(() => import('./EchoDualModeDemo.vue'))
const SceneShowcase = defineAsyncComponent(() => import('./scenes/SceneShowcase.vue'))
const ApiDocsDemo = defineAsyncComponent(() => import('./ApiDocsDemo.vue'))

function currentPage() {
  if (location.hash === '#/scene' || location.hash.startsWith('#/scene/')) return 'scene'
  if (location.hash.startsWith('#/api')) return 'api'
  return 'components'
}
const activePage = shallowRef(currentPage())

function syncPage() {
  activePage.value = currentPage()
}

onMounted(() => window.addEventListener('hashchange', syncPage))
onUnmounted(() => window.removeEventListener('hashchange', syncPage))
</script>

<template>
  <header class="playground-header">
    <strong>Rayshon Base Scene</strong>
    <nav class="playground-nav" aria-label="示例导航">
      <a href="#/" :aria-current="activePage === 'components' ? 'page' : undefined">组件</a>
      <a href="#/api" :aria-current="activePage === 'api' ? 'page' : undefined">API 文档</a>
      <a href="#/scene" :aria-current="activePage === 'scene' ? 'page' : undefined">场景示例</a>
    </nav>
  </header>
  <main v-if="activePage === 'components'" class="playground-content">
    <h1>组件示例</h1>
    <TimelineDemo />
    <ColorDemo />
    <SelectedLayersDemo />
    <SideMenuDemo />
    <MapToolbarDemo />
    <CurtainDemo />
    <IsosurfaceDemo />
    <ConvectionDemo />
    <EchoDualModeDemo />
    <HooksDemo />
  </main>
  <ApiDocsDemo v-else-if="activePage === 'api'" />
  <SceneShowcase v-else />
</template>
