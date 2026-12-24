import type {
  ConvectionTimeInput,
  StormCategoryCode,
  StormClassifyCode,
  StormForecastHorizon,
  StormForecastItem,
  StormForecastOption,
  StormIdentifyDetailItem,
  StormIdentifyFieldMeta,
  StormIdentifyItem,
  StormTracePath,
  StormTwinkleThresholds,
  StormTypeOption,
} from './types'

export const STORM_TYPES: StormTypeOption[] = [
  { label: '强降水', value: 'HR' },
  { label: '大风', value: 'RG' },
  { label: '冰雹', value: 'HA' },
  { label: '龙卷', value: 'TVS' },
]

export const STORM_TYPE_LIST: Array<{ label: string; value: StormClassifyCode }> = [
  { label: '强降水', value: 'HR' },
  { label: '大风', value: 'RG' },
  { label: '冰雹', value: 'HA' },
  { label: '龙卷', value: 'TVS' },
  { label: '闪电', value: 'THUNDER' },
  { label: '下击暴流', value: 'DSS' },
  { label: '冰雹、降水', value: 'HRHA' },
  { label: '大风、降水', value: 'HRRG' },
  { label: '冰雹、大风', value: 'HARG' },
  { label: '冰雹、大风、降水', value: 'HRHARG' },
]

export const DEFAULT_FORECAST_OPTIONS: StormForecastOption[] = [
  { label: '未来1h预测', value: '00060' },
  { label: '未来2h预测', value: '00120' },
]

export const DEFAULT_TWINKLE_THRESHOLDS: StormTwinkleThresholds = {
  HR: 75,
  RG: 75,
  HA: 75,
  TVS: 90,
}

export const STORM_IDENTIFY_FIELDS: StormIdentifyFieldMeta[] = [
  { label: '分类灾害', value: 'classify', unit: '', type: '' },
  { label: '面积', value: 'area', unit: '(km^2)', type: '' },
  { label: '回波均值', value: 'DBZMEAN', unit: '(dbz)', type: '' },
  { label: '回波最大值', value: 'DBZM', unit: '(dbz)', type: '' },
  { label: '最大回波高度', value: 'HZ', unit: '(km)', type: '' },
  { label: '质心高度', value: 'HGTM', unit: '(km)', type: '' },
  { label: '强冰雹概率', value: 'POSH', unit: '(%)', type: '' },
  { label: '强降水概率', value: 'HR', unit: '%', type: 'HR' },
  { label: '大风概率', value: 'RG', unit: '%', type: 'RG' },
  { label: '冰雹概率', value: 'HA', unit: '%', type: 'HA' },
  { label: '龙卷概率', value: 'TVS', unit: '%', type: 'TVS' },
  { label: '雷电概率', value: 'THUNDER', unit: '%', type: 'THUNDER' },
  { label: '降水强度', value: 'rainfallIntensity', unit: 'mm/h', type: 'HR' },
  { label: '大风强度', value: 'windIntensity', unit: 'm/s', type: 'RG' },
  { label: '最大冰雹尺寸', value: 'MEHS', unit: 'in', type: 'HA' },
  { label: '龙卷等级', value: 'TVSIntensity', unit: 'EF等级', type: 'TVS' },
]

const DETAIL_WHITELIST = new Set([
  'classify',
  'HR',
  'rainfallIntensity',
  'RG',
  'windIntensity',
  'HA',
  'TVS',
  'TVSIntensity',
  'THUNDER',
  'THUNDERIntensity',
  'MEHS',
  'center',
])

function roundTo(value: unknown, digits = 1): number | string {
  const num = Number(value)
  if (!Number.isFinite(num)) return '-'
  const factor = 10 ** digits
  return Math.round(num * factor) / factor
}

