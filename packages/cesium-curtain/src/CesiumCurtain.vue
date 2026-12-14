<script setup lang="ts">
import { computed, shallowRef, toRaw, watch } from 'vue';
import { SplitDirection, type ImageryLayer, type Viewer } from 'cesium';

import CurtainSideControls from './CurtainSideControls.vue';
import { radarGroups, radarProducts } from './products';
import type { CurtainProduct, CurtainProductOption, CurtainSide } from './products';

const props = defineProps<{
  /** 正在对比的地图实例，由宿主负责初始化和销毁。 */
  viewer?: Viewer | null;
  /** 两侧可借用已有影像；自带裁剪的图层只需共享场景的分割位置。 */
  left?: ImageryLayer | null;
  right?: ImageryLayer | null;
  /** 左右栏共用的候选产品。也可以传入左右影像，或只传 Viewer 使用内置雷达菜单。 */
  products?: readonly CurtainProduct[];
  groups?: readonly CurtainProductOption[];
  defaultLeft?: string;
  defaultRight?: string;
  /** map 把整条工具栏放在地图上方，inline 把同一条工具栏放在组件挂载处。 */
  controlsPlacement?: 'map' | 'inline';
}>();

// position 同时控制分隔线样式与 Cesium 场景，0 和 1 分别对应画布的左右边界。
const position = shallowRef(0.5);
const map = computed(() => toRaw(props.viewer));
// 使用画布所在的定位容器，让偏移或缩放后的地图也能让手柄与裁剪边界对齐。
const target = computed(() => map.value && !map.value.isDestroyed()
  ? map.value.canvas.parentElement
  : null);
// 仅响应按住手柄的指针，避免多个触点同时移动同一分隔线。
let activePointerId: number | null = null;

watch(map, (viewer, _, onCleanup) => {
  if (!viewer || viewer.isDestroyed()) return;
  const scene = viewer.scene;
  const previousPosition = scene.splitPosition;
  scene.splitPosition = position.value;
  scene.requestRender();

  onCleanup(() => {
    activePointerId = null;
    if (viewer.isDestroyed()) return;
    scene.splitPosition = previousPosition;
    scene.requestRender();
  });
}, { immediate: true });

const emit = defineEmits<{ (event: 'select', side: CurtainSide, value: string): void }>();
const sides = ['left', 'right'] as const;
const selected = { left: shallowRef(''), right: shallowRef('') };
// 空数组代表宿主的目录尚未加载；显式传入的空图层也保留原先的等待状态。
const useRadarMenu = computed(() =>
  props.products === undefined && props.left === undefined && props.right === undefined && props.groups === undefined);
const catalog = computed<readonly CurtainProduct[]>(() => {
  if (useRadarMenu.value) return radarProducts;
  if (props.products) return props.products.map(item => ({ ...item, layer: toRaw(item.layer) }));
  const entries: CurtainProduct[] = [];
  if (props.left) entries.push({ value: 'left', label: '影像一', layer: toRaw(props.left) });
  if (props.right && toRaw(props.right) !== toRaw(props.left)) {
    entries.push({ value: 'right', label: '影像二', layer: toRaw(props.right) });
  }
  return entries;
});

const groups = computed(() => {
  if (props.groups !== undefined) return props.groups;
  if (useRadarMenu.value) return radarGroups;
  // 只对完整分组的目录自动生成单选项，混合目录仍能通过下拉框访问每个产品。
  if (!catalog.value.length || catalog.value.some(item => !item.group)) return [];
  const values = new Set(catalog.value.map(item => item.group!));
  return Array.from(values, value => ({
    value,
    label: radarGroups.find(group => group.value === value)?.label ?? value,
  }));
});

function initialProduct(side: CurtainSide) {
  const layer = toRaw(props[side]);
  const match = layer && catalog.value.find(item => item.layer === layer);
  const preferred = side === 'left' ? props.defaultLeft : props.defaultRight;
  if (preferred) return preferred;
  if (useRadarMenu.value) return side === 'left' ? 'X_CR' : 'X_ET';
  return match?.value ?? (props.products ? undefined : '');
}

function selectProduct(side: CurtainSide, value: string) {
  selected[side].value = value;
  emit('select', side, value);
}

// 同一图层可同时入选两侧。只借用目录中的图层，保存方向和显隐，以便换层、换地图或卸载时还原。
watch([map, catalog, selected.left, selected.right], ([viewer, entries, left, right], _, restore) => {
  if (!viewer || viewer.isDestroyed()) return;
  const leftLayer = entries.find(item => item.value === left)?.layer;
  const rightLayer = entries.find(item => item.value === right)?.layer;
  const original = new Map<ImageryLayer, { show: boolean; direction: SplitDirection }>();
  for (const { layer } of entries) {
    if (!layer || layer.isDestroyed() || original.has(layer)) continue;
    original.set(layer, { show: layer.show, direction: layer.splitDirection });
    const onLeft = layer === leftLayer;
    const onRight = layer === rightLayer;
    // 同一影像覆盖两侧时整幅可见；隐藏未选候选项，防止上层影像遮住当前对比结果。
    layer.show = onLeft || onRight;
    if (onLeft && onRight) layer.splitDirection = SplitDirection.NONE;
    else if (onLeft) layer.splitDirection = SplitDirection.LEFT;
    else if (onRight) layer.splitDirection = SplitDirection.RIGHT;
  }
  viewer.scene.requestRender();
  restore(() => {
    for (const [layer, state] of original) {
      if (layer.isDestroyed()) continue;
      layer.show = state.show;
      layer.splitDirection = state.direction;
    }
    if (!viewer.isDestroyed()) viewer.scene.requestRender();
  });
}, { immediate: true });

