<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, shallowRef } from 'vue'
import ColorDemo from './ColorDemo.vue'
import HooksDemo from './HooksDemo.vue'
import SelectedLayersDemo from './SelectedLayersDemo.vue'
import SideMenuDemo from './SideMenuDemo.vue'
import TimelineDemo from './TimelineDemo.vue'

const MapDemo = defineAsyncComponent(() => import('./MapDemo.vue'))
const activePage = shallowRef(location.hash === '#/map' ? 'map' : 'components')

function syncPage() {
  activePage.value = location.hash === '#/map' ? 'map' : 'components'
}

onMounted(() => window.addEventListener('hashchange', syncPage))
onUnmounted(() => window.removeEventListener('hashchange', syncPage))
</script>

<template>
  <header class="playground-header">
    <strong>Rayshon Base Scene</strong>
    <nav class="playground-nav" aria-label="示例导航">
      <a href="#/" :aria-current="activePage === 'components' ? 'page' : undefined">组件</a>
      <a href="#/map" :aria-current="activePage === 'map' ? 'page' : undefined">地图</a>
    </nav>
  </header>
  <main v-if="activePage === 'components'" class="playground-content">
    <h1>组件示例</h1>
    <TimelineDemo />
    <ColorDemo />
    <SelectedLayersDemo />
    <SideMenuDemo />
    <HooksDemo />
  </main>
  <MapDemo v-else />
</template>
