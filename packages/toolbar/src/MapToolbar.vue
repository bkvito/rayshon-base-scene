<script setup lang="ts">
import { computed, reactive } from 'vue';
import { BasemapSwitcher, defaultBasemaps, useBasemapBinding, type BasemapBinding } from '@rayshon/map-switcher';
import '@rayshon/map-switcher/style.css';
import { defaultToolbarItems } from './presets';
import { MapPick, type MapPickOptions, type PickResult } from '@rayshon/pick';
import { MapDraw, type DrawFactory } from '@rayshon/draw';
import '@rayshon/pick/style.css';
import '@rayshon/draw/style.css';
import { useFullscreen, type FullscreenTarget } from './useFullscreen';
import {
  nativeViewer,
  useViewerTools,
  type ToolbarViewer,
} from './useViewerTools';
import ToolbarScale from './ToolbarScale.vue';
import type {
  ToolbarItem,
  ToolbarScaleState,
  ToolbarRanging,
  ToolbarVisibility,
  ToolbarChecked,
  BasemapOption,
  BasemapConfig,
} from './types';
// props 接收宿主配置；按钮默认定义和未受控状态由组件独立维护。
const props = withDefaults(
  defineProps<{
    /** visibility 控制展示，不修改宿主已经启用的地图功能。 */
    visibility?: ToolbarVisibility;
    checked?: ToolbarChecked;
    disabled?: ToolbarVisibility;
    showFold?: boolean;
    basemapOptions?: readonly BasemapOption[];
    /** basemapConfig 开启内置切换；服务地址和水系参数由宿主提供。 */
    basemapConfig?: BasemapConfig;
    /** 场景持有绑定时，工具栏仅显示状态并转发选择。 */
    basemapBinding?: BasemapBinding;
    pickPanelClass?: string;
    scale?: ToolbarScaleState;
    ranging?: ToolbarRanging;
    label?: string;
    viewer?: ToolbarViewer | null;
    pickOptions?: MapPickOptions;
    drawFactory?: DrawFactory;
    fullscreenTarget?: FullscreenTarget;
  }>(),
  { showFold: true, label: '地图工具栏' },
);
// emit 区分瞬时命令与开关；瞬时命令连续点击也始终发事件。
const emit = defineEmits<{
  (event: 'update:checked', value: ToolbarChecked): void;
  (event: 'basemap-change', value: string): void;
  (event: 'activate', item: ToolbarItem, checked: boolean): void;
  (event: 'draw'): void;
  (event: 'clear'): void;
  (event: 'pick-result', value: PickResult | null): void;
  (event: 'fullscreen-change', value: boolean): void;
  (event: 'error', error: unknown): void;
}>();
/** folded 与 basemap 支持 v-model；未绑定时使用实例内默认状态。 */
const folded = defineModel<boolean>('folded', { default: false });
const basemap = defineModel<string>('basemap', { default: 'satellite' });
/** 独立使用时由模型保存地形开关，关闭面板仍保留已加载的高程。 */
const terrainEnabled = defineModel<boolean>('terrainEnabled', {
  default: false,
});
/** localChecked 保存未被宿主接管的开关，避免不同工具栏互相影响。 */
const localChecked = reactive<ToolbarChecked>({});
/** 仅在独立模式向自有绑定提供地图；借用场景绑定时无需第二个控制器。 */
const ownedBinding = useBasemapBinding({
  viewer: () => props.basemapBinding ? undefined : nativeViewer(props.viewer),
  config: () => props.basemapBinding ? undefined : props.basemapConfig,
  value: basemap,
  terrainEnabled,
  refresh: () => props.checked?.map ?? localChecked.map,
  onError: (error) => emit('error', error),
});
const binding = computed(() => props.basemapBinding ?? ownedBinding);
/** availableBasemaps 只展示已配置的默认底图，自定义选项仍由宿主决定。 */
const availableBasemaps = computed(
  () =>
    props.basemapOptions ??
    (props.basemapConfig
      ? defaultBasemaps.filter(
          (option) =>
            option.kind === 'color' ||
            (option.value === 'windy'
              ? !!props.basemapConfig?.windy
              : !!props.basemapConfig?.tiles[option.value]),
        )
      : defaultBasemaps),
);
async function selectBasemap(value: string) {
  const active = binding.value;
  if (props.disabled?.map || !await active.select(value) || active !== binding.value) return;
  if (props.basemapBinding) basemap.value = value;
  emit('basemap-change', value);
}
function selectTerrain(enabled: boolean) {
  binding.value.setTerrainEnabled(enabled);
  if (props.basemapBinding) terrainEnabled.value = enabled;
}
/** 内置功能以有效选中状态驱动，不要求宿主重复处理点击事件。 */
const picking = computed(
  () => props.checked?.mouseValue ?? localChecked.mouseValue ?? false,
);
const drawing = computed(
  () => props.checked?.drawTool ?? localChecked.drawTool ?? false,
);
const viewerTools = useViewerTools(
  () => props.viewer,
  () => props,
  () => [picking.value, drawing.value],
  (error) => emit('error', error),
);
const fullscreen = useFullscreen(
  () => props.fullscreenTarget,
  (value) => emit('fullscreen-change', value),
  (error) => emit('error', error),
);
function setChecked(value: 'mouseValue' | 'drawTool', checked: boolean) {
  localChecked[value] = checked;
  emit('update:checked', {
    ...localChecked,
    ...props.checked,
    [value]: checked,
  });
}
/** visibleItems 从业务定义派生，省略可见性配置时显示全部按钮。 */
const visibleItems = computed(() =>
  defaultToolbarItems
    .filter((item) => props.visibility?.[item.value] !== false)
    .map((item) => ({
      ...item,
      checked:
        item.value === 'fullScreen'
          ? fullscreen.active.value
          : (props.checked?.[item.value] ?? localChecked[item.value] ?? false),
      disabled:
        (props.disabled?.[item.value] ?? false) ||
        (item.value === 'fullScreen' && fullscreen.pending.value),
    })),
);
function activate(item: (typeof visibleItems.value)[number]) {
  if (item.disabled) return;
  if (item.value === 'fullScreen') {
    const nextFullscreen = !fullscreen.active.value;
    void fullscreen.toggle();
    emit('activate', item, nextFullscreen);
    return;
  }
  // action 是可重复命令；toggle 反转当前有效状态，供宿主同步地图功能。
  const checked = item.kind === 'action' ? true : !item.checked;
  if (item.kind !== 'action') {
    localChecked[item.value] = checked;
    emit('update:checked', {
      ...localChecked,
      ...props.checked,
      [item.value]: checked,
    });
  }
  emit('activate', item, checked);
}
defineSlots<{
  default(): unknown;
  before(): unknown;
  extra(): unknown;
  status(): unknown;
  panels(props: {
    basemap: string;
    select: (value: string) => void;
    options: readonly BasemapOption[];
  }): unknown;
  'fold-icon'(props: { folded: boolean }): unknown;
  icon(props: { item: ToolbarItem }): unknown;
  'map-panel'(props: {
    basemap: string;
    select: (value: string) => void;
  }): unknown;
}>();
</script>
<template>
  <div class="map-toolbar">
    <div class="tool-list-wrap" role="group" :aria-label="label">
      <slot name="before" />
      <button
        v-if="showFold"
        type="button"
        class="tool-list-item"
        :title="folded ? '工具' : '隐藏'"
        :aria-expanded="!folded"
        @click="folded = !folded"
      >
        <slot name="fold-icon" :folded="folded"
          ><span aria-hidden="true">{{ folded ? '☰' : '‹' }}</span></slot
        >
        <span class="tool-title">{{ folded ? '工具' : '隐藏' }}</span>
      </button>
      <div v-show="!folded" class="tool-list-items">
        <div v-for="item in visibleItems" :key="item.value" class="tool-anchor">
          <button
            type="button"
            class="tool-list-item"
            :class="{ 'is-checked': item.checked }"
            :title="item.label"
            :aria-label="item.label"
            :aria-pressed="
              item.kind === 'action' && item.value !== 'fullScreen'
                ? undefined
                : !!item.checked
            "
            :disabled="item.disabled"
            @click="activate(item)"
          >
            <slot name="icon" :item="item"
              ><span v-if="item.icon" aria-hidden="true">{{
                item.icon
              }}</span></slot
            >
            <span class="tool-title">{{ item.title ?? item.label }}</span>
          </button>
          <div
            v-if="item.value === 'map' && item.checked"
            class="basemap-panel"
            :class="{
              'has-terrain': basemapConfig?.terrainUrl && !$slots['map-panel'],
            }"
          >
            <slot name="map-panel" :basemap="binding.value" :select="selectBasemap">
              <BasemapSwitcher
                :terrain-enabled="binding.terrainEnabled"
                @update:terrain-enabled="selectTerrain"
                :show-terrain="!!basemapConfig?.terrainUrl"
                :model-value="binding.value"
                :options="availableBasemaps"
                :disabled="
                  item.disabled ||
                  (!!basemapConfig && !binding.ready)
                "
                @change="selectBasemap"
              />
            </slot>
          </div>
          <div
            v-if="
              item.value === (ranging?.toolId ?? 'ranging') &&
              (ranging?.active ?? item.checked)
            "
            class="ranging-actions"
          >
            <button
              type="button"
              :class="{ active: ranging?.drawing }"
              @click="emit('draw')"
            >
              绘制
            </button>
            <button type="button" @click="emit('clear')">删除</button>
            <span class="ranging-hint">{{
              ranging?.hint ?? '左键添加点，右键结束'
            }}</span>
          </div>
        </div>
      </div>
      <slot /><slot name="extra" />
    </div>
    <slot name="status"><ToolbarScale v-if="scale" :scale="scale" /></slot>
    <MapPick
      :panel-class="pickPanelClass"
      :active="picking && !drawing"
      :options="viewerTools.pickOptions.value"
      @result="emit('pick-result', $event)"
      @error="emit('error', $event)"
    />
    <div v-if="drawing" class="draw-panel">
      <span
        v-if="viewerTools.loading.value && !viewerTools.drawFactory.value"
        role="status"
        >正在连接地图…</span
      >
      <MapDraw
        v-else
        :active="drawing"
        :factory="viewerTools.drawFactory.value"
        @update:active="setChecked('drawTool', $event)"
        @error="emit('error', $event)"
      />
    </div>
    <slot
      name="panels"
      :basemap="binding.value"
      :select="selectBasemap"
      :options="availableBasemaps"
    />
  </div>
