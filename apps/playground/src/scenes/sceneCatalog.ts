import { defineAsyncComponent, type Component } from 'vue'

export interface SceneEntry {
  /** 与 API 文档中的 ApiItemDoc.id 保持一致，用于 #/scene/<id> 精准跳转 */
  id: string
  /** 对应的 API 文档包 id，用于回跳 #/api/<pkgId>/<id> */
  pkgId: string
  pkgName: string
  label: string
  title: string
  summary: string
  component: Component
}

export const DEFAULT_SCENE_ID = 'BaseMap'

export const SCENE_CATALOG: SceneEntry[] = [
  {
    id: 'BaseMap',
    pkgId: 'base-scene',
    pkgName: '@rayshon/base-scene',
    label: 'BaseMap',
    title: 'BaseMap 完整地图场景',
    summary: '集成 Cesium 地球、图层注册、时间轴、色标图例过滤与格点拾取的综合场景容器。',
    component: defineAsyncComponent(() => import('./BaseMapScene.vue')),
  },
]

export function findSceneById(id?: string): SceneEntry {
  if (!id) return SCENE_CATALOG[0]
  return SCENE_CATALOG.find((item) => item.id === id) ?? SCENE_CATALOG[0]
}
