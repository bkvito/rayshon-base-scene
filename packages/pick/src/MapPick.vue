<script setup lang="ts">
import { toRef, watch, computed } from 'vue';
import { useMapPick } from './useMapPick';
import type { MapPickOptions, PickResult } from './types';
/** options 仅描述目标和数据查询，组件不读取任何项目单例。 */
const props = withDefaults(
  defineProps<{ active?: boolean; options?: MapPickOptions; panelClass?: string }>(),
  { active: true },
);
const emit = defineEmits<{
  result: [value: PickResult | null];
  error: [error: unknown];
}>();
const { result, position, pinned, loading } = useMapPick(
  () => props.options,
  toRef(props, 'active'),
  (error) => emit('error', error),
);
watch(result, (value) => emit('result', value));
// 浮层相对视口定位；靠右/下半屏时反向展开，减少超出地图可视区域的情况。
const placement = computed(() => ({
  left: `${position.value?.x ?? 0}px`,
  top: `${position.value?.y ?? 0}px`,
  transform: `translate(${(position.value?.x ?? 0) > (typeof window === 'undefined' ? 0 : window.innerWidth / 2) ? 'calc(-100% - 12px)' : '12px'}, ${(position.value?.y ?? 0) > (typeof window === 'undefined' ? 0 : window.innerHeight / 2) ? 'calc(-100% - 12px)' : '12px'})`,
}));
defineSlots<{
  default(props: {
    result: PickResult;
    pinned: boolean;
    loading: boolean;
  }): unknown;
}>();
</script>
<template>
  <!-- position 是视口 CSS 像素；挂到 body 避免祖先 transform 改变 fixed 定位基准。 -->
  <Teleport to="body">
    <div
      v-if="active && position && result?.rows.length"
      class="map-pick"
      :class="panelClass"
      :style="placement"
      role="status"
    >
      <slot :result="result" :pinned="pinned" :loading="loading">
        <div v-if="result.title" class="map-pick__title">
          {{ result.title }}
        </div>
        <div
          v-for="(row, index) in result.rows"
          :key="row.id ?? index"
          class="map-pick__row"
        >
          <span>{{ row.label }}</span
          ><span>{{ row.value }}{{ row.unit }}</span>
        </div>
        <small v-if="pinned">已固定，再次点击地图取消</small>
      </slot>
    </div>
  </Teleport>
</template>
<style scoped>
.map-pick {
  position: fixed;
  z-index: 1000;
  pointer-events: none;
  max-width: min(360px, 90vw);
  min-width: var(--map-pick-min-width, auto);
  padding: var(--map-pick-padding, 10px);
  color: #fff;
  background: var(--map-pick-background, rgba(8, 30, 69, 0.92));
  border: 1px solid #349ddd;
  border-radius: 4px;
  font-size: var(--map-pick-font-size, 13px);
  line-height: var(--map-pick-line-height, inherit);
}
.map-pick__title {
  color: #ffdf53;
  margin-bottom: var(--map-pick-title-margin, 6px);
  font-weight: var(--map-pick-title-weight, inherit);
}
.map-pick__row {
  display: flex;
  gap: 16px;
  justify-content: space-between;
  overflow-wrap: anywhere;
}
</style>
