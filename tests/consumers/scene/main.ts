import { createApp, defineComponent, h, ref } from 'vue'
import type { Viewer } from 'cesium'
import { BaseMap, type BaseMapProps } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'

// 入口引用的声明缺失时，宽化后的类型会使这条期望错误失效，tsc 应报告该回归。
// @ts-expect-error layers 必须是图层配置数组。
const invalidProps: BaseMapProps = { layers: 7 }
void invalidProps

// 直接保存 viewer-ready 实参，供浏览器检查两个原生实例的身份、图层和销毁状态。
const viewers: Viewer[] = []
Object.assign(window, { sceneViewers: viewers })
createApp(defineComponent({
  setup() {
    const showFirst = ref(true)
    function panel(index: number) {
      return h('section', { key: index, style: 'position:relative;width:49vw;height:450px' }, [
        h(BaseMap, { onViewerReady: (viewer: Viewer) => { viewers[index] = viewer } }),
      ])
    }
    return () => [
      h('button', { onClick: () => { showFirst.value = false } }, '卸载第一张地图'),
      h('div', { style: 'display:flex' }, [showFirst.value ? panel(0) : null, panel(1)]),
    ]
  },
})).mount('#app')
