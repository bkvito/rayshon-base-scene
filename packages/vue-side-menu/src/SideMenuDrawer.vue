<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import type { ScrollToSectionOptions, SideMenuDrawerExpose } from './types';

const props = withDefaults(
  defineProps<{
    open?: boolean;
    title?: string;
    logoSrc?: string;
    logoAlt?: string;
    toggleLabel?: string;
    toggleOpenAriaLabel?: string;
    toggleCloseAriaLabel?: string;
    compact?: boolean;
    showToggle?: boolean;
    scrollWrapId?: string;
  }>(),
  {
    open: true,
    title: '',
    logoSrc: '',
    logoAlt: '',
    toggleLabel: '菜单',
    toggleOpenAriaLabel: '展开菜单',
    toggleCloseAriaLabel: '收起菜单',
    compact: false,
    showToggle: true,
  },
);

const emit = defineEmits<{
  'update:open': [open: boolean];
  toggle: [open: boolean];
}>();

const scrollWrapRef = ref<HTMLElement | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

function handleToggle() {
  const next = !props.open;
  emit('update:open', next);
  emit('toggle', next);
}

function findSectionElement(
  wrap: HTMLElement,
  key: string,
): HTMLElement | null {
  const sections = wrap.querySelectorAll<HTMLElement>('[data-menu-section]');
  for (let i = 0; i < sections.length; i += 1) {
    if (sections[i].getAttribute('data-menu-section') === key) {
      return sections[i];
    }
  }
  const byClass = wrap.getElementsByClassName(key);
  return (byClass?.[0] as HTMLElement | undefined) ?? null;
}

function scrollToSection(
  key: string,
  options: ScrollToSectionOptions = {},
): boolean {
  const wrap = scrollWrapRef.value;
  if (!wrap || !key) return false;

  const target = findSectionElement(wrap, key);
  if (!target) return false;

  const { behavior = 'auto', highlight = true } = options;
  const wrapTop = wrap.getBoundingClientRect().top;
  const targetTop = target.getBoundingClientRect().top;
  const nextScrollTop = Math.max(0, targetTop - wrapTop + wrap.scrollTop);

  if (behavior !== 'auto' && typeof wrap.scroll === 'function') {
    wrap.scroll({ top: nextScrollTop, behavior });
  } else {
    wrap.scrollTop = nextScrollTop;
  }

  if (highlight) {
    target.classList.remove('rsm-flicker', 'flicker');
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => {
      target.classList.add('rsm-flicker', 'flicker');
      highlightTimer = null;
    }, 0);
  }

  return true;
}

function scrollToTop() {
  if (scrollWrapRef.value) {
    scrollWrapRef.value.scrollTop = 0;
  }
}

function getScrollContainer(): HTMLElement | null {
  return scrollWrapRef.value;
}

onUnmounted(() => {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
});

defineExpose<SideMenuDrawerExpose>({
  scrollToSection,
  scrollToTop,
  getScrollContainer,
});
</script>

<template>
  <aside
    class="rsm-drawer"
    :class="{
      'rsm-drawer--folded': !open,
      'rsm-drawer--compact': compact,
    }"
  >
    <div class="rsm-panel">
      <header
        v-if="$slots.header || logoSrc || title"
        class="rsm-header header-bg"
      >
        <slot name="header">
          <img v-if="logoSrc" class="rsm-logo" :src="logoSrc" :alt="logoAlt" />
          <span v-else class="rsm-header-title">{{ title }}</span>
        </slot>
      </header>
      <div
        :id="scrollWrapId"
        ref="scrollWrapRef"
        class="rsm-body menu-bar-wrap"
      >
        <slot />
      </div>
    </div>

    <button
      v-if="showToggle"
      type="button"
      class="rsm-toggle"
      :class="{ 'rsm-toggle--folded': !open, fold: !open }"
      :aria-expanded="open"
      :aria-label="open ? toggleCloseAriaLabel : toggleOpenAriaLabel"
      @click="handleToggle"
    >
      <slot name="toggle" :open="open">
        <span class="rsm-toggle__icon" aria-hidden="true">
          <svg
            v-if="open"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            stroke-width="2.6"
            stroke-linecap="round"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
          <svg
            v-else
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
          >
            <line x1="4" y1="7" x2="20" y2="7" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="17" x2="20" y2="17" />
          </svg>
        </span>
        <span v-show="!open && toggleLabel" class="rsm-toggle__label">{{
          toggleLabel
        }}</span>
      </slot>
    </button>

    <div
      v-if="$slots['rail-top']"
      class="rsm-rail-top"
      :class="{ 'rsm-rail--folded': !open, fold: !open }"
    >
      <slot name="rail-top" :open="open" />
    </div>

    <div
      v-if="$slots['rail-bottom']"
      class="rsm-rail-bottom"
      :class="{ 'rsm-rail--folded': !open, fold: !open }"
    >
      <slot name="rail-bottom" :open="open" />
    </div>

    <slot name="floating" :open="open" />
  </aside>