function setPosition(ratio: number) {
  const viewer = map.value;
  if (!viewer || viewer.isDestroyed()) return;
  // 指针捕获允许拖出画布，将比例限在闭区间内以免手柄离开可操作区域。
  position.value = Math.min(1, Math.max(0, ratio));
  viewer.scene.splitPosition = position.value;
  viewer.scene.requestRender();
}

function movePointer(event: PointerEvent) {
  if (activePointerId !== event.pointerId) return;
  const bounds = target.value?.getBoundingClientRect();
  // clientX 与 bounds.left 同属视口 CSS 像素，两者之差除以可见宽度即为横向比例。
  if (bounds?.width) setPosition((event.clientX - bounds.left) / bounds.width);
}

function startPointer(event: PointerEvent) {
  if (activePointerId !== null || event.button !== 0) return;
  activePointerId = event.pointerId;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  movePointer(event);
  event.preventDefault();
}

function stopPointer(event: PointerEvent) {
  if (activePointerId !== event.pointerId) return;
  activePointerId = null;
  const handle = event.currentTarget as HTMLElement;
  if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
}
</script>

<template>
  <Teleport v-if="target" :to="target" :disabled="controlsPlacement === 'inline'">
    <div class="rayshon-curtain-anchor" :class="{ 'rayshon-curtain-anchor-inline': controlsPlacement === 'inline' }">
      <div
        class="rayshon-curtain-products"
        :class="{ 'rayshon-curtain-inline': controlsPlacement === 'inline' }"
        role="group"
        aria-label="卷帘产品选择"
      >
        <CurtainSideControls
          v-for="side in sides"
          :key="side"
          :side="side"
          :products="catalog"
          :groups="groups"
          :preferred="initialProduct(side)"
          @select="selectProduct(side, $event)"
        >
          <slot name="status" :side="side" />
        </CurtainSideControls>
      </div>
    </div>
  </Teleport>
  <Teleport v-if="target" :to="target">
    <div
      class="rayshon-cesium-curtain"
      role="slider"
      aria-label="卷帘位置"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(position * 100)"
      tabindex="0"
      :style="{ left: position * 100 + '%' }"
      @pointerdown="startPointer"
      @pointermove="movePointer"
      @pointerup="stopPointer"
      @pointercancel="stopPointer"
      @lostpointercapture="stopPointer"
      @keydown.left.prevent="setPosition(position - 0.01)"
      @keydown.right.prevent="setPosition(position + 0.01)"
    ></div>
  </Teleport>
</template>

<style>
.rayshon-curtain-anchor {
  position: absolute;
  inset: 12px 12px auto;
  z-index: 10000;
  container-type: inline-size;
  pointer-events: none;
}
.rayshon-curtain-anchor-inline { display: contents; }
.rayshon-curtain-products {
  display: flex;
  flex-wrap: wrap;
  flex: none;
  align-items: center;
  align-self: center;
  box-sizing: border-box;
  width: max-content;
  max-width: 100%;
  min-height: 42px;
  gap: 5px 16px;
  padding: 4px 12px;
  border: 1px solid rgba(150, 177, 212, .64);
  border-radius: 6px;
  background: rgba(46, 64, 96, .96);
  pointer-events: auto;
}
.rayshon-curtain-products > :last-child { border-left: 1px solid #718298; padding-left: 12px; }
.rayshon-curtain-inline { border-left: 0; border-radius: 0 6px 6px 0; }
/* 以地图可用宽度决定是否换行，使嵌在窄面板内的地图也能完整显示两个选择栏。 */
@container (max-width: 660px) {
  .rayshon-curtain-products:has(.curtain-groups) { flex-direction: column; align-items: stretch; }
  .rayshon-curtain-products:has(.curtain-groups) > :last-child {
    border-left: 0;
    border-top: 1px solid #718298;
    padding: 5px 0 0;
  }
}
@container (max-width: 400px) {
  .rayshon-curtain-products { flex-direction: column; align-items: stretch; }
  .rayshon-curtain-products > :last-child { border-left: 0; border-top: 1px solid #718298; padding: 5px 0 0; }
}

.rayshon-cesium-curtain {
  position: absolute;
  top: 0;
  z-index: 9999;
  width: 16px;
  height: 100%;
  transform: translateX(-50%);
  cursor: ew-resize;
  touch-action: none;
}

.rayshon-cesium-curtain::before {
  position: absolute;
  left: 50%;
  width: 5px;
  height: 100%;
  transform: translateX(-50%);
  background: #d3d3d3;
  content: '';
}

.rayshon-cesium-curtain:focus-visible {
  outline: 2px solid #82f2ff;
}
</style>
