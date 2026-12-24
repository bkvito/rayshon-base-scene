<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import ApiLiveSandbox from './api-docs/ApiLiveSandbox.vue'
import { API_PACKAGES } from './api-docs/catalog'
import type { ApiItemDoc, ApiKind, ApiPackageDoc } from './api-docs/types'

const search = ref('')
const filterKind = ref<'all' | ApiKind>('all')
const expanded = reactive<Record<string, boolean>>({
  'base-hook': true,
  'base-scene': true,
  timeline: true,
  'color-legend': true,
})
const viewMode = ref<'pkg' | 'item'>('item')
const activePkgId = ref('base-hook')
const activeItemId = ref('useAsyncData')
const copiedKey = ref('')

function parseHash() {
  const raw = location.hash
  if (!raw.startsWith('#/api')) return
  const parts = raw.slice('#/api'.length).replace(/^\/+/, '').split('/').filter(Boolean)
  if (!parts.length) return
  const pkg = API_PACKAGES.find((p) => p.id === parts[0])
  if (!pkg) return
  activePkgId.value = pkg.id
  expanded[pkg.id] = true
  if (parts[1]) {
    const item = pkg.items.find((i) => i.id === parts[1])
    if (item) {
      activeItemId.value = item.id
      viewMode.value = 'item'
      return
    }
  }
  viewMode.value = 'pkg'
}

function updateHash(pkgId: string, itemId?: string) {
  const next = itemId ? `#/api/${pkgId}/${itemId}` : `#/api/${pkgId}`
  if (location.hash !== next) history.replaceState(null, '', next)
}

onMounted(() => {
  parseHash()
  window.addEventListener('hashchange', parseHash)
})
onUnmounted(() => window.removeEventListener('hashchange', parseHash))

function matchesItem(item: ApiItemDoc, pkg: ApiPackageDoc): boolean {
  if (filterKind.value !== 'all' && item.kind !== filterKind.value) return false
  const q = search.value.trim().toLowerCase()
  if (!q) return true
  return `${pkg.name} ${item.name} ${item.entry} ${item.summary}`.toLowerCase().includes(q)
}

const treePackages = computed(() =>
  API_PACKAGES.map((pkg) => ({
    pkg,
    items: pkg.items.filter((i) => matchesItem(i, pkg)),
  })).filter(({ pkg, items }) => {
    const q = search.value.trim().toLowerCase()
    if (filterKind.value !== 'all') return items.length > 0
    if (q) return items.length > 0 || pkg.name.toLowerCase().includes(q)
    return true
  }),
)

const activePkg = computed(
  () => API_PACKAGES.find((p) => p.id === activePkgId.value) ?? API_PACKAGES[0],
)

const activeItem = computed(
  () => activePkg.value.items.find((i) => i.id === activeItemId.value) ?? activePkg.value.items[0],
)

const importStatement = computed(() => {
  const sym = activeItem.value.name.split(/\s*\/\s*/)[0].trim()
  return `import { ${sym} } from '${activeItem.value.entry}'`
})

function toggleExpand(pkgId: string) {
  expanded[pkgId] = !expanded[pkgId]
}

function selectPackage(pkgId: string) {
  activePkgId.value = pkgId
  expanded[pkgId] = true
  viewMode.value = 'pkg'
  updateHash(pkgId)
}

function selectItem(pkgId: string, itemId: string) {
  activePkgId.value = pkgId
  activeItemId.value = itemId
  expanded[pkgId] = true
  viewMode.value = 'item'
  updateHash(pkgId, itemId)
}

async function copyText(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = ''
    }, 1400)
  } catch {
    // 忽略无剪贴板权限环境
  }
}

watch([search, filterKind], () => {
  if (search.value.trim() || filterKind.value !== 'all') {
    for (const { pkg } of treePackages.value) expanded[pkg.id] = true
  }
})

const kindLabels: Array<{ id: 'all' | ApiKind; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'Component', label: '组件' },
  { id: 'Hook', label: 'Hook' },
  { id: 'Util', label: '函数' },
  { id: 'Class', label: '类' },
]
</script>

