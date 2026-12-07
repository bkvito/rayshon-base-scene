<script setup lang="ts">
import type { SideMenuNavItem } from './types';

const props = withDefaults(
  defineProps<{
    items: SideMenuNavItem[];
    activeKey?: string;
    allowDeselect?: boolean;
  }>(),
  {
    activeKey: '',
    allowDeselect: true,
  },
);

const emit = defineEmits<{
  select: [key: string, item: SideMenuNavItem];
  'update:activeKey': [key: string];
}>();

function handleClick(item: SideMenuNavItem) {
  if (item.disabled) return;
  const nextKey =
    props.activeKey === item.key && props.allowDeselect ? '' : item.key;
  emit('update:activeKey', nextKey);
  emit('select', item.key, item);
}
</script>

<template>
  <ul class="rsm-quick-nav" role="list">
    <li
      v-for="item in items"
      :key="item.key"
      class="rsm-quick-nav__item"
      :class="{
        active: activeKey === item.key,
        'is-active': activeKey === item.key,
        'is-disabled': item.disabled,
      }"
    >
      <button
        type="button"
        class="rsm-quick-nav__btn"
        :disabled="item.disabled"
        :aria-pressed="activeKey === item.key"
        @click="handleClick(item)"
      >
        <span class="rsm-quick-nav__label">
          <slot name="label" :item="item" :active="activeKey === item.key">{{
            item.label
          }}</slot>
        </span>
        <span class="rsm-quick-nav__icon">
          <slot name="icon" :item="item" :active="activeKey === item.key">
            <img
              v-if="item.icon"
              :src="item.icon"
              :alt="item.label"
              :style="
                item.iconSize
                  ? {
                      width: `${item.iconSize}px`,
                      height: `${item.iconSize}px`,
                    }
                  : undefined
              "
            />
            <span v-else class="rsm-quick-nav__fallback">{{
              item.label.slice(0, 1)
            }}</span>
          </slot>
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.rsm-quick-nav {
  list-style: none;
  margin: 0;
  padding: 0;
  width: max-content;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}

.rsm-quick-nav__item {
  display: flex;
  justify-content: flex-end;
}

.rsm-quick-nav__btn {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-family: inherit;
}

.rsm-quick-nav__btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rsm-quick-nav__btn:focus-visible .rsm-quick-nav__icon {
  outline: 2px solid #00ffff;
  outline-offset: 2px;
}

.rsm-quick-nav__label {
  height: 28px;
  padding: 0 8px;
  font-size: 16px;
  font-weight: 500;
  line-height: 28px;
  white-space: nowrap;
  color: var(--rsm-color, #ffffff);
  border-radius: 10px 0 0 10px;
  background: var(--rsm-nav-label-bg, rgba(0, 11, 36, 0.38));
  backdrop-filter: blur(4px);
  transition: background 0.2s ease;
}

.rsm-quick-nav__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  box-sizing: border-box;
  color: #ffffff;
  background: var(--rsm-nav-icon-bg, rgba(8, 30, 69, 0.6));
  border: 1px solid var(--rsm-nav-icon-border, rgba(148, 219, 255, 0.4));
  border-radius: 5px;
  backdrop-filter: blur(10px);
  box-shadow: inset 0 0 10px 0 rgba(41, 82, 163, 0.87);
  transition: all 0.2s ease;
}

.rsm-quick-nav__icon img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.rsm-quick-nav__fallback {
  font-size: 14px;
  font-weight: 600;
}

.rsm-quick-nav__item:not(.is-disabled):hover .rsm-quick-nav__label,
.rsm-quick-nav__item.is-active .rsm-quick-nav__label {
  font-weight: 600;
  background: var(--rsm-nav-label-active-bg, rgba(0, 11, 36, 0.6));
}

.rsm-quick-nav__item:not(.is-disabled):hover .rsm-quick-nav__icon,
.rsm-quick-nav__item.is-active .rsm-quick-nav__icon {
  background: var(--rsm-nav-active-bg, #2a56ae);
  border-color: rgba(148, 219, 255, 0.6);
  box-shadow:
    0 0 10px 0 var(--rsm-nav-glow-color, rgba(0, 255, 255, 0.6)),
    inset 0 0 10px 0 var(--rsm-nav-glow-inset, #00ffff);
}
</style>
