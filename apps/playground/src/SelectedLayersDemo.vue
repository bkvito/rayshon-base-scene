<script setup lang="ts">
import { reactive } from 'vue'
import { SelectedLayerList, type SelectedLayerMap } from '@rayshon/vue-selected-layers'
import '@rayshon/vue-selected-layers/style.css'

// items 是宿主持有的图层状态，事件按稳定的图层键反转显隐或移除记录。
const items = reactive<SelectedLayerMap>({
  radar: { label: '组合反射率', group: '雷达', checked: true, date: '2026-12-07T12:00:00+08:00' },
  temperature: { label: '地面气温', group: '自动站', checked: false, date: '2026-12-07T12:00:00+08:00' },
})

function toggleLayer(key: string) {
  const item = items[key]
  if (item) item.checked = !item.checked
}

function removeLayer(key: string) {
  delete items[key]
}
</script>

<template>
  <section class="demo-card" aria-labelledby="layers-title">
    <div class="demo-heading">
      <div>
        <h2 id="layers-title">已选图层</h2>
        <code>@rayshon/vue-selected-layers</code>
      </div>
    </div>
    <SelectedLayerList :items="items" @toggle="toggleLayer" @remove="removeLayer" />
  </section>
</template>
