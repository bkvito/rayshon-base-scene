import type { Viewer } from 'cesium'
import type { ComputedRef, Ref } from 'vue'
import type { BasemapBinding, BasemapConfig, BasemapOption } from '@rayshon/map-switcher'
import type { LegendData } from '@rayshon/color-legend'
import type { MapPickOptions } from '@rayshon/pick'
import type { InitialView } from '@rayshon/viewer'
import type { ToolbarVisibility } from '@rayshon/toolbar'

// 透传字段以能力包的公开声明为准，组合包构建时将引用到的声明一并交付。
export type { InitialView } from '@rayshon/viewer'
export type { BasemapBinding, BasemapConfig, BasemapOption, LayerStyle, TileSource, WindySource } from '@rayshon/map-switcher'
export type { LegendData, LegendStop } from '@rayshon/color-legend'
export type { MapPickOptions, PickContext, PickPoint, PickResult } from '@rayshon/pick'
export type { ToolbarVisibility } from '@rayshon/toolbar'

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
  timeline?: boolean
}

// 自定义工具栏借用场景已有的操作接口，Viewer 的销毁与底图资源仍由场景负责。
export interface SceneToolbarSlot {
  viewer?: Viewer
  basemap: BasemapBinding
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

export interface RayshonMapProps extends MapTimelineProps {
  canvasTarget?: string | HTMLElement
  initialView?: InitialView
  basemapConfig?: BasemapConfig
  basemapOptions?: BasemapOption[]
  initialBasemap?: string
  visibility?: MapVisibility
  toolbarVisibility?: ToolbarVisibility
  layers?: readonly MapLayerConfig[]
}
