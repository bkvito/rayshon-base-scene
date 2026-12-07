<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import { defaultBasemaps } from './presets';
// terrainThumbnail 专用于高程开关，和“地形地图”的影像缩略图区分。
import terrainThumbnail from './assets/CesiumWorldTerrain.png';
import type { BasemapOption } from './types';

/** props 由宿主维护选中值，组件只负责展示和发出换肤意图。 */
const props = withDefaults(
  defineProps<{
    modelValue: string;
    options?: readonly BasemapOption[];
    disabled?: boolean;
    /** 宿主有地形服务时显示独立开关，terrainEnabled 回显加载意图。 */
    showTerrain?: boolean;
    terrainEnabled?: boolean;
  }>(),
  { options: () => defaultBasemaps, disabled: false },
);
/** emit 同时支持 v-model 与宿主已有换肤回调。 */
const emit = defineEmits<{
  'update:modelValue': [value: string];
  change: [value: string];
  'update:terrainEnabled': [value: boolean];
}>();
/** lastColor 保存最近的单色，切换到影像后仍可再次选回。 */
const lastColor = shallowRef('#0d1631');

function isColor(value: string): boolean {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
}

watch(
  () => props.modelValue,
  (value) => {
    if (!isColor(value)) return;
    // 原生颜色输入只接受六位值；每个短色通道重复一次，保持同一 RGB 颜色。
    lastColor.value = (
      value.length === 4
        ? `#${value
            .slice(1)
            .split('')
            .map((channel) => channel + channel)
            .join('')}`
        : value
    ).toLowerCase();
  },
  { immediate: true },
);

function select(value: string, option: BasemapOption) {
  if (props.disabled || option.disabled) return;
  emit('update:modelValue', value);
  emit('change', value);
}

function changeColor(event: Event, option: BasemapOption) {
  // input 是原生颜色控件；只提交有效颜色，避免取消选择时清空底图。
  const input = event.target as HTMLInputElement;
  if (!isColor(input.value)) return;
  lastColor.value = input.value;
  select(input.value, option);
}
</script>

<template>
  <div class="basemap-switcher" role="group" aria-label="地图换肤">
    <div
      v-if="showTerrain"
      class="basemap-switcher__item"
      :class="{ 'is-active': terrainEnabled, 'is-disabled': disabled }"
    >
      <img class="basemap-switcher__thumbnail" :src="terrainThumbnail" alt="" />
      <span class="basemap-switcher__label">三维地形</span>
      <button
        class="basemap-switcher__button"
        type="button"
        aria-label="三维地形"
        title="加载或关闭三维地形"
        :aria-pressed="!!terrainEnabled"
        :disabled="disabled"
        @click="emit('update:terrainEnabled', !terrainEnabled)"
      />
    </div>
    <div
      v-for="option in options"
      :key="option.value"
      class="basemap-switcher__item"
      :class="{
        'is-active':
          option.kind === 'color'
            ? isColor(modelValue)
            : modelValue === option.value,
        'is-disabled': disabled || option.disabled,
      }"
    >
      <img class="basemap-switcher__thumbnail" :src="option.thumbnail" alt="" />
      <span class="basemap-switcher__label">{{ option.label }}</span>
      <input
        v-if="option.kind === 'color'"
        class="basemap-switcher__color"
        type="color"
        :aria-label="option.label"
        :value="lastColor"
        :disabled="disabled || option.disabled"
        @click="select(lastColor, option)"
        @change="changeColor($event, option)"
      />
      <button
        v-else
        class="basemap-switcher__button"
        type="button"
        :aria-label="option.label"
        :aria-pressed="modelValue === option.value"
        :disabled="disabled || option.disabled"
        @click="select(option.value, option)"
      />
    </div>
  </div>
</template>

<style scoped>
.basemap-switcher {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 5px;
}
.basemap-switcher__item {
  position: relative;
  width: 60px;
  height: 60px;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 3px;
}
.basemap-switcher__item.is-active {
  border: 2px solid #fed100;
}
.basemap-switcher__item:focus-within {
  outline: 2px solid #fed100;
  outline-offset: 2px;
}
.basemap-switcher__item.is-disabled {
  opacity: 0.5;
}
.basemap-switcher__thumbnail {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.basemap-switcher__label {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 20px;
  color: #fff;
  background: rgba(0, 0, 0, 0.4);
  text-align: center;
  font-size: 12px;
  line-height: 20px;
}
.basemap-switcher__button,
.basemap-switcher__color {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  cursor: pointer;
  background: transparent;
}
.basemap-switcher__color {
  opacity: 0;
}
.basemap-switcher__button:disabled,
.basemap-switcher__color:disabled {
  cursor: not-allowed;
}
</style>