<template>
  <div class="api-layout">
    <!-- 左侧 11 包树形导航 -->
    <aside class="api-sidebar" aria-label="包与 API 目录">
      <div class="sidebar-controls">
        <input
          v-model="search"
          type="search"
          class="search-input"
          placeholder="搜索 API / 包名 / 用途..."
          aria-label="搜索 API"
        />
        <div class="kind-pills">
          <button
            v-for="k in kindLabels"
            :key="k.id"
            type="button"
            class="kind-pill"
            :class="{ active: filterKind === k.id }"
            @click="filterKind = k.id"
          >
            {{ k.label }}
          </button>
        </div>
      </div>

      <div class="tree-list">
        <div v-for="{ pkg, items } in treePackages" :key="pkg.id" class="tree-group">
          <div
            class="tree-pkg-row"
            :class="{ active: viewMode === 'pkg' && activePkgId === pkg.id }"
          >
            <button
              type="button"
              class="tree-caret"
              :aria-expanded="Boolean(expanded[pkg.id])"
              @click="toggleExpand(pkg.id)"
            >
              {{ expanded[pkg.id] ? '▾' : '▸' }}
            </button>
            <button type="button" class="tree-pkg-btn" @click="selectPackage(pkg.id)">
              {{ pkg.id }}
            </button>
            <span class="tree-count">{{ items.length }}</span>
          </div>

          <div v-if="expanded[pkg.id]" class="tree-items">
            <button
              v-for="item in items"
              :key="item.id"
              type="button"
              class="tree-item-btn"
              :class="{ active: viewMode === 'item' && activePkgId === pkg.id && activeItemId === item.id }"
              @click="selectItem(pkg.id, item.id)"
            >
              <span class="item-label">{{ item.name.split(' / ')[0] }}</span>
              <span class="kind-badge" :data-kind="item.kind">
                {{ item.kind === 'Component' ? 'Vue' : item.kind }}
              </span>
            </button>
          </div>
        </div>
      </div>
    </aside>

    <!-- 右侧 API 文档正文 -->
    <main class="api-main">
      <!-- 包概览页 -->
      <template v-if="viewMode === 'pkg'">
        <section class="doc-card">
          <div class="meta-row">
            <span class="kind-badge" data-kind="Component">Package</span>
            <code class="mono-muted">v{{ activePkg.version }}</code>
            <span class="mono-muted">· {{ activePkg.deps }}</span>
          </div>
          <h1 class="doc-title">{{ activePkg.name }}</h1>
          <p class="doc-summary">{{ activePkg.summary }}</p>
        </section>

        <section class="doc-card table-card">
          <div class="card-head">
            <h2>公开导出子入口 (package.json exports)</h2>
            <span class="mono-muted">{{ activePkg.exportsList.length }} 项</span>
          </div>
          <div class="table-wrap">
            <table class="api-table">
              <thead>
                <tr>
                  <th>子入口路径</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="exp in activePkg.exportsList" :key="exp.subpath">
                  <td>
                    <code class="mono-accent">
                      {{ exp.subpath === '.' ? activePkg.name : activePkg.name + exp.subpath.slice(1) }}
                    </code>
                  </td>
                  <td>{{ exp.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="doc-card table-card">
          <div class="card-head">
            <h2>对外 API 速查表</h2>
            <span class="mono-muted">{{ activePkg.items.length }} 项</span>
          </div>
          <div class="pkg-api-list">
            <button
              v-for="item in activePkg.items"
              :key="item.id"
              type="button"
              class="pkg-api-row"
              @click="selectItem(activePkg.id, item.id)"
            >
              <div>
                <div class="pkg-api-name">
                  <code class="mono-accent">{{ item.name }}</code>
                  <span class="kind-badge" :data-kind="item.kind">{{ item.kind }}</span>
                </div>
                <p class="pkg-api-desc">{{ item.summary }}</p>
              </div>
              <span class="mono-accent">查看文档 →</span>
            </button>
          </div>
        </section>
      </template>

      <!-- 具体 API Doc 详情页 -->
      <template v-else>
        <section class="doc-card">
          <div class="doc-header-top">
            <div class="meta-row">
              <button type="button" class="crumb-btn" @click="selectPackage(activePkg.id)">
                {{ activePkg.name }}
              </button>
              <span class="mono-muted">/</span>
              <span class="kind-badge" :data-kind="activeItem.kind">{{ activeItem.kind }}</span>
              <code class="entry-chip">{{ activeItem.entry }}</code>
              <code v-if="activeItem.styleImport" class="style-chip">需引入 {{ activeItem.styleImport }}</code>
            </div>
            <button
              type="button"
              class="copy-btn"
              @click="copyText('import', importStatement)"
            >
              {{ copiedKey === 'import' ? '已复制 ✓' : '复制 import' }}
            </button>
          </div>
          <h1 class="doc-title">{{ activeItem.name }}</h1>
          <p class="doc-summary">{{ activeItem.summary }}</p>
        </section>

        <!-- 调用签名 -->
        <section class="doc-card table-card">
          <div class="card-head">
            <h2>调用签名 (Signature)</h2>
            <span class="mono-muted">{{ activeItem.kind === 'Component' ? 'Vue Template' : 'TypeScript' }}</span>
          </div>
          <pre class="code-block"><code>{{ activeItem.signature }}</code></pre>
        </section>

        <!-- 在线交互试跑沙箱 -->
        <ApiLiveSandbox :demo="activeItem.demo" :item-id="activeItem.id" :item-name="activeItem.name" />

        <!-- Props -->
        <section v-if="activeItem.props?.length" class="doc-card table-card">
          <div class="card-head">
            <h2>Props 属性</h2>
            <span class="mono-muted">{{ activeItem.props.length }} 项</span>
          </div>
          <div class="table-wrap">
            <table class="api-table">
              <thead>
                <tr>
                  <th>属性名</th>
                  <th>类型</th>
                  <th>必填</th>
                  <th>默认值</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in activeItem.props" :key="p.name">
                  <td><code class="mono-accent">{{ p.name }}</code></td>
                  <td><code class="mono-muted">{{ p.type }}</code></td>
                  <td><span :class="p.required ? 'req-yes' : 'mono-muted'">{{ p.required ? '是' : '否' }}</span></td>
                  <td><code class="mono-muted">{{ p.defaultValue ?? '—' }}</code></td>
                  <td>{{ p.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Events -->
        <section v-if="activeItem.events?.length" class="doc-card table-card">
          <div class="card-head">
            <h2>Events 事件</h2>
            <span class="mono-muted">{{ activeItem.events.length }} 项</span>
          </div>
          <div class="table-wrap">
            <table class="api-table">
              <thead>
                <tr>
                  <th>事件名</th>
                  <th>回调载荷</th>
                  <th>触发时机</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="e in activeItem.events" :key="e.name">
                  <td><code class="mono-accent">@{{ e.name }}</code></td>
                  <td><code class="mono-muted">{{ e.payload }}</code></td>
                  <td>{{ e.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Slots -->
        <section v-if="activeItem.slots?.length" class="doc-card table-card">
          <div class="card-head">
            <h2>Slots 插槽</h2>
            <span class="mono-muted">{{ activeItem.slots.length }} 项</span>
          </div>
          <div class="table-wrap">
            <table class="api-table">
              <thead>
                <tr>
                  <th>插槽名</th>
                  <th>作用域参数</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in activeItem.slots" :key="s.name">
                  <td><code class="mono-accent">#{{ s.name }}</code></td>
                  <td><code class="mono-muted">{{ s.payload }}</code></td>
                  <td>{{ s.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Parameters / Constructor -->
        <section v-if="activeItem.params?.length" class="doc-card table-card">
          <div class="card-head">
            <h2>{{ activeItem.kind === 'Class' ? 'Constructor 构造参数' : 'Parameters 入参' }}</h2>
            <span class="mono-muted">{{ activeItem.params.length }} 项</span>
          </div>
          <div class="table-wrap">
            <table class="api-table">
              <thead>
                <tr>
                  <th>参数名</th>
                  <th>类型</th>
                  <th>必填</th>
                  <th>默认值</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in activeItem.params" :key="p.name">
                  <td><code class="mono-accent">{{ p.name }}</code></td>
                  <td><code class="mono-muted">{{ p.type }}</code></td>
                  <td><span :class="p.required ? 'req-yes' : 'mono-muted'">{{ p.required ? '是' : '否' }}</span></td>
                  <td><code class="mono-muted">{{ p.defaultValue ?? '—' }}</code></td>
                  <td>{{ p.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Returns / Methods -->
        <section v-if="activeItem.returns?.length" class="doc-card table-card">
          <div class="card-head">
            <h2>{{ activeItem.kind === 'Class' ? 'Methods & Properties 实例成员' : 'Returns 返回值' }}</h2>
            <span class="mono-muted">{{ activeItem.returns.length }} 项</span>
          </div>
          <div class="table-wrap">
            <table class="api-table">
              <thead>
                <tr>
                  <th>{{ activeItem.kind === 'Class' ? '成员名' : '返回字段' }}</th>
                  <th>类型 / 签名</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in activeItem.returns" :key="r.name">
                  <td><code class="mono-accent">{{ r.name }}</code></td>
                  <td><code class="mono-muted">{{ r.type }}</code></td>
                  <td>{{ r.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 类型定义 -->
        <details v-if="activeItem.types" class="doc-card table-card" open>
          <summary class="card-head summary-head">相关类型定义 (Type Definitions)</summary>
          <pre class="code-block border-top"><code>{{ activeItem.types }}</code></pre>
        </details>

        <!-- 注意事项 -->
        <section v-if="activeItem.notes?.length" class="doc-card">
          <h2 class="notes-title">使用说明与注意事项</h2>
          <ul class="notes-list">
            <li v-for="(note, idx) in activeItem.notes" :key="idx">{{ note }}</li>
          </ul>
        </section>

        <!-- 使用示例 -->
        <section class="doc-card table-card">
          <div class="card-head">
            <h2>使用示例 (Usage Example)</h2>
            <button type="button" class="copy-btn" @click="copyText('code', activeItem.code)">
              {{ copiedKey === 'code' ? '已复制 ✓' : '复制代码' }}
            </button>
          </div>
          <pre class="code-block"><code>{{ activeItem.code }}</code></pre>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.api-layout {
  max-width: 1380px;
  margin: 0 auto;
  padding: 24px clamp(12px, 3vw, 32px) 48px;
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

@media (max-width: 960px) {
  .api-layout {
    grid-template-columns: 1fr;
  }
}

.api-sidebar {
  background: #17232e;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  position: sticky;
  top: 16px;
}

@media (max-width: 960px) {
  .api-sidebar {
    position: static;
  }
}

.sidebar-controls {
  padding: 12px;
  border-bottom: 1px solid var(--border);
  display: grid;
  gap: 10px;
}

.search-input {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
}

.search-input:focus {
  outline: none;
  border-color: var(--accent);
}

.kind-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.kind-pill {
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}

.kind-pill.active {
  background: var(--accent);
  color: #101720;
  border-color: var(--accent);
  font-weight: 600;
}

.tree-list {
  max-height: 70vh;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  gap: 4px;
}

.tree-pkg-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 8px;
  border-radius: 8px;
}

.tree-pkg-row:hover,
.tree-pkg-row.active {
  background: rgba(144, 225, 203, 0.1);
}

.tree-caret {
  width: 18px;
  height: 18px;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  padding: 0;
}

.tree-pkg-btn {
  flex: 1;
  text-align: left;
  border: 0;
  background: transparent;
  color: #e9f1f5;
  font-family: ui-monospace, monospace;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-pkg-row.active .tree-pkg-btn {
  color: var(--accent);
}

.tree-count {
  font-size: 11px;
  font-family: ui-monospace, monospace;
  color: var(--muted);
}

.tree-items {
  margin: 2px 0 6px 14px;
  padding-left: 8px;
  border-left: 1px solid var(--border);
  display: grid;
  gap: 2px;
}

.tree-item-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.tree-item-btn:hover {
  background: rgba(255, 255, 255, 0.04);
  color: #e9f1f5;
}

.tree-item-btn.active {
  background: rgba(144, 225, 203, 0.14);
  color: var(--accent);
  font-weight: 600;
}

.item-label {
  font-family: ui-monospace, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.api-main {
  min-width: 0;
  display: grid;
  gap: 16px;
}

.doc-card {
  background: #17232e;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 18px 20px;
}

.doc-card.table-card {
  padding: 0;
  overflow: hidden;
}

.doc-header-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.crumb-btn {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--muted);
  font-family: ui-monospace, monospace;
  font-size: 12px;
  cursor: pointer;
}

.crumb-btn:hover {
  color: var(--accent);
}

.kind-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  font-family: ui-monospace, monospace;
  flex-shrink: 0;
}

.kind-badge[data-kind='Component'] {
  background: rgba(144, 225, 203, 0.16);
  color: var(--accent);
}

.kind-badge[data-kind='Hook'] {
  background: rgba(74, 222, 128, 0.16);
  color: #4ade80;
}

.kind-badge[data-kind='Util'] {
  background: rgba(251, 191, 36, 0.16);
  color: #fbbf24;
}

.kind-badge[data-kind='Class'] {
  background: rgba(96, 165, 250, 0.18);
  color: #93c5fd;
}

.entry-chip,
.style-chip {
  padding: 2px 8px;
  border-radius: 6px;
  background: #101720;
  border: 1px solid var(--border);
  font-family: ui-monospace, monospace;
  font-size: 11px;
  color: var(--muted);
}

.style-chip {
  color: #fbbf24;
}

.doc-title {
  margin: 0 0 8px;
  font-size: clamp(20px, 3vw, 26px);
  font-family: ui-monospace, monospace;
  word-break: break-word;
}

.doc-summary {
  margin: 0;
  font-size: 14px;
  color: var(--muted);
  line-height: 1.6;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--border);
}

.card-head h2 {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #e9f1f5;
}

.summary-head {
  cursor: pointer;
  list-style: none;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  text-transform: uppercase;
}

.copy-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  cursor: pointer;
}

.copy-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.code-block {
  margin: 0;
  padding: 16px 20px;
  background: #101720;
  font-family: ui-monospace, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #cfe6ee;
  overflow-x: auto;
}

.table-wrap {
  overflow-x: auto;
}

.api-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}

.api-table th {
  padding: 10px 16px;
  background: #141e29;
  color: var(--muted);
  font-weight: 600;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}

.api-table td {
  padding: 10px 16px;
  border-bottom: 1px solid rgba(43, 58, 70, 0.55);
  vertical-align: top;
  line-height: 1.5;
}

.api-table tr:last-child td {
  border-bottom: 0;
}

.pkg-api-list {
  display: grid;
}

.pkg-api-row {
  width: 100%;
  text-align: left;
  padding: 14px 20px;
  border: 0;
  border-bottom: 1px solid rgba(43, 58, 70, 0.55);
  background: transparent;
  color: inherit;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  cursor: pointer;
}

.pkg-api-row:last-child {
  border-bottom: 0;
}

.pkg-api-row:hover {
  background: rgba(255, 255, 255, 0.03);
}

.pkg-api-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.pkg-api-desc {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.notes-title {
  margin: 0 0 10px;
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--muted);
}

.notes-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.55;
}

.mono-accent {
  font-family: ui-monospace, monospace;
  color: var(--accent);
}

.mono-muted {
  font-family: ui-monospace, monospace;
  color: var(--muted);
}

.req-yes {
  color: #f87171;
  font-weight: 600;
}
</style>
