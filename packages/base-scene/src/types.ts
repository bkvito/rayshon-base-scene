import type { Viewer } from 'cesium'
import type { ComputedRef, Ref } from 'vue'

// 相机位置使用 WGS84，经纬度单位为度，高度单位为米。
export interface InitialView {
  longitude: number
  latitude: number
  height: number
}

export interface BasemapOption {
  value: string
  label: string
  thumbnail: string
  kind?: 'map' | 'color'
  disabled?: boolean
}

export interface LayerStyle {
  brightness?: number
  contrast?: number
  hue?: number
  saturation?: number
  gamma?: number
  alpha?: number
}

export interface TileSource {
  tile: string
  tileLabel?: string
  typeMap?: string
  format?: string
  formatLabel?: string
  params?: Record<string, unknown>
  style?: LayerStyle
}

export interface WindySource {
  // tiles 按数组顺序铺设水系影像，样式只作用于对应的瓦片图层。
  tiles: Array<{ url: string; maximumLevel?: number; style?: LayerStyle }>
  backgroundColor?: string
  labels?: {
    tileSize?: number
    baseFontSize?: number
    fontWeight?: number
    fontColor?: string
    maximumLevel?: number
    minimumLevel?: number
    load?: (x: number, y: number, level: number) => Promise<Array<{
      name: string
      lon: number
      lat: number
      type?: string
    }>>
  }
}

export interface BasemapConfig {
  // tiles 以底图标识索引服务，为工具栏提供各项切换的数据源。
  tiles: Record<string, TileSource>
  terrainUrl?: string
  windy?: WindySource
  showLabels?: boolean
  showWindyLabels?: boolean
}

export interface LegendStop {
  id?: string
  color?: string
  value?: string | number
  label?: string | number
  textDescription?: string | number
  // checked 为 false 时过滤该色阶，保留端点以维持相邻色阶的区间。
  checked?: boolean
  skipValue?: boolean
  type?: string
}

export interface LegendData {
  name?: string
  unit?: string
  mode?: string
  list?: readonly LegendStop[]
  itemHeight?: string
  group?: string
  colorKey?: string
  showGradient?: boolean
}

export interface PickPoint {
  x: number
  y: number
}

export interface PickContext {
  // position 使用画布内 CSS 像素，clientPosition 用于把结果面板定位到视口。
  position: PickPoint
  clientPosition: PickPoint
  signal: AbortSignal
}

export interface PickResult {
  title?: string
  rows: readonly { id?: string; label: string; value: string | number; unit?: string }[]
}

export interface MapPickOptions {
  target: HTMLElement | null | (() => HTMLElement | null | undefined)
  resolve: (context: PickContext) => PickResult | null | Promise<PickResult | null>
  revision?: unknown
  pinOnClick?: boolean
  captureAnchor?: (position: PickPoint) => unknown
  projectAnchor?: (anchor: unknown) => PickPoint | null | undefined
  subscribeViewChange?: (refresh: () => void) => () => void
}

export interface MapLayerContext {
  // viewerRef 在地图就绪或释放时更新，适配器据此绑定和清理自己的渲染资源。
  viewerRef: Readonly<Ref<Viewer | undefined>>
  currentTime: Readonly<Ref<Date | null>>
}

export interface MapLayerConfig {
  key: string
  label: string
  group: string
  defaultEnabled: boolean
  defaultChecked?: boolean
  // 每次组件挂载安装一次；返回的图例允许用户回写勾选状态。
  setup?: (enabled: ComputedRef<boolean>, context: MapLayerContext) => {
    legend?: Ref<LegendData>
    error?: Readonly<Ref<string>>
    pickOptions?: Readonly<Ref<MapPickOptions | undefined>>
  }
}

export interface MapVisibility {
  legend?: boolean
  toolbar?: boolean
  selectedLayers?: boolean
}

// 用工具标识控制对应按钮。省略的项默认显示，宿主可以只配置需要隐藏的项。
export interface ToolbarVisibility {
  restoreView?: boolean
  topView?: boolean
  ranging?: boolean
  mouseValue?: boolean
  drawTool?: boolean
  map?: boolean
  fullScreen?: boolean
}

export interface TimelineChange {
  currentTime: Date
  baseTime: Date
  isFuture: boolean
}

export interface TimelineRange {
  // 范围值沿用时间轴引擎的 Unix 秒，供宿主查询可用时次。
  startTime: number
  stopTime: number
}

export interface MapTimelineProps {
  /** 时间轴初始显示范围，单位为秒，仅接受下拉框已有档位。 */
  initialScopeSeconds?: number
  latestTime?: Date
  modelValue?: Date
  forecast?: boolean
  canAdvance?: () => boolean
}

export interface BaseMapProps extends MapTimelineProps {
  canvasTarget?: string | HTMLElement
  initialView?: InitialView
  basemapConfig?: BasemapConfig
  basemapOptions?: BasemapOption[]
  initialBasemap?: string
  visibility?: MapVisibility
  toolbarVisibility?: ToolbarVisibility
  layers?: readonly MapLayerConfig[]
}
