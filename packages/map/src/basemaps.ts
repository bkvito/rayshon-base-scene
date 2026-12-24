import { defaultBasemaps } from '@rayshon/map-switcher'
import { buildModuleUrl } from 'cesium'
import type { BasemapConfig, BasemapOption } from './types'

export function createLocalBasemap(): BasemapConfig {
  // 在地图挂载时解析资源地址，使独立项目可以先配置 Cesium 静态资源目录。
  return { tiles: { local: { typeMap: 'gaode', tile: buildModuleUrl('Assets/Textures/NaturalEarthII') } } }
}

export function createBasemapOptions(config: BasemapConfig): BasemapOption[] {
  const options: BasemapOption[] = []
  if (config.tiles.local) {
    options.push({
      value: 'local',
      label: '本地底图',
      thumbnail: buildModuleUrl('Assets/Textures/NaturalEarthII/0/0/0.jpg'),
    })
  }
  // 只列出已配置的数据源。单色底图由地图自身绘制，始终可用。
  return options.concat(defaultBasemaps.filter(option => option.kind === 'color' || (option.value === 'windy'
    ? !!config.windy
    : !!config.tiles[option.value])))
}
