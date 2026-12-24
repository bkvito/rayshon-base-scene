import { defineAsyncComponent, type Component } from 'vue'

export interface SceneSourceFile {
  /** Tab 显示的文件名 */
  name: string
  /** 相对于 playground/src 的展示路径 */
  path: string
  /** Shiki 语法高亮语言标识 */
  lang: 'vue' | 'typescript'
  /** 按需懒加载原始源码文本 */
  load: () => Promise<{ default: string }>
}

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
  /** 完整示例代码文件清单（主场景组件 + 依赖辅助文件） */
  sourceFiles: SceneSourceFile[]
}

const CESIUM_STAGE_SOURCE: SceneSourceFile = {
  name: 'CesiumSceneStage.vue',
  path: 'src/scenes/CesiumSceneStage.vue',
  lang: 'vue',
  load: () => import('./CesiumSceneStage.vue?raw'),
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
    sourceFiles: [
      {
        name: 'BaseMapScene.vue',
        path: 'src/scenes/BaseMapScene.vue',
        lang: 'vue',
        load: () => import('./BaseMapScene.vue?raw'),
      },
      {
        name: 'reflectivityLayer.ts',
        path: 'src/reflectivityLayer.ts',
        lang: 'typescript',
        load: () => import('../reflectivityLayer.ts?raw'),
      },
    ],
  },
  {
    id: 'useViewportScope',
    pkgId: 'base-hook',
    pkgName: '@rayshon/base-hook',
    label: 'useViewportScope',
    title: 'useViewportScope 相机视口与 LOD 层级联调',
    summary: '联合 BaseMap 时间轴与相机视口/LOD，实时请求真实视口动态切片回波并共享 AbortSignal 取消管道。',
    component: defineAsyncComponent(() => import('./ViewportScopeScene.vue')),
    sourceFiles: [
      {
        name: 'ViewportScopeScene.vue',
        path: 'src/scenes/ViewportScopeScene.vue',
        lang: 'vue',
        load: () => import('./ViewportScopeScene.vue?raw'),
      },
    ],
  },
  {
    id: 'useColorMapLayer',
    pkgId: 'base-hook',
    pkgName: '@rayshon/base-hook/platform',
    label: 'useColorMapLayer',
    title: 'useColorMapLayer 色斑栅格图层联调',
    summary: '基于 BaseMap 时间轴 + matcher/createPathParser + Worker 解码，联动加载越城 2025-12-13 12:00~13:00 共 61 个真实 .dat 回波时次。',
    component: defineAsyncComponent(() => import('./ColorMapLayerScene.vue')),
    sourceFiles: [
      {
        name: 'ColorMapLayerScene.vue',
        path: 'src/scenes/ColorMapLayerScene.vue',
        lang: 'vue',
        load: () => import('./ColorMapLayerScene.vue?raw'),
      },
      {
        name: 'echoBinary.worker.ts',
        path: 'src/echoBinary.worker.ts',
        lang: 'typescript',
        load: () => import('../echoBinary.worker.ts?raw'),
      },
    ],
  },
  {
    id: 'useWindLayer',
    pkgId: 'base-hook',
    pkgName: '@rayshon/base-hook/platform',
    label: 'useWindLayer',
    title: 'useWindLayer 风场图层联调',
    summary: '支持风羽 / 箭头 / 流线视图切换，高度层就地更新（changeHeight）与抬升高度调节。',
    component: defineAsyncComponent(() => import('./WindLayerScene.vue')),
    sourceFiles: [
      {
        name: 'WindLayerScene.vue',
        path: 'src/scenes/WindLayerScene.vue',
        lang: 'vue',
        load: () => import('./WindLayerScene.vue?raw'),
      },
    ],
  },
  {
    id: 'useIconLayer',
    pkgId: 'base-hook',
    pkgName: '@rayshon/base-hook/platform',
    label: 'useIconLayer',
    title: 'useIconLayer 图标告警图层联调',
    summary: '演示风险等级图标渲染、告警闪烁（flash）、动态增删点位与鼠标悬停弹窗/回调。',
    component: defineAsyncComponent(() => import('./IconLayerScene.vue')),
    sourceFiles: [
      {
        name: 'IconLayerScene.vue',
        path: 'src/scenes/IconLayerScene.vue',
        lang: 'vue',
        load: () => import('./IconLayerScene.vue?raw'),
      },
    ],
  },
  {
    id: 'useSingleRadarLayer',
    pkgId: 'base-hook',
    pkgName: '@rayshon/base-hook/platform',
    label: 'useSingleRadarLayer',
    title: 'useSingleRadarLayer 单站雷达体扫联调',
    summary: '基于 BaseMap 时间轴 + matcher/createPathParser + Worker 解码，联动加载 ZK413 2025-06-14 12:00~14:00 共 121 个真实单雷达 .dat 体扫时次。',
    component: defineAsyncComponent(() => import('./SingleRadarLayerScene.vue')),
    sourceFiles: [
      {
        name: 'SingleRadarLayerScene.vue',
        path: 'src/scenes/SingleRadarLayerScene.vue',
        lang: 'vue',
        load: () => import('./SingleRadarLayerScene.vue?raw'),
      },
      {
        name: 'echoBinary.worker.ts',
        path: 'src/echoBinary.worker.ts',
        lang: 'typescript',
        load: () => import('../echoBinary.worker.ts?raw'),
      },
    ],
  },
  {
    id: 'rayshonApiPrimitives',
    pkgId: 'base-hook',
    pkgName: '@rayshon/base-hook/rayshon-api',
    label: 'rayshon-api 原语',
    title: '底层 Cesium 渲染原语集合联调',
    summary: '同屏演示 useLayerPrimitive、useMark 点击回调与 useIconApi 手动注册到 scene.primitives。',
    component: defineAsyncComponent(() => import('./RayshonPrimitivesScene.vue')),
    sourceFiles: [
      {
        name: 'RayshonPrimitivesScene.vue',
        path: 'src/scenes/RayshonPrimitivesScene.vue',
        lang: 'vue',
        load: () => import('./RayshonPrimitivesScene.vue?raw'),
      },
    ],
  },
  {
    id: 'useTerrain',
    pkgId: 'map-switcher',
    pkgName: '@rayshon/map-switcher',
    label: 'useTerrain',
    title: 'useTerrain / useBasemapBinding 地形与底图绑定联调',
    summary: '演示地形开关、失败自动回退与影像/纯色底图响应式双向绑定。',
    component: defineAsyncComponent(() => import('./TerrainScene.vue')),
    sourceFiles: [
      {
        name: 'TerrainScene.vue',
        path: 'src/scenes/TerrainScene.vue',
        lang: 'vue',
        load: () => import('./TerrainScene.vue?raw'),
      },
      CESIUM_STAGE_SOURCE,
    ],
  },
  {
    id: 'BasemapSwitcher',
    pkgId: 'map-switcher',
    pkgName: '@rayshon/map-switcher',
    label: 'BasemapSwitcher',
    title: 'CesiumBasemapSwitcher 底图切换面板联调',
    summary: '在地图浮层挂载 CesiumBasemapSwitcher，并与外部 v-model 双向同步。',
    component: defineAsyncComponent(() => import('./BasemapSwitcherScene.vue')),
    sourceFiles: [
      {
        name: 'BasemapSwitcherScene.vue',
        path: 'src/scenes/BasemapSwitcherScene.vue',
        lang: 'vue',
        load: () => import('./BasemapSwitcherScene.vue?raw'),
      },
      CESIUM_STAGE_SOURCE,
    ],
  },
  {
    id: 'MapPick',
    pkgId: 'pick',
    pkgName: '@rayshon/pick',
    label: 'MapPick',
    title: 'MapPick / createCesiumPickOptions 地图拾取与格点采样',
    summary: '在 Cesium 地图上组合经纬度/Entity 拾取与 sampleGrids 格点反射率实时采样浮窗。',
    component: defineAsyncComponent(() => import('./MapPickScene.vue')),
    sourceFiles: [
      {
        name: 'MapPickScene.vue',
        path: 'src/scenes/MapPickScene.vue',
        lang: 'vue',
        load: () => import('./MapPickScene.vue?raw'),
      },
      CESIUM_STAGE_SOURCE,
    ],
  },
  {
    id: 'createCesiumDrawAdapter',
    pkgId: 'draw',
    pkgName: '@rayshon/draw/cesium',
    label: 'MapDraw / DrawAdapter',
    title: 'createCesiumDrawAdapter / MapDraw 贴地标绘联调',
    summary: '使用原生 Cesium 贴地标绘适配器支持画笔、矩形、椭圆绘制与自动锁定/恢复相机。',
    component: defineAsyncComponent(() => import('./DrawScene.vue')),
    sourceFiles: [
      {
        name: 'DrawScene.vue',
        path: 'src/scenes/DrawScene.vue',
        lang: 'vue',
        load: () => import('./DrawScene.vue?raw'),
      },
      CESIUM_STAGE_SOURCE,
    ],
  },
]

export function findSceneById(id?: string): SceneEntry {
  if (!id) return SCENE_CATALOG[0]
  return SCENE_CATALOG.find((item) => item.id === id) ?? SCENE_CATALOG[0]
}
