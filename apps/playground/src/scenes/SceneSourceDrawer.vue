<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { HighlighterCore } from 'shiki/core'
import type { SceneEntry, SceneSourceFile } from './sceneCatalog'

const props = defineProps<{
  open: boolean
  scene: SceneEntry
}>()

const emit = defineEmits<{
  close: []
}>()

const SHIKI_THEME = 'github-dark-default'

interface HighlightedCacheEntry {
  raw: string
  html: string
  lineCount: number
}

// 模块级单例：仅在首次打开源码抽屉时初始化 Shiki，避免首屏加载开销
let highlighterPromise: Promise<HighlighterCore> | null = null
const renderCache = new Map<string, HighlightedCacheEntry>()

async function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, theme, vueLang, tsLang] =
        await Promise.all([
          import('shiki/core'),
          import('shiki/engine/javascript'),
          import('shiki/themes/github-dark-default.mjs'),
          import('shiki/langs/vue.mjs'),
          import('shiki/langs/typescript.mjs'),
        ])
      return createHighlighterCore({
        themes: [theme.default],
        langs: [vueLang.default, tsLang.default],
        engine: createJavaScriptRegexEngine(),
      })
    })()
  }
  return highlighterPromise
}

const activeFileIndex = ref(0)
const isWide = ref(false)
const loading = ref(false)
const loadError = ref('')
const rawCode = ref('')
const highlightedHtml = ref('')
const lineCount = ref(0)
const copied = ref(false)

let copyTimer: number | null = null
let loadSeq = 0

const activeFile = computed<SceneSourceFile | undefined>(
  () => props.scene.sourceFiles[activeFileIndex.value] ?? props.scene.sourceFiles[0],
)

async function loadAndHighlight(file: SceneSourceFile | undefined) {
  if (!file) {
    rawCode.value = ''
    highlightedHtml.value = ''
    lineCount.value = 0
    return
  }

  const cacheKey = `${props.scene.id}::${file.path}`
  const cached = renderCache.get(cacheKey)
  if (cached) {
    rawCode.value = cached.raw
    highlightedHtml.value = cached.html
    lineCount.value = cached.lineCount
    loadError.value = ''
    loading.value = false
    return
  }

  const seq = ++loadSeq
  loading.value = true
  loadError.value = ''

  try {
    const [mod, highlighter] = await Promise.all([file.load(), getHighlighter()])
    if (seq !== loadSeq) return
    const raw = mod.default.replace(/\r\n/g, '\n')
    const html = highlighter.codeToHtml(raw, {
      lang: file.lang,
      theme: SHIKI_THEME,
    })
    const count = raw.split('\n').length
    const entry: HighlightedCacheEntry = { raw, html, lineCount: count }
    renderCache.set(cacheKey, entry)
    rawCode.value = raw
    highlightedHtml.value = html
    lineCount.value = count
  } catch (err) {
    if (seq !== loadSeq) return
    loadError.value = err instanceof Error ? err.message : String(err)
  } finally {
    if (seq === loadSeq) {
      loading.value = false
    }
  }
}

async function copyCode() {
  if (!rawCode.value) return
  try {
    await navigator.clipboard.writeText(rawCode.value)
    copied.value = true
    if (copyTimer !== null) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copied.value = false
      copyTimer = null
    }, 1800)
  } catch {
    // 非 HTTPS / 剪贴板受限时降级用临时 textarea 复制
    const textarea = document.createElement('textarea')
    textarea.value = rawCode.value
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    copied.value = true
    if (copyTimer !== null) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copied.value = false
      copyTimer = null
    }, 1800)
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) {
    emit('close')
  }
}

watch(
  () => props.scene.id,
  () => {
    activeFileIndex.value = 0
    copied.value = false
  },
)