</template>

<style scoped>
.rsm-drawer {
  position: relative;
  width: var(--rsm-width, 300px);
  min-width: var(--rsm-min-width, 210px);
  height: var(--rsm-height, 100%);
  box-sizing: border-box;
  color: var(--rsm-color, #ffffff);
  font-family: inherit;
  border-radius: var(--rsm-radius, 10px);
  transition: var(--rsm-transition, all 0.4s linear);
}

.rsm-drawer--folded {
  transform: translateX(var(--rsm-folded-offset, calc(100% + 8px)));
}

.rsm-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}

.rsm-header {
  flex-shrink: 0;
  width: 100%;
  height: var(--rsm-header-height, 66px);
  box-sizing: border-box;
  border: 1px solid var(--rsm-border-color, rgba(148, 219, 255, 0.2));
  border-radius: 4px 4px 0 0;
  background: var(--rsm-bg, rgba(6, 45, 112, 0.6));
  display: flex;
  align-items: center;
  justify-content: center;
  transition: var(--rsm-transition, all 0.4s linear);
}

.rsm-logo {
  max-width: 85%;
  max-height: 75%;
  object-fit: contain;
}

.rsm-header-title {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 1px;
  color: var(--rsm-color, #ffffff);
}

.rsm-body {
  flex: 1;
  min-height: 0;
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--rsm-border-color, rgba(148, 219, 255, 0.2));
  border-top: 0;
  border-radius: 0 0 4px 4px;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--rsm-bg, rgba(6, 45, 112, 0.6));
  transition: var(--rsm-transition, all 0.4s linear);
}

.rsm-toggle {
  position: absolute;
  top: 0;
  right: calc(100% + var(--rsm-rail-gap, 8px));
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid rgba(110, 200, 255, 0.65);
  border-radius: 6px;
  background: var(
    --rsm-toggle-bg,
    linear-gradient(180deg, #2185ff 0%, #0d5bd9 100%)
  );
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 10;
  transition: var(--rsm-transition, all 0.4s linear);
}

.rsm-toggle:hover {
  filter: brightness(1.08);
}

.rsm-toggle:focus-visible {
  outline: 2px solid #00ffff;
  outline-offset: 2px;
}

.rsm-toggle--folded {
  right: calc(100% + var(--rsm-rail-folded-gap, 16px));
}

.rsm-toggle__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.rsm-toggle__label {
  position: absolute;
  right: 46px;
  white-space: nowrap;
  font-size: 16px;
  font-weight: 700;
  color: var(--rsm-color, #ffffff);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);
}

.rsm-rail-top {
  position: absolute;
  top: var(--rsm-rail-top-offset, 46px);
  right: calc(100% + var(--rsm-rail-gap, 8px));
  z-index: 9;
  transition: var(--rsm-transition, all 0.4s linear);
}

.rsm-rail-bottom {
  position: absolute;
  bottom: var(--rsm-rail-bottom-offset, 20px);
  right: calc(100% + var(--rsm-rail-gap, 8px));
  z-index: 9;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  transition: var(--rsm-transition, all 0.4s linear);
}

.rsm-rail--folded {
  right: calc(100% + var(--rsm-rail-folded-gap, 16px));
}
</style>
