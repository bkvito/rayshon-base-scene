<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue';
import BasemapSwitcher from './BasemapSwitcher.vue';
import { createBasemapController } from './controller';
import { useTerrain } from './useTerrain';
import { defaultBasemaps } from './presets';
import type { BasemapConfig, BasemapController, BasemapOption, BasemapViewer } from './types';

/** viewer 可延迟传入；实例应使用 shallowRef，避免被 Vue 深度代理。 */
const props = defineProps<{
  viewer?: BasemapViewer;
  config: BasemapConfig;
  modelValue: string;
  options?: readonly BasemapOption[];
  disabled?: boolean;
}>();
const emit = defineEmits<{
  'update:modelValue': [value: string];
  change: [value: string];
  error: [error: unknown];
}>();
/** terrainEnabled 可在组件内切换，也可由宿主通过 v-model 同步。 */
const terrainEnabled = defineModel<boolean>('terrainEnabled', {
  default: false,
});
useTerrain(
  () => props.viewer,
  () => props.config.terrainUrl,
  terrainEnabled,
  (error) => emit('error', error),
);
/** 未配置的预设不展示；自定义选项仍由宿主明确控制。 */
const availableOptions = computed(
  () =>
    props.options ??
    defaultBasemaps.filter(
      (option) =>
        option.kind === 'color' ||
        (option.value === 'windy'
          ? !!props.config.windy
          : !!props.config.tiles[option.value]),
    ),
);
let controller: BasemapController | undefined;
let activeViewer: BasemapViewer | undefined;
let activeConfig: BasemapConfig | undefined;
/** emittedValue 识别成功事件引起的 v-model 回写，避免同一选择重复加载。 */
let emittedValue: string | undefined;
/** generation 防止旧 Viewer 清理完成后，把新请求重新绑定到过期实例。 */
let generation = 0;
let cleanup: Promise<void> = Promise.resolve();

watch(
  [() => props.viewer, () => props.config, () => props.modelValue],
  async () => {
    const request = ++generation;
    try {
      if (activeViewer !== props.viewer) {
        cleanup = controller?.destroy() ?? cleanup;
        controller = undefined;
        activeViewer = props.viewer;
      }
      await cleanup;
      if (request !== generation || !props.viewer) return;
      const configChanged = activeConfig !== props.config;
      if (!controller)
        controller = createBasemapController({
          viewer: props.viewer,
          config: props.config,
        });
      else if (configChanged) controller.setConfig(props.config);
      activeConfig = props.config;
      const isEcho = !configChanged && emittedValue === props.modelValue;
      emittedValue = undefined;
      if (!isEcho) await controller.switchTo(props.modelValue);
    } catch (error) {
      if (request === generation) emit('error', error);
    }
  },
  { immediate: true },
);

async function select(value: string) {
  const active = controller;
  if (!active || props.disabled) return;
  try {
    if ((await active.switchTo(value)) && active === controller) {
      emittedValue = value;
      emit('update:modelValue', value);
      emit('change', value);
    }
  } catch (error) {
    emit('error', error);
  }
}

onBeforeUnmount(() => {
  generation++;
  void controller?.destroy();
  controller = undefined;
});
</script>

<template>
  <BasemapSwitcher
    v-model:terrain-enabled="terrainEnabled"
    :show-terrain="!!config.terrainUrl"
    :model-value="modelValue"
    :options="availableOptions"
    :disabled="disabled || !viewer"
    @change="select"
  />
</template>
