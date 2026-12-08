<script setup lang="ts">
import type { SideMenuProductItem } from './types';

const props = withDefaults(
  defineProps<{
    items: SideMenuProductItem[];
    modelValue?: string | string[];
    multiple?: boolean;
    allowClear?: boolean;
    columns?: number;
  }>(),
  {
    modelValue: '',
    multiple: false,
    allowClear: true,
    columns: 2,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]];
  select: [key: string, item: SideMenuProductItem, selected: boolean];
}>();

function isSelected(key: string): boolean {
  if (props.multiple) {
    return Array.isArray(props.modelValue) && props.modelValue.includes(key);
  }
  return props.modelValue === key;
}

function handleClick(item: SideMenuProductItem) {
  if (item.disabled) return;

  if (props.multiple) {
    const current = Array.isArray(props.modelValue) ? props.modelValue : [];
    const exists = current.includes(item.key);
    const next = exists
      ? current.filter((k) => k !== item.key)
      : [...current, item.key];
    emit('update:modelValue', next);
    emit('select', item.key, item, !exists);
    return;
  }

  const currentlySelected = props.modelValue === item.key;
  if (currentlySelected && !props.allowClear) {
    emit('select', item.key, item, true);
    return;
  }
  const next = currentlySelected ? '' : item.key;
  emit('update:modelValue', next);
  emit('select', item.key, item, !currentlySelected);
}
</script>

<template>
  <div
    class="rsm-product-grid"
    :style="{
      gridTemplateColumns: `repeat(${Math.max(1, columns)}, minmax(0, 1fr))`,
    }"
  >
    <button
      v-for="item in items"
      :key="item.key"
      type="button"
      class="rsm-product-btn"
      :class="{
        'is-selected': isSelected(item.key),
        'is-disabled': item.disabled,
      }"
      :disabled="item.disabled"
      :aria-pressed="isSelected(item.key)"
      :title="item.title || item.label"
      @click="handleClick(item)"
    >
      <span class="rsm-product-btn__label">{{ item.label }}</span>
      <span v-if="item.badge" class="rsm-product-btn__badge">{{
        item.badge
      }}</span>
    </button>
  </div>
</template>

<style scoped>
.rsm-product-grid {
  display: grid;
  gap: 8px 10px;
  padding: 10px 12px;
  box-sizing: border-box;
}

.rsm-product-btn {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 4px 8px;
  border-radius: 4px;
  border: 1px solid var(--rsm-btn-border, rgba(64, 158, 255, 0.72));
  background: var(--rsm-btn-bg, rgba(16, 61, 134, 0.55));
  color: var(--rsm-color, #ffffff);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.25;
  cursor: pointer;
  transition: all 0.18s ease;
}

.rsm-product-btn:not(:disabled):hover {
  border-color: var(--rsm-btn-hover-border, #55c4ff);
  background: var(--rsm-btn-hover-bg, rgba(28, 92, 188, 0.78));
}

.rsm-product-btn.is-selected {
  border-color: var(--rsm-btn-active-border, #00e5ff);
  background: var(--rsm-btn-active-bg, rgba(24, 128, 245, 0.88));
  box-shadow: inset 0 0 10px rgba(0, 229, 255, 0.45);
  font-weight: 600;
}

.rsm-product-btn.is-disabled,
.rsm-product-btn:disabled {
  background: var(--rsm-btn-disabled-bg, #4f606f);
  border-color: transparent;
  color: var(--rsm-btn-disabled-color, #cccccc);
  cursor: not-allowed;
}

.rsm-product-btn:focus-visible {
  outline: 2px solid #00ffff;
  outline-offset: 1px;
}

.rsm-product-btn__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rsm-product-btn__badge {
  position: absolute;
  top: -7px;
  right: -4px;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--rsm-badge-bg, #e63939);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  pointer-events: none;
}
</style>
