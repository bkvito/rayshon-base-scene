import { onBeforeUnmount, shallowRef, type ShallowRef } from 'vue'
import { ScreenSpaceEventHandler, ScreenSpaceEventType, type Viewer } from 'cesium'
import { StormForecast, StormIdentify, StormTrack } from 'rayshon-cesium-expander'
import { DEFAULT_FORECAST_ICONS, DEFAULT_IDENTIFY_ICONS, DEFAULT_TRACK_ICONS } from './icons'
import {
  buildStormIdentifyDetail,
  filterStormIdentifyByTypes,
  getStormClassifyLabel,
  parseStormForecastData,
  parseStormIdentifyData,
  parseStormTraceData,
  splitTwinkleStorms,
} from './parser'
import type {
  StormCategoryCode,
  StormForecastHorizon,
  StormForecastIconMap,
  StormForecastItem,
  StormIdentifyHover,
  StormIdentifyIconMap,
  StormIdentifyItem,
  StormIdentifySelection,
  StormTracePath,
  StormTrackIconSet,
  StormTwinkleThresholds,
} from './types'

type Constructor<T = any> = new (...args: any[]) => T

/**
 * 兼容原生 Cesium.Viewer：rayshon-cesium-expander 的 StormIdentify / StormTrack
 * 内部会订阅 viewer.custom.MouseEvent；若宿主未通过 expander Viewer 包装，此处自动补齐兼容实现。
 */
function ensureViewerMouseEvent(viewer: Viewer) {
  const target = viewer as Viewer & {
    custom?: {
      MouseEvent?: {
        subscribe: (eventName: string, handler: (payload: any) => void) => () => void
        unsubscribe: (eventName: string, handler: (payload: any) => void) => void
        destroy: () => null
      }
    }
  }
  if (target.custom?.MouseEvent) return

  const handler = new ScreenSpaceEventHandler(viewer.scene.canvas)
  const events: Record<string, Array<(payload: any) => void>> = {}
  const lastMoveAt: Record<string, number> = {}

  const resolveEventType = (eventName: string) => {
    const key = (eventName === 'MOUSE_MOVE_drillPick' ? 'MOUSE_MOVE' : eventName) as keyof typeof ScreenSpaceEventType
    return ScreenSpaceEventType[key]
  }

  const dispatch = (eventName: string, payload: Record<string, unknown>) => {
    const list = events[eventName]
    if (!list) return
    for (const fn of [...list]) {
      fn({ ...payload })
    }
  }

  const bindEvent = (eventName: string) => {
    const cesiumType = resolveEventType(eventName)
    if (cesiumType === undefined) return
    handler.setInputAction((movement: any) => {
      if (eventName === 'MOUSE_MOVE' || eventName === 'MOUSE_MOVE_drillPick') {
        const now = Date.now()
        const interval = eventName === 'MOUSE_MOVE_drillPick' ? 500 : 100
        if (now - (lastMoveAt[eventName] ?? 0) < interval) return
        lastMoveAt[eventName] = now
        if (viewer.isDestroyed()) return
        const pick =
          eventName === 'MOUSE_MOVE_drillPick'
            ? viewer.scene.drillPick(movement.endPosition)
            : viewer.scene.pick(movement.endPosition)
        dispatch(eventName, { event: movement, pick })
        return
      }
      dispatch(eventName, movement ?? {})
    }, cesiumType)
  }

  const unbindEvent = (eventName: string) => {
    const cesiumType = resolveEventType(eventName)
    if (cesiumType === undefined || handler.isDestroyed()) return
    handler.removeInputAction(cesiumType)
  }

  const mouseEvent = {
    subscribe(eventName: string, callback: (payload: any) => void) {
      if (!eventName) return () => {}
      if (!events[eventName]) {
        events[eventName] = []
        bindEvent(eventName)
      }
      events[eventName].push(callback)
      return () => mouseEvent.unsubscribe(eventName, callback)
    },
    unsubscribe(eventName: string, callback: (payload: any) => void) {
      const list = events[eventName]
      if (!list) return
      const idx = list.indexOf(callback)
      if (idx >= 0) list.splice(idx, 1)
      if (list.length === 0) {
        delete events[eventName]
        unbindEvent(eventName)
      }
    },
    destroy() {
      if (!handler.isDestroyed()) handler.destroy()
      for (const key of Object.keys(events)) delete events[key]
      return null
    },
  }

  target.custom = { ...(target.custom ?? {}), MouseEvent: mouseEvent }
}

export interface StormIdentifyLayerOptions {
  icons?: StormIdentifyIconMap
  twinkleThresholds?: Partial<StormTwinkleThresholds>
  stormIdentifyClass?: unknown
  onSelect?: (selection: StormIdentifySelection | null) => void
  onDblClick?: (payload: { index: number; item: StormIdentifyItem }) => void
  onHover?: (hover: StormIdentifyHover | null) => void
}