</template>
<style scoped>
.map-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--toolbar-color, #fff);
}
.tool-list-wrap,
.tool-list-items {
  display: flex;
  align-items: center;
}
.tool-anchor {
  /* position: relative; */
}
.tool-list-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: var(--toolbar-button-size, 42px);
  height: var(--toolbar-button-size, 42px);
  margin-right: var(--toolbar-gap, 6px);
  padding: 0;
  border-radius: 6px;
  background: var(--toolbar-background, rgba(1, 36, 90, 0.7));
  border: 1px solid rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(20px);
  color: inherit;
  cursor: pointer;
  pointer-events: auto;
  font: inherit;
}
.tool-title {
  margin-top: 2px;
  font-size: 12px;
  white-space: nowrap;
}
.tool-list-item:hover,
.active {
  color: var(--toolbar-accent, #ffdf53);
}
.tool-list-item:focus-visible {
  outline: 2px solid var(--toolbar-accent, #ffdf53);
  outline-offset: 2px;
}
.tool-list-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.tool-list-item.is-checked,
.tool-list-item:active {
  background: linear-gradient(312deg, #014dff 3%, #01d5ff 94%);
  border-color: #82f2ff;
}
.draw-panel {
  position: absolute;
  bottom: 60px;
  left: 0;
  z-index: 250;
  max-width: min(680px, 95vw);
}
.basemap-panel {
  position: absolute;
  bottom: var(--toolbar-panel-bottom, 50px);
  left: 0;
  width: 525px;
  z-index: 200;
  background: var(--toolbar-panel-background, rgba(8, 30, 69, 0.95));
  border-radius: 6px;
  pointer-events: auto;
}
.basemap-panel.has-terrain {
  width: max-content;
  min-width: var(--toolbar-terrain-min-width, min(525px, 95vw));
  max-width: var(--toolbar-terrain-max-width, 95vw);
}
.ranging-actions {
  position: absolute;
  bottom: var(--toolbar-panel-bottom, 50px);
  left: 0;
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 4px;
  background: var(--toolbar-panel-background, rgba(8, 30, 69, 0.85));
  border: 1px solid rgba(255, 255, 255, 0.3);
  pointer-events: auto;
}
.ranging-actions button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
}
.ranging-actions button:hover,
.ranging-actions button.active {
  color: var(--toolbar-accent, #ffdf53);
}
.ranging-hint {
  white-space: nowrap;
  font-size: 12px;
}
</style>
