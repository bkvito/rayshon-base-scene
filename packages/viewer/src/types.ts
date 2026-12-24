import type { Viewer } from 'cesium'
import type { MaybeRefOrGetter, Ref } from 'vue'

// ViewerPlugin 描述插件的静态安装入口，独立定义于本包，避免外部打包 .d.ts 时依赖无类型声明的 rayshon-cesium-expander。
export interface ViewerPlugin {
  install(viewer: Viewer, register: (name: string, instance: unknown) => void): void
}

// 相机位置使用 WGS84，经纬度单位为度，高度单位为米。
export interface InitialView {
  longitude: number
  latitude: number
  height: number
}

// 透传给 ExpanderViewer 构造函数的选项集合（在 Cesium 原生选项基础上附带 coverage 扩展字段）。
export type ExpanderViewerOptions = Viewer.ConstructorOptions & { coverage?: unknown[] }

export interface UseRayshonViewerOptions {
  /** 初始相机视角，支持普通对象、Ref 或 getter 函数。 */
  initialView?: MaybeRefOrGetter<InitialView | undefined>
  /** 覆盖默认的 ExpanderViewer 构造配置。 */
  viewerOptions?: ExpanderViewerOptions
  /** 自定义完整插件列表；未传入时安装默认 6 个内置插件。 */
  plugins?: readonly ViewerPlugin[]
  /** 在默认插件列表之后追加的扩展插件（仅在未传 plugins 时生效）。 */
  extraPlugins?: readonly ViewerPlugin[]
  /** 是否开启 ExpanderViewer 调试模式，默认 false。 */
  debug?: boolean
  /** 相机最小缩放距离（米），默认 200。 */
  minimumZoomDistance?: number
}

export interface UseRayshonViewerReturn {
  ready: Readonly<Ref<boolean>>
  error: Readonly<Ref<string>>
  viewerRef: Readonly<Ref<Viewer | undefined>>
  resetView: () => void
  lookDown: () => void
}

export interface RayshonViewerProps {
  initialView?: InitialView
  viewerOptions?: ExpanderViewerOptions
  plugins?: readonly ViewerPlugin[]
  extraPlugins?: readonly ViewerPlugin[]
  debug?: boolean
  minimumZoomDistance?: number
  ariaLabel?: string
}

export interface RayshonViewerSlot {
  viewer?: Viewer
  ready: boolean
  error: string
  resetView: () => void
  lookDown: () => void
}
