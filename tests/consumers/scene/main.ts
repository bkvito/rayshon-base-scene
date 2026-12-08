import { computed, createApp, defineComponent, h, ref } from 'vue'
import { CesiumTerrainProvider, type Viewer } from 'cesium'
import { BaseMap, createLocalBasemap, type BaseMapProps, type LegendData, type MapLayerConfig,
  type MapPickOptions, type SceneToolbarSlot } from '@rayshon/base-scene'
import '@rayshon/base-scene/style.css'

// 入口引用的声明缺失时，宽化后的类型会使这条期望错误失效，tsc 应报告该回归。
// @ts-expect-error layers 必须是图层配置数组。
const invalidProps: BaseMapProps = { layers: 7 }
void invalidProps

// 从安装包检查图层适配器的输入与返回值，图例和拾取配置可直接使用场景导出的能力类型。
const layers: MapLayerConfig[] = [{
  key: 'clock', label: '当前时次', group: '验收', defaultEnabled: false,
  setup(enabled, { viewerRef, currentTime }) {
    const legend = ref<LegendData>({ name: '当前时次' })
    const pickOptions = computed<MapPickOptions | undefined>(() => enabled.value ? {
      target: () => viewerRef.value?.canvas,
      resolve: () => ({ rows: [{ label: '时次', value: currentTime.value?.toISOString() ?? '—' }] }),
    } : undefined)
    return { legend, pickOptions }
  },
}]

// 直接保存 viewer-ready 实参，供浏览器检查两个原生实例的身份、图层和销毁状态。
const viewers: Viewer[] = []
Object.assign(window, {
  sceneViewers: viewers,
  hasTestTerrain: () => viewers[0]?.terrainProvider instanceof CesiumTerrainProvider,
})
createApp(defineComponent({
  setup() {
    const showFirst = ref(true)
    const showToolbar = ref(false)
    const customToolbar = ref(false)
    const config = { ...createLocalBasemap(), terrainUrl: '/terrain/' }
    function panel(index: number) {
      // 两个场景使用相同主题但不同 Viewer；左侧从完全没有工具栏的状态启动。
      return h('section', { key: index, 'data-map': index, style: 'position:relative;width:49vw;height:510px;--base-map-panel:rgb(24,45,69)' }, [
        h(BaseMap, {
          layers,
          basemapConfig: index === 0 ? config : undefined,
          visibility: { toolbar: index === 1 || showToolbar.value },
          onViewerReady: (viewer: Viewer) => { viewers[index] = viewer },
        }, index === 0 && customToolbar.value ? {
          toolbar: ({ basemap }: SceneToolbarSlot) => h('button', {
            onClick: () => basemap.select('local'),
          }, '自定义工具栏切换本地底图'),
        } : undefined),
      ])
    }
    return () => [
      h('button', { onClick: () => { showFirst.value = false } }, '卸载第一张地图'),
      h('button', { onClick: () => { showToolbar.value = !showToolbar.value } }, '切换第一张工具栏'),
      h('button', { onClick: () => { customToolbar.value = !customToolbar.value } }, '替换第一张工具栏'),
      h('div', { style: 'display:flex' }, [showFirst.value ? panel(0) : null, panel(1)]),
    ]
  },
})).mount('#app')
