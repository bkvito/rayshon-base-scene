import type { Viewer } from 'cesium'

/** 强对流核心灾害分类编码。 */
export type StormCategoryCode = 'HR' | 'RG' | 'HA' | 'TVS' | 'THUNDER' | 'DSS'

/** 强对流组合分类编码（含单类与多灾种并发组合）。 */
export type StormClassifyCode =
  | StormCategoryCode
  | 'HRHA'
  | 'HRRG'
  | 'HARG'
  | 'HRHARG'
  | string

/** 强对流未来预测时效编码（'00060' = 未来 1h，'00120' = 未来 2h）。 */
export type StormForecastHorizon = '00060' | '00120' | ''

export interface StormTypeOption {
  label: string
  value: StormCategoryCode
}

export interface StormForecastOption {
  label: string
  value: Exclude<StormForecastHorizon, ''>
}

export interface StormIdentifyFieldMeta {
  label: string
  value: string
  unit: string
  type: string
}

/** 单条强对流识别数据（可直接传入 StormIdentify）。 */
export interface StormIdentifyItem {
  classify: StormClassifyCode
  center: [number, number]
  historyCenters?: Array<[number, number]>
  area?: number | string
  DBZMEAN?: number | string
  DBZM?: number | string
  HR?: number | string
  HA?: number | string
  RG?: number | string
  TVS?: number | string
  THUNDER?: number | string
  HZ?: number | string
  HGTM?: number | string
  POSH?: number | string
  MEHS?: number | string
  rainfallIntensity?: number | string
  windIntensity?: number | string
  TVSIntensity?: number | string
  THUNDERIntensity?: number | string
  outline?: number[][] | number[][][]
  [key: string]: unknown
}

/** 单条强对流追踪轨迹：由若干 [lon, lat] 质心点组成的路径。 */
export type StormTracePath = Array<[number, number]>

/** 单条强对流预测数据（可直接传入 StormForecast）。 */
export interface StormForecastItem {
  classify: StormClassifyCode
  boundarys?: unknown
  outline?: unknown
  center?: [number, number]
  [key: string]: unknown
}

/** 闪烁阈值配置（百分比 0~100）。 */
export interface StormTwinkleThresholds {
  HR: number
  RG: number
  HA: number
  TVS: number
}

/** 点击识别图标后返回的详情结构。 */
export interface StormIdentifyDetailItem {
  key: string
  value: unknown
  label: string
  type: string
  unit: string
}

export interface StormIdentifySelection {
  index: number
  coordinate: [number, number]
  item: StormIdentifyItem
  twinkle: boolean
  rawInfo: Record<string, unknown>
  data: StormIdentifyDetailItem[]
}

export interface StormIdentifyHover {
  index: number
  label: string
  item: StormIdentifyItem
  twinkle: boolean
  rawInfo: Record<string, unknown>
}

export interface StormIdentifyIconMap {
  [classify: string]: [string, string]
}

export interface StormTrackIconSet {
  lineImage: string
  pointImage: string
  pointCurrentImage: string
}

export interface StormForecastIconMap {
  [classify: string]: string
}

export type ConvectionTimeInput = Date | string | { toDate(): Date } | null

export type StormIdentifyLoader = (
  time: Date,
  signal?: AbortSignal,
) => Promise<StormIdentifyItem[] | Record<string, unknown> | null | undefined>

export type StormTraceLoader = (
  time: Date,
  signal?: AbortSignal,
) => Promise<StormTracePath[] | Record<string, unknown> | null | undefined>

export type StormForecastLoader = (
  time: Date,
  horizon: Exclude<StormForecastHorizon, ''>,
  signal?: AbortSignal,
) => Promise<StormForecastItem[] | Record<string, unknown> | null | undefined>

/** 强对流面板当前状态快照。 */
export interface ConvectionPanelState {
  identifyEnabled: boolean
  selectedStormTypes: StormCategoryCode[]
  traceEnabled: boolean
  forecastHorizon: StormForecastHorizon
}

export interface CesiumConvectionProps {
  /** Cesium Viewer 实例，支持延迟传入。 */
  viewer?: Viewer | null
  /** 面板标题，默认“强对流产品”。 */
  title?: string
  /** 当前展示时间；变化时会自动重新拉取已启用的产品。 */
  currentTime?: ConvectionTimeInput
  /** 强对流识别数据加载函数（返回已解析数组或原始 JSON 对象均可）。 */
  loadIdentify?: StormIdentifyLoader | null
  /** 强对流追踪数据加载函数（返回路径数组或原始 JSON 对象均可）。 */
  loadTrace?: StormTraceLoader | null
  /** 强对流预测数据加载函数（返回已解析数组或原始 JSON 对象均可）。 */
  loadForecast?: StormForecastLoader | null
  /** 初始是否开启强对流识别，默认 false。 */
  defaultIdentifyEnabled?: boolean
  /** 初始勾选的强对流识别分类，默认全部 4 类（HR/RG/HA/TVS）。 */
  defaultStormTypes?: StormCategoryCode[]
  /** 初始是否开启强对流追踪，默认 false。 */
  defaultTraceEnabled?: boolean
  /** 初始选中的未来预测时效，默认 ''（不开启）。 */
  defaultForecastHorizon?: StormForecastHorizon
  /** 可选：覆盖识别分类选项列表。 */
  stormTypeOptions?: StormTypeOption[]
  /** 可选：覆盖预测时效按钮列表。 */
  forecastOptions?: StormForecastOption[]
  /** 可选：闪烁判断阈值（百分比），默认 HR:75, RG:75, HA:75, TVS:90。 */
  twinkleThresholds?: Partial<StormTwinkleThresholds>
  /** 未来预测是否显示边界线，默认 true。 */
  forecastBorder?: boolean
  /** 未来预测是否填充区域，默认 false。 */
  forecastFill?: boolean
  /** 未来预测图标缩放大小，默认 20。 */
  forecastIconScale?: number
  /** 可选：自定义强对流识别图标映射。 */
  identifyIcons?: StormIdentifyIconMap
  /** 可选：自定义强对流追踪图标资源。 */
  trackIcons?: Partial<StormTrackIconSet>
  /** 可选：自定义强对流预测图标映射。 */
  forecastIcons?: StormForecastIconMap
  /** 可选：覆盖底层 StormIdentify 构造函数。 */
  stormIdentifyClass?: unknown
  /** 可选：覆盖底层 StormTrack 构造函数。 */
  stormTrackClass?: unknown
  /** 可选：覆盖底层 StormForecast 构造函数。 */
  stormForecastClass?: unknown
}
