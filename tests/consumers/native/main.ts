import { createApp, defineComponent, h, onMounted, ref, shallowRef } from 'vue'
import { Cartesian3, Color, GridImageryProvider, Viewer } from 'cesium'
import { CesiumCurtain } from '@rayshon/cesium-curtain'
import { MapPick } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import { MapDraw } from '@rayshon/draw'
import { createCesiumDrawAdapter } from '@rayshon/draw/cesium'
import '@rayshon/pick/style.css'
import '@rayshon/draw/style.css'
import '@rayshon/cesium-curtain/style.css'
import 'cesium/Build/Cesium/Widgets/widgets.css'

createApp(defineComponent({
  setup() {
    const viewer = shallowRef<Viewer>()
    const toolsVisible = ref(true)
    // 卷帘可单独卸载，用同一场景检查宿主图层能否恢复原来的显示状态。
    const curtainVisible = ref(true)
    onMounted(() => {
      const map = new Viewer('native-map', {
        baseLayer: false, baseLayerPicker: false, geocoder: false,
        animation: false, timeline: false, infoBox: false, selectionIndicator: false,
      })
      // 经度、纬度以度表示，高度以米表示；正对赤道可让浏览器在画布中心拾取椭球表面。
      map.camera.setView({ destination: Cartesian3.fromDegrees(0, 0, 2_000_000) })
      map.entities.add({ id: 'host-overlay' })
      // 两个网格使用纯色本地瓦片，左右图层有稳定的像素差异，浏览器可离线验证裁剪。
      for (const color of [Color.RED, Color.BLUE]) {
        map.imageryLayers.addImageryProvider(new GridImageryProvider({
          color, glowColor: color, backgroundColor: color,
        }))
      }
      // 预设非居中的分割位置，以区分卸载时恢复宿主值和重置为组件默认值。
      map.scene.splitPosition = 0.25
      viewer.value = map
      Object.assign(window, { nativeViewer: map })
    })
    return () => {
      const map = viewer.value
      return [
        h('button', { onClick: () => { toolsVisible.value = false } }, '卸载原生工具'),
        h('button', { onClick: () => { curtainVisible.value = false } }, '关闭卷帘'),
        h('div', { id: 'native-map', style: 'width:720px;height:420px' }),
        map && curtainVisible.value ? h(CesiumCurtain, {
          viewer: map, left: map.imageryLayers.get(0), right: map.imageryLayers.get(1),
        }) : null,
        map && toolsVisible.value ? h(MapPick, { options: createCesiumPickOptions(map) }) : null,
        map && toolsVisible.value ? h(MapDraw, { factory: () => createCesiumDrawAdapter(map) }) : null,
      ]
    }
  },
})).mount('#app')
