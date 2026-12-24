import { createApp, defineComponent, h, ref } from 'vue'
import { MapToolbar, type ToolbarItem } from '@rayshon/toolbar'
import { Timeline } from '@rayshon/timeline'
import { ColorBar } from '@rayshon/color-legend'
import { SelectedLayersPanel } from '@rayshon/selected-layers'
import { SideMenuDrawer } from '@rayshon/side-menu'
import '@rayshon/toolbar/style.css'
import '@rayshon/timeline/style.css'
import '@rayshon/color-legend/style.css'
import '@rayshon/selected-layers/style.css'
import '@rayshon/side-menu/style.css'

const app = createApp(defineComponent({
  setup() {
    // 从组件实际发出的标识判断按钮可用，避免只验证静态 HTML。
    const activated = ref('')
    return () => [
      h('div', { style: 'position:relative;margin-top:200px' }, [
        h(MapToolbar, { onActivate: (item: ToolbarItem) => { activated.value = item.value } }),
      ]),
      h('output', activated.value),
      h(SelectedLayersPanel, { items: {} }),
      h('div', { style: 'position:relative;margin-top:240px' }, [h(Timeline)]),
    ]
  },
}))
// 在同一个纯 Vue 应用中注册独立界面包，使生产构建也检查它们的 JS 与样式入口。
app.component('Timeline', Timeline)
app.component('ColorBar', ColorBar)
app.component('SelectedLayersPanel', SelectedLayersPanel)
app.component('SideMenuDrawer', SideMenuDrawer)
app.mount('#app')