watch(
  [() => props.open, () => props.scene.id, activeFile],
  ([isOpen, , file]) => {
    if (isOpen) {
      void loadAndHighlight(file)
    }
  },
  { immediate: true },
)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      window.addEventListener('keydown', onKeydown)
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if (copyTimer !== null) window.clearTimeout(copyTimer)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="source-drawer">
      <div
        v-if="open"
        class="source-drawer-backdrop"
        role="dialog"
        aria-modal="true"
        :aria-label="`${scene.label} 完整示例代码`"
        @click.self="emit('close')"
      >
        <aside class="source-drawer-panel" :class="{ 'is-wide': isWide }">
          <header class="drawer-header">
            <div class="drawer-title-group">
              <span class="drawer-badge">&lt;/&gt; 完整源码</span>
              <h2>{{ scene.label }}</h2>
              <span class="file-count-chip">{{ scene.sourceFiles.length }} 个文件</span>
            </div>

            <div class="drawer-actions">
              <button
                type="button"
                class="drawer-btn"
                :title="isWide ? '恢复标准宽度' : '加宽代码视口'"
                @click="isWide = !isWide"
              >
                {{ isWide ? '标准宽度' : '加宽视图' }}
              </button>
              <button
                type="button"
                class="drawer-btn drawer-btn-primary"
                :disabled="!rawCode || loading"
                @click="copyCode"
              >
                {{ copied ? '已复制 ✓' : '复制代码' }}
              </button>
              <button
                type="button"
                class="drawer-btn drawer-close-btn"
                aria-label="关闭源码抽屉"
                @click="emit('close')"
              >
                ✕
              </button>
            </div>
          </header>

          <div class="drawer-tabs-bar">
            <div class="file-tabs" role="tablist" aria-label="示例源码文件">
              <button
                v-for="(file, idx) in scene.sourceFiles"
                :key="file.path"
                type="button"
                role="tab"
                class="file-tab"
                :class="{ 'is-active': idx === activeFileIndex }"
                :aria-selected="idx === activeFileIndex"
                @click="activeFileIndex = idx"
              >
                {{ file.name }}
              </button>
            </div>
            <span v-if="activeFile" class="file-path-hint" :title="activeFile.path">
              {{ activeFile.path }}
            </span>
          </div>

          <div class="drawer-body">
            <div v-if="loading" class="drawer-state">正在加载并高亮源码...</div>
            <div v-else-if="loadError" class="drawer-state is-error">
              源码加载失败：{{ loadError }}
            </div>
            <div v-else class="shiki-code-host" v-html="highlightedHtml" />
          </div>

          <footer class="drawer-footer">
            <span>{{ activeFile?.path ?? '' }}</span>
            <span>
              {{ activeFile?.lang.toUpperCase() ?? '' }} · {{ lineCount }} 行 · Esc 关闭
            </span>
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.source-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  justify-content: flex-end;
  background: rgba(6, 11, 17, 0.56);
  backdrop-filter: blur(2px);
}

.source-drawer-panel {
  width: min(780px, 94vw);
  max-width: 100vw;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #0d141d;
  border-left: 1px solid var(--border);
  box-shadow: -16px 0 40px rgba(0, 0, 0, 0.45);
  transition: width 0.2s ease;
}

.source-drawer-panel.is-wide {
  width: min(1160px, 96vw);
}

.drawer-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 14px 18px;
  background: #141e29;
  border-bottom: 1px solid var(--border);
}

.drawer-title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.drawer-title-group h2 {
  margin: 0;
  font-size: 15px;
  font-family: ui-monospace, monospace;
  color: #e9f1f5;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.drawer-badge {
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(144, 225, 203, 0.12);
  border: 1px solid rgba(144, 225, 203, 0.35);
  color: var(--accent);
  font-size: 11px;
  font-family: ui-monospace, monospace;
  white-space: nowrap;
}

.file-count-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: #101720;
  border: 1px solid var(--border);
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.drawer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.drawer-btn {
  padding: 5px 11px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #dce7ee;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.drawer-btn:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}

.drawer-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.drawer-btn-primary {
  border-color: rgba(144, 225, 203, 0.45);
  color: var(--accent);
}

.drawer-close-btn {
  padding: 5px 9px;
  font-size: 13px;
}

.drawer-tabs-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 18px 0;
  background: #101720;
  border-bottom: 1px solid var(--border);
}

.file-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
}

.file-tab {
  padding: 7px 12px;
  border: 1px solid transparent;
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  font-family: ui-monospace, monospace;
  cursor: pointer;
  white-space: nowrap;
}

.file-tab:hover {
  color: #e9f1f5;
}

.file-tab.is-active {
  background: #0d1117;
  border-color: var(--border);
  color: var(--accent);
  position: relative;
  top: 1px;
}

.file-path-hint {
  color: var(--muted);
  font-size: 11px;
  font-family: ui-monospace, monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-bottom: 6px;
}

.drawer-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: #0d1117;
}

.drawer-state {
  padding: 28px 20px;
  color: var(--muted);
  font-size: 13px;
}

.drawer-state.is-error {
  color: #ff8b8b;
}

.shiki-code-host {
  min-height: 100%;
}

.shiki-code-host :deep(pre.shiki) {
  margin: 0;
  padding: 16px 0;
  min-height: 100%;
  background: #0d1117 !important;
  font-size: 12.5px;
  line-height: 1.62;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  overflow-x: auto;
  counter-reset: shiki-line;
}

.shiki-code-host :deep(pre.shiki code) {
  display: grid;
  min-width: max-content;
}

.shiki-code-host :deep(pre.shiki .line) {
  padding: 0 20px 0 0;
  min-height: 1.62em;
}

.shiki-code-host :deep(pre.shiki .line::before) {
  counter-increment: shiki-line;
  content: counter(shiki-line);
  display: inline-block;
  width: 3.4em;
  margin-right: 16px;
  padding-right: 10px;
  text-align: right;
  color: #536475;
  border-right: 1px solid #1f2b36;
  user-select: none;
}

.drawer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 18px;
  background: #141e29;
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: 11px;
  font-family: ui-monospace, monospace;
}

.source-drawer-enter-active,
.source-drawer-leave-active {
  transition: opacity 0.2s ease;
}

.source-drawer-enter-active .source-drawer-panel,
.source-drawer-leave-active .source-drawer-panel {
  transition: transform 0.22s ease;
}

.source-drawer-enter-from,
.source-drawer-leave-to {
  opacity: 0;
}

.source-drawer-enter-from .source-drawer-panel,
.source-drawer-leave-to .source-drawer-panel {
  transform: translateX(100%);
}
</style>
