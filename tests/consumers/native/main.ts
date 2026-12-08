import { createApp, defineComponent, h, onMounted, ref, shallowRef } from 'vue'
import { Cartesian3, Viewer } from 'cesium'
import { MapPick } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import { MapDraw } from '@rayshon/draw'
import { createCesiumDrawAdapter } from '@rayshon/draw/cesium'
import '@rayshon/pick/style.css'
import '@rayshon/draw/style.css'
import 'cesium/Build/Cesium/Widgets/widgets.css'

createApp(defineComponent({
  setup() {
    const viewer = shallowRef<Viewer>()
    const toolsVisible = ref(true)
    onMounted(() => {
      const map = new Viewer('native-map', {
        baseLayer: false, baseLayerPicker: false, geocoder: false,
        animation: false, timeline: false, infoBox: false, selectionIndicator: false,
      })
      // 经度、纬度以度表示，高度以米表示；正对赤道可让浏览器在画布中心拾取椭球表面。
      map.camera.setView({ destination: Cartesian3.fromDegrees(0, 0, 2_000_000) })
      map.entities.add({ id: 'host-overlay' })
      viewer.value = map
      Object.assign(window, { nativeViewer: map })
    })
    return () => {
      const map = viewer.value
      return [
        h('button', { onClick: () => { toolsVisible.value = false } }, '卸载原生工具'),
        h('div', { id: 'native-map', style: 'width:720px;height:420px' }),
        map && toolsVisible.value ? h(MapPick, { options: createCesiumPickOptions(map) }) : null,
        map && toolsVisible.value ? h(MapDraw, { factory: () => createCesiumDrawAdapter(map) }) : null,
      ]
    }
  },
})).mount('#app')