/** 管理强对流识别普通组与闪烁高亮组两个 Cesium 图层实例。 */
export function useStormIdentifyLayer(options: StormIdentifyLayerOptions = {}) {
  let defaultEntity: any = null
  let twinkleEntity: any = null
  let defaultData: StormIdentifyItem[] = []
  let twinkleData: StormIdentifyItem[] = []
  let filteredData: StormIdentifyItem[] = []
  let defaultSelection: StormIdentifySelection | null = null
  let twinkleSelection: StormIdentifySelection | null = null
  let defaultHover: StormIdentifyHover | null = null
  let twinkleHover: StormIdentifyHover | null = null

  const items: ShallowRef<StormIdentifyItem[]> = shallowRef([])

  const icons = options.icons ?? DEFAULT_IDENTIFY_ICONS
  const IdentifyCtor = (options.stormIdentifyClass ?? StormIdentify) as Constructor

  const emitSelection = () => {
    options.onSelect?.(twinkleSelection ?? defaultSelection ?? null)
  }

  const emitHover = () => {
    options.onHover?.(twinkleHover ?? defaultHover ?? null)
  }

  const makeCheckedHandler = (isTwinkle: boolean) => (info: Record<string, any> | null) => {
    const source = isTwinkle ? twinkleData : defaultData
    let next: StormIdentifySelection | null = null
    if (info && typeof info.index === 'number' && source[info.index]) {
      const item = source[info.index]
      const globalIndex = filteredData.indexOf(item)
      next = {
        index: globalIndex >= 0 ? globalIndex : info.index,
        coordinate: item.center,
        item,
        twinkle: isTwinkle,
        rawInfo: info,
        data: buildStormIdentifyDetail(item),
      }
    }
    if (isTwinkle) {
      twinkleSelection = next
    } else {
      defaultSelection = next
    }
    emitSelection()
  }

  const makeDblClickHandler = (isTwinkle: boolean) => (index: number) => {
    const source = isTwinkle ? twinkleData : defaultData
    const item = source[index]
    if (!item) return
    const globalIndex = filteredData.indexOf(item)
    options.onDblClick?.({ index: globalIndex >= 0 ? globalIndex : index, item })
  }

  const makeHoverHandler = (isTwinkle: boolean) => (info: Record<string, any> | null) => {
    const source = isTwinkle ? twinkleData : defaultData
    let next: StormIdentifyHover | null = null
    if (info && typeof info.index === 'number' && source[info.index]) {
      const item = source[info.index]
      const globalIndex = filteredData.indexOf(item)
      next = {
        index: globalIndex >= 0 ? globalIndex : info.index,
        label: getStormClassifyLabel(item.classify),
        item,
        twinkle: isTwinkle,
        rawInfo: info,
      }
    }
    if (isTwinkle) {
      twinkleHover = next
    } else {
      defaultHover = next
    }
    emitHover()
  }

  const update = (
    viewer: Viewer | null | undefined,
    raw: StormIdentifyItem[] | Record<string, unknown> | null | undefined,
    selectedTypes: StormCategoryCode[],
    twinkleThresholds?: Partial<StormTwinkleThresholds>,
  ) => {
    const parsed = parseStormIdentifyData(raw)
    filteredData = filterStormIdentifyByTypes(parsed, selectedTypes)
    items.value = filteredData

    if (!viewer || filteredData.length === 0) {
      if (twinkleEntity) twinkleEntity.update([])
      if (defaultEntity) defaultEntity.update([])
      defaultData = []
      twinkleData = []
      return filteredData
    }

    const split = splitTwinkleStorms(filteredData, twinkleThresholds ?? options.twinkleThresholds)
    defaultData = split.defaultData
    twinkleData = split.twinkleData

    ensureViewerMouseEvent(viewer)

    if (twinkleEntity) {
      twinkleEntity.update(twinkleData)
    } else {
      twinkleEntity = new IdentifyCtor(viewer, twinkleData, {
        name: 'twinkleIdentifyDiscern',
        checkedCallback: makeCheckedHandler(true),
        doubleCallback: makeDblClickHandler(true),
        moveCallback: makeHoverHandler(true),
        icon: icons,
        zIndex: 100,
        borderLineColor: '#000',
        borderLineWidth: 4,
        isBorder: true,
        dashLength: 6,
        twinkle: true,
        distanceDisplayCondition: { near: 0, far: 700000 },
      })
    }

    if (defaultEntity) {
      defaultEntity.update(defaultData)
    } else {
      defaultEntity = new IdentifyCtor(viewer, defaultData, {
        name: 'identifyDiscern',
        checkedCallback: makeCheckedHandler(false),
        doubleCallback: makeDblClickHandler(false),
        moveCallback: makeHoverHandler(false),
        icon: icons,
        zIndex: 100,
        borderLineColor: '#000',
        borderLineWidth: 4,
        isBorder: true,
        dashLength: 6,
        distanceDisplayCondition: { near: 0, far: 700000 },
      })
    }

    return filteredData
  }

  const selectByIndex = (index: number) => {
    const target = filteredData[index]
    const defaultIndex = target ? defaultData.indexOf(target) : -1
    const twinkleIndex = target ? twinkleData.indexOf(target) : -1
    defaultEntity?.changeBillboardChecked?.(defaultIndex)
    twinkleEntity?.changeBillboardChecked?.(twinkleIndex)
  }

  const destroy = () => {
    defaultEntity?.destroy?.()
    twinkleEntity?.destroy?.()
    defaultEntity = null
    twinkleEntity = null
    defaultData = []
    twinkleData = []
    filteredData = []
    defaultSelection = null
    twinkleSelection = null
    defaultHover = null
    twinkleHover = null
    items.value = []
  }

  onBeforeUnmount(destroy)

  return {
    items,
    update,
    selectByIndex,
    destroy,
  }
}

