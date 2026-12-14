<script setup lang="ts">
import { onMounted, onUnmounted, reactive, shallowRef, useTemplateRef } from 'vue'
import { Cartesian3, ImageryLayer, TileMapServiceImageryProvider, Viewer } from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import { CesiumCurtain, type CurtainProduct, type CurtainSide } from '@rayshon/cesium-curtain'
import '@rayshon/cesium-curtain/style.css'

// 容器由示例页挂载。浅层保存地图和候选产品，卷帘切换时可直接操作原生图层。
const container = useTemplateRef<HTMLDivElement>('map')
const comparison = shallowRef<{ viewer: Viewer; products: CurtainProduct[] }>()
const errorMessage = shallowRef('')
// 两种示例共用地图。影像模式传入实际图层，雷达模式展示组件通过 select 交给宿主的两侧产品编码。
const mode = shallowRef<'imagery' | 'radar'>('radar')
const radarSelection = reactive<Record<CurtainSide, string>>({ left: '', right: '' })

onMounted(async () => {
  try {
    const imagery = await TileMapServiceImageryProvider.fromUrl(
      `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
    )
    // 加载本地瓦片配置期间可能已经切页，只在容器仍挂载时创建 WebGL 场景。
    if (!container.value) return
    // 两个产品共享瓦片源。灰度图层的饱和度为 0，切换产品时能看到同一地物的色彩差异。
    const natural = new ImageryLayer(imagery)
    // 灰度层仅在卷帘选中时展示，切到雷达菜单后由组件恢复为隐藏，自然色底图继续可见。
    const gray = new ImageryLayer(imagery, { saturation: 0, show: false })
    const viewer = new Viewer(container.value, {
      baseLayer: natural,
      baseLayerPicker: false, geocoder: false, homeButton: false,
      sceneModePicker: false, fullscreenButton: false, navigationHelpButton: false,
      infoBox: false, selectionIndicator: false, animation: false, timeline: false,
      requestRenderMode: true,
    })
    viewer.imageryLayers.add(gray)
    comparison.value = {
      viewer,
      products: [
        { value: 'natural', label: '自然色', layer: natural },
        { value: 'gray', label: '灰度', layer: gray },
      ],
    }
    // 镜头对准东亚海岸，经纬度以度表示，高度以米表示，使陆地和海洋同时落入两侧视野。
    viewer.camera.setView({ destination: Cartesian3.fromDegrees(117, 32, 5_000_000) })
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
  }
})

onUnmounted(() => comparison.value?.viewer.destroy())
</script>

<template>
  <section class="demo-card" aria-labelledby="curtain-title">
    <div class="demo-heading">
      <div>
        <h2 id="curtain-title">Cesium 左右卷帘</h2>
        <code>@rayshon/cesium-curtain</code>
      </div>
      <label>
        示例模式
        <select v-model="mode">
          <option value="imagery">影像对比</option>
          <option value="radar">雷达菜单</option>
        </select>
      </label>
    </div>
    <div ref="map" class="curtain-map"></div>
    <template v-if="comparison">
      <CesiumCurtain v-if="mode === 'imagery'" v-bind="comparison" default-left="natural" default-right="gray" />
      <CesiumCurtain v-else :viewer="comparison.viewer" @select="(side, value) => radarSelection[side] = value" />
    </template>
    <p v-if="errorMessage" class="demo-note" role="alert">{{ errorMessage }}</p>
    <p v-else-if="mode === 'radar'" class="demo-note">
      <output>左屏 {{ radarSelection.left || '未选择' }} · 右屏 {{ radarSelection.right || '未选择' }}</output>。雷达数据由宿主按产品编码加载。
    </p>
    <p v-else class="demo-note">在左屏和右屏分别选择影像，拖动分隔线对比。用 Tab 聚焦分隔线后，可按左右方向键微调。</p>
  </section>
</template>

<style scoped>
.curtain-map {
  height: clamp(320px, 56vh, 600px);
  overflow: hidden;
}
</style>