/** 统一转换时间输入。 */
export function normalizeConvectionTime(input: ConvectionTimeInput | number): Date {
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

/** 根据各灾害概率（0~1）计算强对流分类编码。 */
export function classifyStormType(item: Record<string, unknown>): StormClassifyCode {
  const thunder = Number(item.THUNDERAcc ?? 0)
  const tvs = Number(item.TVSAcc ?? 0)
  const rg = Number(item.RGAcc ?? 0)
  const ha = Number(item.HAAcc ?? 0)
  const hr = Number(item.HRAcc ?? 0)

  if (thunder >= 0.6) return 'THUNDER'
  if (tvs >= 0.9) return 'TVS'
  if (rg >= 0.6) {
    if (ha >= 0.75) return hr >= 0.6 ? 'HRHARG' : 'HARG'
    return hr >= 0.6 ? 'HRRG' : 'RG'
  }
  if (ha >= 0.75) return hr >= 0.6 ? 'HRHA' : 'HA'
  if (hr >= 0.6) return 'HR'
  return ''
}

/** 获取分类编码对应的中文标签。 */
export function getStormClassifyLabel(code: StormClassifyCode): string {
  return STORM_TYPE_LIST.find((item) => item.value === code)?.label ?? code
}

/**
 * 解析强对流识别数据：支持直接传入已解析数组，或传入后端原始 JSON（按 `data['40']` 结构解析）。
 */
export function parseStormIdentifyData(
  raw: StormIdentifyItem[] | Record<string, unknown> | null | undefined,
): StormIdentifyItem[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.filter((item) => item && item.classify && item.classify !== 'NM')
  }

  const bucket = (raw['40'] ?? raw) as Record<string, Record<string, unknown>>
  if (!bucket || typeof bucket !== 'object') return []

  return Object.values(bucket)
    .map((item): StormIdentifyItem | null => {
      if (!item || typeof item !== 'object') return null
      const classify =
        typeof item.classify === 'string' && item.classify
          ? item.classify
          : classifyStormType(item)
      if (!classify || classify === 'NM') return null

      const centroid = Array.isArray(item.centroid) ? (item.centroid as Array<[number, number]>) : []
      const futureCentroid = Array.isArray(item.futureCentroid)
        ? (item.futureCentroid as Array<[number, number]>)
        : []
      const maxDbzIndex = Array.isArray(item.maxDbzIndex) ? item.maxDbzIndex : []

      return {
        classify,
        center: (Array.isArray(item.center) ? item.center : centroid[0] ?? [0, 0]) as [number, number],
        historyCenters:
          futureCentroid.length >= 2
            ? [futureCentroid[0], futureCentroid[1]]
            : (item.historyCenters as Array<[number, number]> | undefined),
        area: roundTo(item.area, 1),
        DBZMEAN: roundTo(item.meanIntensity ?? item.DBZMEAN, 1),
        DBZM: roundTo(item.maxDbzBbox ?? item.DBZM, 1),
        HR: item.HRAcc != null ? roundTo(Number(item.HRAcc) * 100, 1) : (item.HR as number | string) ?? '-',
        HA: item.HAAcc != null ? roundTo(Number(item.HAAcc) * 100, 1) : (item.HA as number | string) ?? '-',
        RG: item.RGAcc != null ? roundTo(Number(item.RGAcc) * 100, 1) : (item.RG as number | string) ?? '-',
        TVS: item.TVSAcc != null ? roundTo(Number(item.TVSAcc) * 100, 1) : (item.TVS as number | string) ?? '-',
        THUNDER:
          item.THUNDERAcc != null
            ? roundTo(Number(item.THUNDERAcc) * 100, 1)
            : (item.THUNDER as number | string) ?? '-',
        HZ: roundTo(maxDbzIndex[0] ?? item.HZ, 1),
        HGTM: roundTo(item.massHgt ?? item.HGTM, 1),
        POSH: roundTo(item.POSH, 1),
        MEHS: roundTo(item.MEHS, 1),
        rainfallIntensity: item.rainfallIntensity != null ? roundTo(item.rainfallIntensity, 1) : '-',
        windIntensity: item.windIntensity != null ? roundTo(item.windIntensity, 1) : '-',
        TVSIntensity: item.TVSIntensity != null ? roundTo(item.TVSIntensity, 1) : '-',
        THUNDERIntensity: item.THUNDERIntensity != null ? roundTo(item.THUNDERIntensity, 1) : '-',
        outline: item.outline as StormIdentifyItem['outline'],
      }
    })
    .filter((item): item is StormIdentifyItem => Boolean(item))
}

