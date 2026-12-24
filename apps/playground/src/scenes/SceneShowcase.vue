<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { DEFAULT_SCENE_ID, SCENE_CATALOG, findSceneById, type SceneEntry } from './sceneCatalog'
import SceneSourceDrawer from './SceneSourceDrawer.vue'

function parseSceneIdFromHash(): string {
  const raw = location.hash
  if (!raw.startsWith('#/scene')) return DEFAULT_SCENE_ID
  const rest = raw.slice('#/scene'.length).replace(/^\/+/, '').split('/')[0]
  return rest ? findSceneById(rest).id : DEFAULT_SCENE_ID
}

const activeId = ref(parseSceneIdFromHash())
const sourceDrawerOpen = ref(false)

const activeScene = computed(() => findSceneById(activeId.value))

const groupedScenes = computed(() => {
  const groups: Array<{ pkgId: string; label: string; items: SceneEntry[] }> = []
  for (const item of SCENE_CATALOG) {
    let group = groups.find((g) => g.pkgId === item.pkgId)
    if (!group) {
      const rootPkgName = item.pkgName.split('/').slice(0, 2).join('/')
      group = { pkgId: item.pkgId, label: rootPkgName, items: [] }
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
})

function selectScene(id: string) {
  activeId.value = id
  const nextHash = id === DEFAULT_SCENE_ID ? '#/scene' : `#/scene/${id}`
  if (location.hash !== nextHash) {
    history.replaceState(null, '', nextHash)
  }
}

function onSelectChange(event: Event) {
  selectScene((event.target as HTMLSelectElement).value)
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
      <div class="switcher-row">
        <div class="switcher-left">
          <h1>场景示例</h1>
          <label class="scene-select-wrap">
            <span class="sr-only">选择 API 场景</span>
            <select
              class="scene-select"
              :value="activeScene.id"
              aria-label="选择 API 场景"
              @change="onSelectChange"
            >
              <optgroup v-for="group in groupedScenes" :key="group.pkgId" :label="group.label">
                <option v-for="item in group.items" :key="item.id" :value="item.id">
                  {{ item.label }} — {{ item.title }}
                </option>
              </optgroup>
            </select>
          </label>
          <span class="pkg-chip">{{ activeScene.pkgName }}</span>
        </div>

        <div class="switcher-actions">
          <button
            type="button"
            class="source-open-btn"
            :aria-expanded="sourceDrawerOpen"
            @click="sourceDrawerOpen = true"
          >
            &lt;/&gt; 查看完整代码
          </button>
          <a
            class="doc-back-link"
            :href="`#/api/${activeScene.pkgId}/${activeScene.id}`"
          >
            查看 {{ activeScene.label }} API 文档 ↗
          </a>
        </div>
      </div>

      <p class="banner-summary">{{ activeScene.summary }}</p>
    </section>

    <div class="scene-host">
      <component :is="activeScene.component" :key="activeScene.id" />
    </div>

    <SceneSourceDrawer
      :open="sourceDrawerOpen"
      :scene="activeScene"
      @close="sourceDrawerOpen = false"
    />
  </main>
</template>

<style scoped>
.scene-showcase {
  max-width: 1440px;
  margin: 0 auto;
  padding: 16px clamp(12px, 3vw, 32px) 48px;
  display: grid;
  gap: 14px;
}

.scene-switcher {
  background: #17232e;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 18px;
  display: grid;
  gap: 8px;
}

.switcher-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}

.switcher-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
  min-width: 0;
}

.switcher-left h1 {
  margin: 0;
  font-size: 18px;
  white-space: nowrap;
}

.scene-select-wrap {
  display: inline-flex;
  align-items: center;
}

.scene-select {
  min-width: min(360px, 72vw);
  max-width: 100%;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 13px;
  font-family: ui-monospace, monospace;
  cursor: pointer;
}

.scene-select:hover,
.scene-select:focus {
  outline: none;
  border-color: var(--accent);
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

.switcher-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.source-open-btn {
  padding: 5px 12px;
  border-radius: 6px;
  border: 1px solid rgba(144, 225, 203, 0.42);
  background: rgba(144, 225, 203, 0.1);
  color: var(--accent);
  font-size: 12px;
  font-family: ui-monospace, monospace;
  cursor: pointer;
  white-space: nowrap;
}

.source-open-btn:hover {
  border-color: var(--accent);
  background: rgba(144, 225, 203, 0.16);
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
  white-space: nowrap;
}

.doc-back-link:hover {
  border-color: var(--accent);
}

.banner-summary {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.scene-host {
  min-width: 0;
}
</style>
