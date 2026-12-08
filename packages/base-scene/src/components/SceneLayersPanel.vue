<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectedLayersPanel, type SelectedLayerMap } from '@rayshon/vue-selected-layers'
import '@rayshon/vue-selected-layers/style.css'
import type { MapLayerConfig } from '../types'

defineProps<{ items: SelectedLayerMap; available: readonly MapLayerConfig[] }>()
defineEmits<{ toggle: [key: string]; remove: [key: string]; clear: []; add: [key: string] }>()
// visible 管理已启用面板的展开状态。首次展开，手动收起时保留地图选择。
const visible = shallowRef(true)
</script>

<template>
  <div class="selected-weather-layers">
    <button
      class="selected-trigger"
      :aria-expanded="visible"
      @click="visible = !visible"
    >
      数据图层（{{ Object.keys(items).length }}）
    </button>
    <div
      v-if="visible"
      class="selected-layer-menu"
    >
      <SelectedLayersPanel
        v-model:visible="visible"
        title="数据图层"
        :items="items"
        @toggle="$emit('toggle', $event)"
        @remove="$emit('remove', $event)"
        @clear="$emit('clear')"
      />
      <slot />
      <button
        v-for="layer in available"
        :key="layer.key"
        class="add-layer"
        @click="$emit('add', layer.key)"
      >
        添加{{ layer.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.selected-weather-layers {
  position: absolute;
  /* 图层入口与工具栏右缘对齐，展开时向上避开底部工具。 */
  right: 10px;
  bottom: 124px;
  z-index: 3;
  --rsl-width: 320px;
  --rsl-background: var(--map-panel);
}
.selected-weather-layers :deep(.rsl-header) {
  /* 组件只提供面板外壳的颜色变量，标题继承外壳底色以覆盖包内渐变。 */
  background: transparent;
}
.selected-trigger, .add-layer {
  border: 1px solid #ffffff40;
  border-radius: 6px;
  padding: 8px 12px;
  background: var(--map-panel);
  color: white;
  cursor: pointer;
}
.selected-layer-menu {
  /* 面板从按钮上方展开，保持右下角入口的位置固定。 */
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  width: var(--rsl-width);
}
.add-layer { width: 100%; margin-top: 6px; }
</style>