/** 按勾选的强对流灾害类型过滤识别数据。 */
export function filterStormIdentifyByTypes(
  items: StormIdentifyItem[],
  selectedTypes: StormCategoryCode[],
): StormIdentifyItem[] {
  if (!selectedTypes.length) return []
  return items.filter(({ classify }) =>
    selectedTypes.some((type) => classify.includes(type)),
  )
}

/** 按闪烁阈值拆分为普通组与闪烁高亮组。 */
export function splitTwinkleStorms(
  items: StormIdentifyItem[],
  thresholds: Partial<StormTwinkleThresholds> = {},
): { defaultData: StormIdentifyItem[]; twinkleData: StormIdentifyItem[] } {
  const merged = { ...DEFAULT_TWINKLE_THRESHOLDS, ...thresholds }
  const defaultData: StormIdentifyItem[] = []
  const twinkleData: StormIdentifyItem[] = []

  for (const item of items) {
    const hr = Number(item.HR)
    const rg = Number(item.RG)
    const ha = Number(item.HA)
    const tvs = Number(item.TVS)
    const shouldTwinkle =
      (Number.isFinite(hr) && hr >= merged.HR) ||
      (Number.isFinite(rg) && rg >= merged.RG) ||
      (Number.isFinite(ha) && ha >= merged.HA) ||
      (Number.isFinite(tvs) && tvs >= merged.TVS)
    if (shouldTwinkle) {
      twinkleData.push(item)
    } else {
      defaultData.push(item)
    }
  }

  return { defaultData, twinkleData }
}

/** 生成强对流识别点击详情字段列表。 */
export function buildStormIdentifyDetail(item: StormIdentifyItem): StormIdentifyDetailItem[] {
  return Object.entries(item)
    .filter(([key]) => DETAIL_WHITELIST.has(key))
    .map(([key, value]) => {
      const meta = STORM_IDENTIFY_FIELDS.find((field) => field.value === key)
      return {
        key,
        value: key === 'classify' ? getStormClassifyLabel(String(value)) : value,
        label: meta?.label || key,
        type: meta?.type || key,
        unit: meta?.unit || '',
      }
    })
}

/**
 * 解析强对流追踪数据：支持直接传入路径数组，或传入后端原始 JSON（按 `TraceData[].centroid` 提取）。
 */
export function parseStormTraceData(
  raw: StormTracePath[] | Record<string, unknown> | null | undefined,
): StormTracePath[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.filter((path) => Array.isArray(path) && path.length > 1)
  }

  return Object.values(raw)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .filter((item) => item.classify !== 'NM')
    .map((item) => {
      const traceData = item.TraceData
      if (!traceData || typeof traceData !== 'object') return []
      return Object.values(traceData as Record<string, { centroid?: [number, number] }>)
        .map((node) => node?.centroid)
        .filter((coord): coord is [number, number] => Array.isArray(coord) && coord.length >= 2)
    })
    .filter((path) => path.length > 1)
}

/**
 * 解析强对流预测数据：支持直接传入预测项数组，或传入后端原始 JSON（按 `oneS` / `twoS` 提取）。
 */
export function parseStormForecastData(
  raw: StormForecastItem[] | Record<string, unknown> | null | undefined,
  horizon: Exclude<StormForecastHorizon, ''>,
): StormForecastItem[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw
      .map((item) => ({
        ...item,
        boundarys: item.boundarys ?? item.outline,
      }))
      .filter((item) => item.classify && item.classify !== 'NM')
  }

  const bucket = (horizon === '00060' ? raw.oneS : raw.twoS) as Record<string, Record<string, unknown>> | undefined
  if (!bucket || typeof bucket !== 'object') return []

  return Object.values(bucket)
    .map((item): StormForecastItem | null => {
      if (!item || typeof item !== 'object') return null
      const classify =
        typeof item.classify === 'string' && item.classify
          ? item.classify
          : classifyStormType(item)
      if (!classify || classify === 'NM') return null
      return {
        ...item,
        classify,
        boundarys: item.boundarys ?? item.outline,
      }
    })
    .filter((item): item is StormForecastItem => Boolean(item))
}