export interface StormTrackLayerOptions {
  icons?: Partial<StormTrackIconSet>
  stormTrackClass?: unknown
  onSelect?: (payload: { index: number; path: StormTracePath }) => void
}

/** 管理强对流追踪轨迹图层。 */
export function useStormTrackLayer(options: StormTrackLayerOptions = {}) {
  let entity: any = null
  let currentPaths: StormTracePath[] = []
  const paths: ShallowRef<StormTracePath[]> = shallowRef([])

  const icons: StormTrackIconSet = { ...DEFAULT_TRACK_ICONS, ...options.icons }
  const TrackCtor = (options.stormTrackClass ?? StormTrack) as Constructor

  const update = (
    viewer: Viewer | null | undefined,
    raw: StormTracePath[] | Record<string, unknown> | null | undefined,
  ) => {
    currentPaths = parseStormTraceData(raw)
    paths.value = currentPaths

    if (!viewer) return currentPaths

    if (entity) {
      entity.update(currentPaths)
    } else if (currentPaths.length > 0) {
      ensureViewerMouseEvent(viewer)
      entity = new TrackCtor(viewer, currentPaths, {
        lineImage: icons.lineImage,
        pointImage: icons.pointImage,
        pointCurrentImage: icons.pointCurrentImage,
        checkedCallback: (index: number) => {
          const path = currentPaths[index]
          if (path) options.onSelect?.({ index, path })
        },
      })
    }

    return currentPaths
  }

  const destroy = () => {
    entity?.destroy?.()
    entity = null
    currentPaths = []
    paths.value = []
  }

  onBeforeUnmount(destroy)

  return {
    paths,
    update,
    destroy,
  }
}

export interface StormForecastLayerOptions {
  icons?: StormForecastIconMap
  iconScale?: number
  isBorder?: boolean
  isFill?: boolean
  stormForecastClass?: unknown
}

/** 管理强对流未来 1h / 2h 预测区域图层。 */
export function useStormForecastLayer(options: StormForecastLayerOptions = {}) {
  let entity: any = null
  const items: ShallowRef<StormForecastItem[]> = shallowRef([])

  const icons = options.icons ?? DEFAULT_FORECAST_ICONS
  const ForecastCtor = (options.stormForecastClass ?? StormForecast) as Constructor

  const update = (
    viewer: Viewer | null | undefined,
    raw: StormForecastItem[] | Record<string, unknown> | null | undefined,
    horizon: Exclude<StormForecastHorizon, ''>,
    renderOptions?: { isBorder?: boolean; isFill?: boolean; iconScale?: number },
  ) => {
    const parsed = parseStormForecastData(raw, horizon)
    items.value = parsed

    if (!viewer) return parsed

    if (entity) {
      entity.update(parsed)
    } else if (parsed.length > 0) {
      entity = new ForecastCtor(viewer, parsed, {
        icon: icons,
        iconScale: renderOptions?.iconScale ?? options.iconScale ?? 20,
        isBorder: renderOptions?.isBorder ?? options.isBorder ?? true,
        isFill: renderOptions?.isFill ?? options.isFill ?? false,
      })
    }

    return parsed
  }

  const toggleBorder = (show: boolean) => {
    entity?.toggleBorder?.(show)
  }

  const toggleFill = (show: boolean) => {
    entity?.toggleFill?.(show)
  }

  const destroy = () => {
    entity?.destroy?.()
    entity = null
    items.value = []
  }

  onBeforeUnmount(destroy)

  return {
    items,
    update,
    toggleBorder,
    toggleFill,
    destroy,
  }
}
