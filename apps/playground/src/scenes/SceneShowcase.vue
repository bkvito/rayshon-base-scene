<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { DEFAULT_SCENE_ID, SCENE_CATALOG, findSceneById } from './sceneCatalog'

function parseSceneIdFromHash(): string {
  const raw = location.hash
  if (!raw.startsWith('#/scene')) return DEFAULT_SCENE_ID
  const rest = raw.slice('#/scene'.length).replace(/^\/+/, '').split('/')[0]
  return rest ? findSceneById(rest).id : DEFAULT_SCENE_ID
}

const activeId = ref(parseSceneIdFromHash())

const activeScene = computed(() => findSceneById(activeId.value))

function selectScene(id: string) {
  activeId.value = id
  const nextHash = id === DEFAULT_SCENE_ID ? '#/scene' : `#/scene/${id}`
  if (location.hash !== nextHash) {
    history.replaceState(null, '', nextHash)
  }
}

function onHashChange() {
  if (location.hash === '#/scene' || location.hash.startsWith('#/scene/')) {
    activeId.value = parseSceneIdFromHash()
  }
}

onMounted(() => window.addEventListener('hashchange', onHashChange))
onUnmounted(() => window.removeEventListener('hashchange', onHashChange))
</script>

<template>
  <main class="scene-showcase">
    <section class="scene-switcher" aria-label="地图场景 API 切换栏">
      <div class="switcher-top">
        <div class="switcher-heading">
          <h1>场景示例</h1>
          <span class="switcher-count">{{ SCENE_CATALOG.length }} 个带地图交互示例</span>
        </div>
        <a
          class="doc-back-link"
          :href="`#/api/${activeScene.pkgId}/${activeScene.id}`"
        >
          查看 {{ activeScene.label }} API 文档 ↗
        </a>
      </div>

      <div class="switcher-pills" role="tablist" aria-label="选择 API 场景">
        <button
          v-for="item in SCENE_CATALOG"
          :key="item.id"
          type="button"
          role="tab"
          class="scene-pill"
          :aria-selected="activeScene.id === item.id"
          :class="{ active: activeScene.id === item.id }"
          @click="selectScene(item.id)"
        >
          <span class="pill-label">{{ item.label }}</span>
          <span class="pill-pkg">{{ item.pkgId }}</span>
        </button>
      </div>

      <div class="active-banner">
        <span class="pkg-chip">{{ activeScene.pkgName }}</span>
        <strong class="banner-title">{{ activeScene.title }}</strong>
        <span class="banner-summary">{{ activeScene.summary }}</span>
      </div>
    </section>

    <div class="scene-host">
      <component :is="activeScene.component" :key="activeScene.id" />
    </div>
  </main>
</template>

<style scoped>
.scene-showcase {
  max-width: 1440px;
  margin: 0 auto;
  padding: 20px clamp(12px, 3vw, 32px) 48px;
  display: grid;
  gap: 16px;
}

.scene-switcher {
  background: #17232e;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px 18px;
  display: grid;
  gap: 12px;
}

.switcher-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.switcher-heading {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.switcher-heading h1 {
  margin: 0;
  font-size: 20px;
}

.switcher-count {
  font-size: 12px;
  color: var(--muted);
  font-family: ui-monospace, monospace;
}

.doc-back-link {
  padding: 5px 12px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: var(--accent);
  font-size: 12px;
  font-family: ui-monospace, monospace;
  text-decoration: none;
}

.doc-back-link:hover {
  border-color: var(--accent);
}

.switcher-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.scene-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #101720;
  color: #cfe6ee;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;
}

.scene-pill:hover {
  border-color: rgba(144, 225, 203, 0.5);
}

.scene-pill.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #101720;
  font-weight: 600;
}

.pill-label {
  font-family: ui-monospace, monospace;
}

.pill-pkg {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  color: var(--muted);
}

.scene-pill.active .pill-pkg {
  background: rgba(16, 23, 32, 0.16);
  color: #101720;
}

.active-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  font-size: 13px;
}

.pkg-chip {
  padding: 2px 8px;
  border-radius: 6px;
  background: #101720;
  border: 1px solid var(--border);
  color: var(--accent);
  font-family: ui-monospace, monospace;
  font-size: 11px;
}

.banner-title {
  color: #e9f1f5;
}

.banner-summary {
  color: var(--muted);
}

.scene-host {
  min-width: 0;
}
</style>
