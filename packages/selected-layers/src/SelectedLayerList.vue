<script setup lang="ts">
import { computed } from 'vue';
import LayerIcon from './LayerIcon.vue';
import { formatLayerTime } from './formatTime';
import type { SelectedLayerItem, SelectedLayerMap } from './types';

// props 是宿主的展示输入；组件通过事件请求更新，绝不直接修改图层对象。
const props = withDefaults(
  defineProps<{
    items: SelectedLayerMap;
    emptyText?: string;
    formatTime?: (item: SelectedLayerItem) => string;
  }>(),
  { emptyText: '当前无选择的产品！', formatTime: formatLayerTime },
);
const emit = defineEmits<{
  toggle: [key: string];
  remove: [key: string];
}>();
// rows 同时派生展示过滤和时刻文本，隐藏项仍留在宿主以便批量清理。
const rows = computed(() =>
  Object.entries(props.items)
    .filter(([, item]) => item.display !== false)
    .map(([key, item]) => ({ key, item, time: props.formatTime(item) })),
);
</script>

<template>
  <section class="rsl-content">
    <ul v-if="rows.length" class="rsl-list">
      <li
        v-for="{ key, item, time } in rows"
        :key="key"
        class="rsl-row"
        :class="{ 'rsl-off': !item.checked }"
      >
        <button
          type="button"
          class="rsl-button"
          :aria-label="`${item.checked ? '隐藏' : '显示'}${item.label || '图层'}`"
          :aria-pressed="!!item.checked"
          @click="emit('toggle', key)"
        >
          <LayerIcon :name="item.checked ? 'eye' : 'hidden'" />
        </button>
        <div
          class="rsl-product"
          :title="`${item.label || ''}-${item.group || ''}`"
        >
          <span class="rsl-label">{{ item.label }}</span>
          <small class="rsl-group">{{ item.group }}</small>
        </div>
        <span
          class="rsl-time"
          :class="{ 'rsl-range': item.timeRange }"
          :title="time"
          >{{ time }}</span
        >
        <button
          type="button"
          class="rsl-button"
          :aria-label="`删除${item.label || '图层'}`"
          @click="emit('remove', key)"
        >
          <LayerIcon name="delete" />
        </button>
      </li>
    </ul>
    <div v-else class="rsl-empty">{{ emptyText }}</div>
  </section>
</template>

<style scoped>
.rsl-content {
  max-height: var(--rsl-max-height, 400px);
  overflow: auto;
  color: var(--rsl-color, #fff);
  font-family: inherit;
  font-size: 14px;
}
.rsl-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.rsl-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  margin-bottom: 4px;
  background: linear-gradient(270deg, transparent, rgba(23, 68, 130, 0.3));
}
.rsl-row:last-child {
  margin-bottom: 0;
}
.rsl-off {
  color: rgba(255, 255, 255, 0.45);
  background: linear-gradient(270deg, transparent, rgba(0, 0, 0, 0.3));
}
.rsl-product {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}
.rsl-label {
  font-size: 16px;
  font-weight: bold;
  flex: 1;
}
.rsl-group {
  width: 46%;
  font-size: 12px;
}
.rsl-label,
.rsl-group {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rsl-time {
  width: 60px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
}
.rsl-range {
  width: 105px;
}
.rsl-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 4px;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.rsl-button:hover {
  color: var(--rsl-hover-color, #ffda74);
}
.rsl-button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 1px;
}
.rsl-empty {
  line-height: 50px;
  text-align: center;
}
</style>
