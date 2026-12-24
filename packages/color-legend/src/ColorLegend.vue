<script setup lang="ts">
import { computed } from 'vue';
import { formatLegendLabel, legendBackground } from './legend';
import type {
  LegendData,
  LegendFormatter,
  LegendPosition,
  LegendToggle,
} from './types';

// props 只提供展示输入；色块过滤通过 toggle 事件交还宿主处理。
const props = withDefaults(
  defineProps<{
    data?: LegendData;
    cross?: boolean;
    position?: LegendPosition;
    fontColor?: string;
    gradient?: boolean;
    showGradient?: boolean;
    interactive?: boolean;
    formatLabel?: LegendFormatter;
  }>(),
  {
    data: () => ({}),
    cross: false,
    position: 'right',
    fontColor: '#000',
    gradient: false,
    showGradient: false,
    interactive: true,
    formatLabel: formatLegendLabel,
  },
);
const emit = defineEmits<{
  toggle: [change: LegendToggle];
  'update:data': [data: LegendData];
}>();
const stops = computed(() => props.data.list ?? []);
const isGradient = computed(() => props.gradient && props.showGradient);
const background = computed(() => legendBackground(stops.value, props.cross));
const classes = computed(() => [
  'color-bar',
  { row: props.cross },
  props.cross ? 'color-batch-cross' : 'color-batch',
  `color-${props.cross ? 'cross-' : ''}${props.position}`,
  {
    'color-cross-interval':
      props.cross &&
      props.data.mode !== 'middle' &&
      props.position !== 'center',
  },
]);
function toggle(index: number) {
  // stop 是本次点击的色块；越界或只读模式不产生状态变化。
  const stop = stops.value[index];
  if (!props.interactive || !stop) return;
  const change: LegendToggle = {
    index,
    checked: stop.checked === false,
    group: props.data.group,
    colorKey: props.data.colorKey,
  };
  // 创建新对象交给宿主接收，避免直接修改 props 或共享色表。
  emit('update:data', {
    ...props.data,
    list: stops.value.map((item, itemIndex) =>
      itemIndex === index ? { ...item, checked: change.checked } : item,
    ),
  });
  emit('toggle', change);
}
</script>

<template>
  <div :class="classes" :style="{ color: fontColor }">
    <div class="color-name">
      <span :class="['title', { row: cross }]">{{ data.name }}</span>
      <span v-if="data.unit" :class="['unit', { row: cross }]">
        <template v-if="data.unit === 'm2/3s-1'"
          >m<sup>2/3</sup>s<sup>-1</sup></template
        >
        <template v-else>{{ data.unit }}</template>
      </span>
    </div>
    <div
      v-if="!isGradient"
      class="color-list"
      :class="{ 'more-list': stops.length > 32 }"
    >
      <div
        v-for="(stop, index) in stops"
        :key="stop.id ?? index"
        class="color-item"
        :class="{ row: cross }"
        :style="{ height: !cross ? data.itemHeight : undefined }"
        :role="interactive ? 'button' : undefined"
        :tabindex="interactive ? 0 : undefined"
        :aria-pressed="interactive ? stop.checked !== false : undefined"
        :aria-label="`${data.name || '图例'} ${formatLabel(stop, data)}`"
        @click="toggle(index)"
        @keydown.enter.prevent="toggle(index)"
        @keydown.space.prevent="toggle(index)"
      >
        <div
          class="color-block"
          :class="{ row: cross, filter: stop.checked === false }"
          :style="{
            background: stop.color,
            border: stop.color ? undefined : 'none',
            display: position === 'center' && !stop.color ? 'none' : undefined,
          }"
        >
          <template v-if="position === 'center'">{{
            formatLabel(stop, data)
          }}</template>
        </div>
        <small
          v-if="position !== 'center' && (!stop.skipValue || !cross)"
          class="color-value"
          :class="{ row: cross }"
          >{{ formatLabel(stop, data) }}</small
        >
      </div>
    </div>
    <div v-else class="color-list color-canvas">
      <div class="canvas" :style="{ background }"></div>
      <div
        v-for="(stop, index) in stops"
        :key="stop.id ?? index"
        class="color-item"
        :class="{ row: cross }"
        style="flex: 1"
      >
        {{
          data.mode === 'middle'
            ? stop.label
            : stop.type === 'gradient'
              ? stop.value
              : ''
        }}
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use './legend.scss';
.color-item[role='button'] {
  cursor: pointer;
}
.color-item:focus-visible {
  outline: 2px solid currentColor;
  z-index: 1;
}
.color-block {
  min-width: 16px;
  list-style: none;
  box-sizing: border-box;
}
.color-batch-cross .color-block {
  width: 100%;
  min-width: 0;
}
.color-list {
  top: 5px;
}
// 密集色表的 4px 高度仅适用于纵向；完整匹配基础规则，提高横向覆盖优先级。
.color-batch-cross .color-list.more-list .color-item .color-block {
  height: 12px;
}
// 横向刻度参与上下布局，避免沿用纵向绝对定位后压在色条上。
.color-batch-cross .color-list.more-list .color-item .color-value {
  position: static;
  left: 0;
  top: auto;
  transform: translateX(0);
}
.color-cross-interval .color-item:first-child .color-value {
  transform: none;
}
</style>
