<script setup lang="ts">
import { computed } from 'vue';
import ColorLegend from './ColorLegend.vue';
import { resolveLegends } from './legend';
import type {
  LegendData,
  LegendSelection,
  LegendPosition,
  LegendToggle,
  LegendFormatter,
} from './types';
// data 为产品选择清单，colorData 为色表目录；二者更新均会重新派生列表。
const props = withDefaults(
  defineProps<{
    data?: readonly LegendSelection[];
    colorData?: Record<string, LegendData>;
    cross?: boolean;
    position?: LegendPosition;
    fontColor?: string;
    fontSize?: number;
    gradient?: boolean;
    interactive?: boolean;
    formatLabel?: LegendFormatter;
  }>(),
  {
    data: () => [],
    colorData: () => ({}),
    cross: false,
    position: 'right',
    fontColor: '#000',
    fontSize: 14,
    gradient: false,
    interactive: true,
  },
);
const emit = defineEmits<{
  toggle: [change: LegendToggle];
  'update:colorData': [colors: Record<string, LegendData>];
}>();
// key 指向宿主目录中的原始色表，仅合并色块状态，不写回选择项派生的 group 等信息。
function updateColor(key: string | undefined, data: LegendData) {
  if (!key || !props.colorData[key]) return;
  emit('update:colorData', {
    ...props.colorData,
    [key]: { ...props.colorData[key], list: data.list },
  });
}
defineSlots<{ default(props: { item: LegendData }): unknown }>();
const legends = computed(() => resolveLegends(props.data, props.colorData));
</script>
<template>
  <div
    class="legend-group"
    :class="{ horizontal: cross }"
    :style="{ fontSize: `${fontSize}px` }"
  >
    <template v-for="item in legends" :key="item.group">
      <slot :item="item">
        <ColorLegend
          :data="item"
          :cross="cross"
          :position="position"
          :font-color="fontColor"
          :gradient="gradient"
          :interactive="interactive"
          :format-label="formatLabel"
          @update:data="updateColor(item.colorKey, $event)"
          :show-gradient="item.showGradient"
          @toggle="emit('toggle', $event)"
        />
      </slot>
    </template>
  </div>
</template>
<style scoped>
.legend-group {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}
.horizontal {
  flex-direction: column;
  align-items: stretch;
}
</style>
