<script setup lang="ts">
import LegendGroup from './LegendGroup.vue';
import type {
  LegendData,
  LegendSelection,
  LegendPosition,
  LegendToggle,
  LegendFormatter,
} from './types';
// visible 是受控开关；折叠仅隐藏面板，不删除色表或影响地图。
withDefaults(
  defineProps<{
    data?: readonly LegendSelection[];
    colorData?: Record<string, LegendData>;
    visible?: boolean;
    cross?: boolean;
    position?: LegendPosition;
    gradient?: boolean;
    interactive?: boolean;
    formatLabel?: LegendFormatter;
  }>(),
  { visible: true, cross: true, position: 'right', gradient: false, interactive: true },
);
const emit = defineEmits<{
  'update:visible': [visible: boolean];
  toggle: [change: LegendToggle];
  'update:colorData': [colors: Record<string, LegendData>];
}>();
</script>
<template>
  <div class="legend-panel">
    <div v-show="visible" class="legend-surface">
      <LegendGroup
        :data="data"
        :color-data="colorData"
        :cross="cross"
        :position="position"
        :gradient="gradient"
        :interactive="interactive"
        :format-label="formatLabel"
        @update:color-data="emit('update:colorData', $event)"
        font-color="#fff"
        @toggle="emit('toggle', $event)"
      />
    </div>
    <button
      type="button"
      class="legend-switch"
      :aria-expanded="visible"
      @click="emit('update:visible', !visible)"
    >
      图例
    </button>
  </div>
</template>
<style scoped>
.legend-panel {
  width: var(--legend-width, 400px);
  max-width: 100%;
  font-family: inherit;
}
.legend-surface {
  padding: 10px 25px 10px 10px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 8px;
  background: var(--legend-background, rgba(6, 45, 112, 0.6));
}
.legend-switch {
  margin-top: 8px;
  padding: 4px 8px;
  background: #327bf8;
  color: white;
  border: 0;
  border-radius: 2px;
  cursor: pointer;
}
</style>
