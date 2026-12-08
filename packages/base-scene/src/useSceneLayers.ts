import { computed, reactive } from 'vue'
import { useSelectedLayers, type SelectedLayerMap } from '@rayshon/vue-selected-layers'
import type { MapLayerConfig, MapLayerContext } from './types'

export function useSceneLayers(configs: readonly MapLayerConfig[], context: MapLayerContext) {
  // 目录在本次挂载内固定。唯一选择状态按业务 key 索引，未勾选仍保留条目，移除才回到可添加列表。
  const selections = reactive<SelectedLayerMap>(Object.create(null))
  function add(key: string, checked = true) {
    const config = configs.find(layer => layer.key === key)
    if (config && !selections[key]) {
      selections[key] = { label: config.label, group: config.group, checked }
    }
  }
  for (const config of configs) {
    if (config.defaultEnabled) add(config.key, config.defaultChecked ?? true)
  }
  const selected = useSelectedLayers({
    getItems: () => Object.fromEntries(Object.entries(selections).map(([key, item]) =>
      [key, { ...item, date: context.currentTime.value ?? undefined }])),
    update: (key, patch) => {
      if (selections[key]) Object.assign(selections[key], patch)
    },
    remove: key => { delete selections[key] },
  })
  const available = computed(() => configs.filter(config => !selections[config.key]))

  // 每个适配器在当前地图的 Vue 作用域内仅安装一次，切换时间或勾选通过引用传播，以免重复订阅或请求。
  const layers = configs.map(config => {
    const enabled = computed(() => selections[config.key]?.checked === true)
    return { key: config.key, enabled, ...config.setup?.(enabled, context) }
  })
  const legends = computed(() => layers.flatMap(layer =>
    layer.enabled.value && layer.legend ? [{ key: layer.key, data: layer.legend }] : []))
  // 工具栏同时接受一份拾取配置，目录顺序决定多个可见图层提供拾取时的优先级。
  const pickOptions = computed(() => layers.find(layer => layer.enabled.value && layer.pickOptions?.value)?.pickOptions?.value)
  const error = computed(() => layers.filter(layer => layer.enabled.value).map(layer => layer.error?.value).filter(Boolean).join('；'))
  return { selectedLayers: { ...selected, available, add }, legends, pickOptions, error }
}
