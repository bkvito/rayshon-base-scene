import type {
  IsosurfaceTimeInput,
  IsosurfaceTimelineController,
  IsosurfaceUrlResolver,
  ProductUrlResolverOptions,
  TimelineEngineLike,
} from './types'

/** 将多种时间输入统一转换为 Date；无效值返回当前时间。 */
export function normalizeIsosurfaceTime(input: IsosurfaceTimeInput | number): Date {
  if (input instanceof Date) return new Date(input.getTime())
  if (typeof input === 'number' || typeof input === 'string') {
    const parsed = new Date(input)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  if (input && typeof input === 'object' && 'toDate' in input && typeof input.toDate === 'function') {
    const parsed = input.toDate()
    if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) return new Date(parsed.getTime())
  }
  return new Date()
}

/**
 * 将时间按指定分钟步长向下取整（默认 6 分钟，常用于雷达体扫时次兜底）。
 */
export function getNearestIntervalTime(time: IsosurfaceTimeInput | number, intervalMinutes = 6): Date {
  const date = normalizeIsosurfaceTime(time)
  const step = Math.max(1, Math.floor(intervalMinutes))
  const minutes = date.getMinutes()
  const alignedMinutes = minutes - (minutes % step)
  date.setMinutes(alignedMinutes, 0, 0)
  return date
}

/** 格式化为本地时间片段（YYYYMMDD 与 YYYYMMDDHHmm），方便拼接雷达产品路径。 */
export function formatCompactDateParts(time: Date): {
  YYYY: string
  MM: string
  DD: string
  HH: string
  mm: string
  YYYYMMDD: string
  YYYYMMDDHHmm: string
} {
  const pad = (value: number) => String(value).padStart(2, '0')
  const YYYY = String(time.getFullYear())
  const MM = pad(time.getMonth() + 1)
  const DD = pad(time.getDate())
  const HH = pad(time.getHours())
  const mm = pad(time.getMinutes())
  return {
    YYYY,
    MM,
    DD,
    HH,
    mm,
    YYYYMMDD: `${YYYY}${MM}${DD}`,
    YYYYMMDDHHmm: `${YYYY}${MM}${DD}${HH}${mm}`,
  }
}

/**
 * 将 @rayshon/timeline 的 TimelineEngine 或宿主自定义控制器适配为等值面面板标准 timeline 协议。
 */
export function createTimelineController(
  source: IsosurfaceTimelineController | TimelineEngineLike,
  isPlayingOverride?: () => boolean,
): IsosurfaceTimelineController {
  if ('resume' in source && typeof source.resume === 'function') {
    const controller = source
    return {
      isPlaying: () => (isPlayingOverride ? isPlayingOverride() : controller.isPlaying()),
      pause: () => controller.pause(),
      resume: () => controller.resume(),
    }
  }

  const engine = source as TimelineEngineLike
  return {
    isPlaying: () => {
      if (isPlayingOverride) return isPlayingOverride()
      if (typeof engine.isPlaying === 'function') return Boolean(engine.isPlaying())
      return Boolean(engine.isPlaying)
    },
    pause: () => engine.pause(),
    resume: () => engine.play(),
  }
}

function joinBaseUrl(baseUrl: string | undefined, path: string): string {
  if (!baseUrl) return path
  if (/^https?:\/\//i.test(path)) return path
  const normalizedBase = baseUrl.replace(/\/+$/, '')
  const normalizedPath = path.replace(/^\/+/, '')
  return `${normalizedBase}/${normalizedPath}`
}

/**
 * 构建无业务 Store 依赖的产品 URL 解析器。
 * 优先按宿主可用时次匹配；若未配置或未命中，则回退到按步长向下取整的整点时间。
 */
export function createProductUrlResolver(options: ProductUrlResolverOptions): IsosurfaceUrlResolver {
  const step = options.fallbackIntervalMinutes ?? 6

  return (time: Date) => {
    const baseDate = normalizeIsosurfaceTime(time)
    let targetTime: Date | null = null

    if (options.getActiveTimes && options.matchTime) {
      const activeTimes = options.getActiveTimes()
      if (activeTimes.length > 0) {
        const matched = options.matchTime(baseDate, activeTimes)
        if (matched != null) {
          targetTime = normalizeIsosurfaceTime(matched)
        }
      }
    }

    const finalTime = targetTime ?? getNearestIntervalTime(baseDate, step)
    return joinBaseUrl(options.baseUrl, options.buildPath(finalTime))
  }
}
