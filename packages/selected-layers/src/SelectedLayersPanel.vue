<script setup lang="ts">
import LayerIcon from './LayerIcon.vue';
import SelectedLayerList from './SelectedLayerList.vue';
import type { SelectedLayerItem, SelectedLayerMap } from './types';

// visible 只控制面板，不销毁宿主图层；关闭和清空作为两个独立事件。
withDefaults(
  defineProps<{
    items: SelectedLayerMap;
    visible?: boolean;
    title?: string;
    emptyText?: string;
    formatTime?: (item: SelectedLayerItem) => string;
  }>(),
  { visible: true, title: '已选图层' },
);
const emit = defineEmits<{
  toggle: [key: string];
  remove: [key: string];
  clear: [];
  close: [];
  'update:visible': [visible: boolean];
}>();
function close() {
  emit('update:visible', false);
  emit('close');
}
</script>

<template>
  <section v-show="visible" class="rsl-panel" :aria-label="title">
    <header class="rsl-header">
      <span class="rsl-title">{{ title }}</span>
      <button
        type="button"
        class="rsl-action"
        aria-label="清空图层"
        title="清空"
        @click="emit('clear')"
      >
        <LayerIcon name="delete" />
      </button>
      <button
        type="button"
        class="rsl-action"
        aria-label="关闭面板"
        title="关闭"
        @click="close"
      >
        <LayerIcon name="close" />
      </button>
    </header>
    <div class="rsl-body">
      <SelectedLayerList
        :items="items"
        :empty-text="emptyText"
        :format-time="formatTime"
        @toggle="emit('toggle', $event)"
        @remove="emit('remove', $event)"
      />
    </div>
  </section>
</template>

<style scoped>
.rsl-panel {
  width: var(--rsl-width, 320px);
  max-width: 100%;
  box-sizing: border-box;
  color: var(--rsl-color, #fff);
  background: var(--rsl-background, rgba(8, 30, 69, 0.95));
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 6px;
  overflow: hidden;
  font-family: inherit;
}
.rsl-header {
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 8px;
  background: var(--rsl-header-background, linear-gradient(90deg, #008bff, transparent));
}
.rsl-title {
  flex: 1;
  font-size: 18px;
}
.rsl-title::before {
  content: '◆';
  margin-right: 8px;
}
.rsl-action {
  display: inline-flex;
  background: transparent;
  border: 0;
  color: inherit;
  padding: 4px;
  cursor: pointer;
}
.rsl-action:hover {
  color: var(--rsl-hover-color, #ffda74);
}
.rsl-action:focus-visible {
  outline: 2px solid currentColor;
}
.rsl-body {
  padding: 12px 10px;
}
</style>
