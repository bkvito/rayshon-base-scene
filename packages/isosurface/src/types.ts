import type { Viewer } from 'cesium'

/** 三维等值面面板初始展示模式。 */
export type IsosurfaceMode = 'isosurface' | 'volume'

/** 经纬度边界范围：[west, south, east, north]。 */
export type IsosurfaceBounds = [number, number, number, number]

/** 支持的时间输入格式（Date、ISO/时间字符串或带 toDate 方法的对象如 dayjs）。 */
export type IsosurfaceTimeInput = Date | string | { toDate(): Date } | null

/** 区域框选工具构造函数或实例（如 rayshon-cesium-expander 提供的 BoxArea）。 */
export type IsosurfaceBoxAreaClass = unknown

/** 事件触发器（如 rayshon-cesium-expander 提供的 newTrigger）。 */
export type IsosurfaceTrigger = unknown

/** 面板与宿主时间轴联动所需的最小控制协议。 */
export interface IsosurfaceTimelineController {
  isPlaying: () => boolean
  pause: () => void
  resume: () => void
}

/** 兼容 @rayshon/timeline TimelineEngine 风格的最小接口。 */
export interface TimelineEngineLike {
  isPlaying?: boolean | (() => boolean)
  play: () => void
  pause: () => void
}

/** 根据数据 URL 拉取二进制或结构化产品数据的函数。 */
export type IsosurfaceDataRequester = (url: string, signal?: AbortSignal) => Promise<unknown>

/** 根据时间生成产品数据 URL 的解析函数。 */
export type IsosurfaceUrlResolver = (time: Date) => string

/** 完整三维等值面/体渲染/风场面板 Props。 */
export interface CesiumIsosurfaceProps {
  /** Cesium Viewer 实例；支持延迟传入，未就绪时不挂载底层渲染。 */
  viewer?: Viewer | null
  /** 区域框选工具类（如 rayshon-cesium-expander 的 BoxArea）。 */
  boxAreaClass?: IsosurfaceBoxAreaClass | null
  /** 当前展示时间。 */
  currentTime?: IsosurfaceTimeInput
  /** 回波/体数据加载函数。 */
  requestData: IsosurfaceDataRequester
  /** 回波/体数据 URL 生成函数。 */
  getUrlForTime: IsosurfaceUrlResolver
  /** 可选：三维风场数据加载函数。 */
  requestWindData?: IsosurfaceDataRequester | null
  /** 可选：三维风场数据 URL 生成函数。 */
  getWindUrlForTime?: IsosurfaceUrlResolver | null
  /** 可选：时间轴联动控制器。 */
  timeline?: IsosurfaceTimelineController | null
  /** 平滑迭代次数，默认 2。 */
  smoothIterations?: number
  /** 可选：Cesium 交互触发器（如 newTrigger）。 */
  trigger?: IsosurfaceTrigger | null
  /** 初始显示模式，默认 'isosurface'。 */
  initialMode?: IsosurfaceMode
}

/** 纯三维等值面面板 Props（不含体渲染与风场联动）。 */
export interface CesiumPureIsosurfaceProps {
  /** Cesium Viewer 实例；支持延迟传入，未就绪时不挂载底层渲染。 */
  viewer?: Viewer | null
  /** 区域框选工具类（如 rayshon-cesium-expander 的 BoxArea）。 */
  boxAreaClass?: IsosurfaceBoxAreaClass | null
  /** 当前展示时间。 */
  currentTime?: IsosurfaceTimeInput
  /** 回波/等值面数据加载函数。 */
  requestData: IsosurfaceDataRequester
  /** 回波/等值面数据 URL 生成函数。 */
  getUrlForTime: IsosurfaceUrlResolver
  /** 可选：时间轴联动控制器。 */
  timeline?: IsosurfaceTimelineController | null
  /** 平滑迭代次数，默认 2。 */
  smoothIterations?: number
  /** 可选：Cesium 交互触发器（如 newTrigger）。 */
  trigger?: IsosurfaceTrigger | null
}

/** 构建产品 URL 解析器的配置项。 */
export interface ProductUrlResolverOptions {
  /** 产品服务根地址（如 https://example.com/products），可为空字符串。 */
  baseUrl?: string
  /** 当宿主存在可用时次列表时，返回时次列表的函数。 */
  getActiveTimes?: () => Array<Date | string | number>
  /** 自定义时次匹配函数，未命中时回退至按步长向下取整。 */
  matchTime?: (time: Date, activeTimes: Array<Date | string | number>) => Date | string | number | null | undefined
  /** 根据最终目标时间生成相对路径或完整 URL。 */
  buildPath: (targetTime: Date) => string
  /** 兜底向下取整的分钟步长，默认 6 分钟。 */
  fallbackIntervalMinutes?: number
}
