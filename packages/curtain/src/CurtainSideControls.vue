<script setup lang="ts">
import { computed, getCurrentInstance, shallowRef, watch } from 'vue';
import type { CurtainProduct, CurtainProductOption, CurtainSide } from './products';

const props = defineProps<{
  side: CurtainSide;
  products: readonly CurtainProduct[];
  groups?: readonly CurtainProductOption[];
  preferred?: string;
}>();
const emit = defineEmits<{ (event: 'select', value: string): void }>();
const title = computed(() => props.side === 'left' ? '左屏' : '右屏');
// 每个面板独占一个原生单选组，保证键盘切换分组时只操作当前地图的这一侧。
const radioName = 'curtain-group-' + getCurrentInstance()!.uid;
const group = shallowRef('');
const selected = shallowRef('');
const options = computed(() => props.groups?.length
  ? props.products.filter(item => item.group === group.value)
  : props.products);

function select(value: string) {
  if (selected.value === value) return;
  selected.value = value;
  emit('select', value);
}

// 优先定位到指定产品所属的组。产品目录异步到达时也要能选中初始产品。
const preferredGroup = computed(() => props.products.find(item => item.value === props.preferred)?.group);
watch([() => props.groups?.map(item => item.value) ?? [], preferredGroup], ([groups, preferred], previous) => {
  if (preferred && groups.includes(preferred) && preferred !== previous[1]) group.value = preferred;
  else if (!groups.includes(group.value)) group.value = groups[0] ?? '';
}, { immediate: true });

// 选择保存在本侧。切换分组或删除候选项时，按“指定产品、默认位置、组内首项”回退。
watch([options, () => props.preferred], ([items, preferred], previous) => {
  if (preferred === previous[1] && items.some(item => item.value === selected.value)) return;
  const preferredItem = items.find(item => item.value === preferred);
  const fallback = props.side === 'right' && preferred === undefined ? items[1] : undefined;
  select(preferred === '' ? '' : (preferredItem ?? fallback ?? items[0])?.value ?? '');
}, { immediate: true });
</script>

<template>
  <div class="curtain-side">
    <span class="curtain-side-title">{{ title }}</span>
    <div v-if="groups?.length" class="curtain-groups" role="radiogroup" :aria-label="title + '产品分组'">
      <label v-for="item in groups" :key="item.value">
        <input v-model="group" type="radio" :name="radioName" :value="item.value" />
        {{ item.label }}
      </label>
    </div>
    <div class="curtain-field">
      <select
        :aria-label="title + '产品'"
        :value="selected"
        :disabled="!options.length"
        @change="select(($event.target as HTMLSelectElement).value)"
      >
        <option value="">{{ options.length ? '选择产品' : '暂无产品' }}</option>
        <option v-for="item in options" :key="item.value" :value="item.value">{{ item.label }}</option>
      </select>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.curtain-side {
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 9px;
  min-width: 0;
  max-width: 100%;
  color: #edf2f8;
  font: 14px/1.4 system-ui, sans-serif;
  pointer-events: auto;
}
.curtain-side-title { color: #82e3eb; font-weight: 600; white-space: nowrap; }
.curtain-groups, .curtain-groups label { display: flex; align-items: center; gap: 5px; }
.curtain-groups { gap: 8px; flex-wrap: wrap; }
.curtain-groups label { cursor: pointer; white-space: nowrap; }
.curtain-groups input { width: 16px; height: 16px; margin: 0; accent-color: #4298fc; }
.curtain-field { position: relative; min-width: 0; max-width: 100%; }
.curtain-field select {
  box-sizing: border-box;
  max-width: 100%;
  width: 142px;
  height: 32px;
  padding: 0 6px;
  background: #354c70;
  color: #fff;
  border: 1px solid #8296ac;
  border-radius: 4px;
  font: inherit;
  cursor: pointer;
}
.curtain-field select:focus-visible, .curtain-groups input:focus-visible {
  outline: 2px solid #82f2ff;
  outline-offset: 2px;
}
</style>
