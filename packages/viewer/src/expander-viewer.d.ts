// 扩展库未附带类型声明；这里仅声明已核对运行时代码的 Viewer 接口。
declare module 'rayshon-cesium-expander' {
  // ViewerPlugin 描述插件的静态安装入口，扩展库通过回调把插件实例挂到 Viewer。
  export interface ViewerPlugin {
    install(viewer: import('cesium').Viewer, register: (name: string, instance: unknown) => void): void
  }
  export const CameraPlugin: ViewerPlugin
  export const CursorPlugin: ViewerPlugin
  export const MouseValuePlugin: ViewerPlugin
  export const ProductBox: ViewerPlugin
  export const BoundaryPlugin: ViewerPlugin
  export const RangingPlugin: ViewerPlugin
  export default class Viewer {
    constructor(options: import('cesium').Viewer.ConstructorOptions & { coverage?: unknown[] })
    // cesium 仅在 init 成功后存在，destroy 后由扩展库清空。
    cesium: import('cesium').Viewer | undefined
    init(container: string | HTMLElement, debug?: boolean): import('cesium').Viewer
    usePlugin(plugin: ViewerPlugin): void
    destroy(): void
  }
}
