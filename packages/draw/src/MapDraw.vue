<script setup lang="ts">
import { shallowRef, watch, onScopeDispose } from 'vue';
import type { DrawFactory, DrawAdapter, DrawMode } from './types';
/** factory 在实际启用时创建绘制资源，避免工具栏挂载就占用地图事件。 */
const props = defineProps<{ factory?: DrawFactory }>();
const active = defineModel<boolean>('active', { default: true });
const emit = defineEmits<{
  error: [error: unknown];
  clear: [];
  change: [mode: DrawMode];
}>();
const mode = shallowRef<DrawMode>('line');
const color = shallowRef('#ee0230');
const size = shallowRef(6);
const modes: { value: DrawMode; label: string }[] = [
  { value: 'move', label: '移动' },
  { value: 'rect', label: '矩形' },
  { value: 'ellipse', label: '椭圆' },
  { value: 'line', label: '画笔' },
];
let adapter: DrawAdapter | undefined;
function release() {
  const current = adapter;
  adapter = undefined;
  try {
    current?.dispose();
  } catch (error) {
    emit('error', error);
  }
}
function apply() {
  try {
    adapter?.setTool(mode.value, { color: color.value, size: size.value });
  } catch (error) {
    release();
    emit('error', error);
    active.value = false;
  }
}
watch(
  [active, () => props.factory],
  ([enabled, factory]) => {
    release();
    if (!enabled || !factory) return;
    try {
      adapter = factory();
      apply();
    } catch (error) {
      release();
      emit('error', error);
      active.value = false;
    }
  },
  { immediate: true, flush: 'post' },
);
watch([mode, color, size], () => {
  apply();
  emit('change', mode.value);
});
function clear() {
  try {
    adapter?.clear();
    apply();
    emit('clear');
  } catch (error) {
    emit('error', error);
  }
}
onScopeDispose(release);
</script>
<template>
  <div v-if="active" class="map-draw" role="group" aria-label="绘制工具">
    <span>绘制工具</span>
    <button
      v-for="item in modes"
      :key="item.value"
      type="button"
      :disabled="!factory"
      :aria-pressed="mode === item.value"
      @click="mode = item.value"
    >
      {{ item.label }}
    </button>
    <label
      >颜色
      <input
        v-model="color"
        type="color"
        :disabled="!factory || mode === 'move'"
    /></label>
    <label
      >粗细
      <select v-model="size" :disabled="!factory || mode === 'move'">
        <option v-for="value in [2, 4, 6, 10, 14]" :key="value" :value="value">
          {{ value }}
        </option>
      </select></label
    >
    <button type="button" :disabled="!factory" @click="clear">清空</button>
    <button type="button" @click="active = false">退出</button>
    <span v-if="!factory" role="status">尚未连接地图</span>
  </div>
</template>
<style scoped>
.map-draw {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px;
  color: #fff;
  background: var(--map-draw-background, rgba(8, 30, 69, 0.95));
  border: 1px solid #349ddd;
  border-radius: 4px;
  pointer-events: auto;
}
.map-draw button,
.map-draw select {
  color: inherit;
  background: #173953;
  border: 1px solid #54738d;
  border-radius: 3px;
  padding: 4px 8px;
  cursor: pointer;
}
.map-draw button[aria-pressed='true'] {
  color: #ffdf53;
  border-color: #ffdf53;
}
.map-draw label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.map-draw input {
  width: 28px;
  height: 24px;
  padding: 0;
  border: 0;
}
.map-draw :disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
