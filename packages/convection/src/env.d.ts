declare module '*.png' {
  const src: string
  export default src
}

declare module 'rayshon-cesium-expander' {
  export class StormIdentify {
    constructor(viewer: unknown, data: unknown[], options?: Record<string, unknown>)
    update(data: unknown[]): void
    changeBillboardChecked?(index: number): void
    destroy(): null | void
  }

  export class StormTrack {
    constructor(viewer: unknown, data: unknown[], options?: Record<string, unknown>)
    update(data: unknown[]): void
    destroy(): null | void
  }

  export class StormForecast {
    constructor(viewer: unknown, data: unknown[], options?: Record<string, unknown>)
    update(data: unknown[]): void
    toggleBorder?(show: boolean): void
    toggleFill?(show: boolean): void
    destroy(): null | void
  }
}
