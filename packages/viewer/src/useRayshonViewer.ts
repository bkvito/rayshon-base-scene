import { onBeforeUnmount, onMounted, onUnmounted, readonly, shallowReadonly, shallowRef, toValue, type Ref } from 'vue'
import { Cartesian3, Math as CesiumMath, type Viewer } from 'cesium'
import ExpanderViewer, {
  BoundaryPlugin,
  CameraPlugin,
  CursorPlugin,
  MouseValuePlugin,
  ProductBox,
  RangingPlugin,
} from 'rayshon-cesium-expander'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import type { InitialView, UseRayshonViewerOptions, UseRayshonViewerReturn, ViewerPlugin } from './types'

// 缺省相机显示全球范围，宿主可传入自己的区域中心与观察高度。
const defaultView: InitialView = { longitude: 0, latitude: 0, height: 20_000_000 }

// 默认安装的扩展插件集合，保持与原 RayshonMap 场景完全一致的运行基线。
export const DEFAULT_VIEWER_PLUGINS: readonly ViewerPlugin[] = Object.freeze([
  CameraPlugin,
  CursorPlugin,
  RangingPlugin,
  MouseValuePlugin,
  ProductBox,
  BoundaryPlugin,
])

function resolveOptions(
  options?: UseRayshonViewerOptions | (() => InitialView | undefined),
): UseRayshonViewerOptions {
  if (typeof options === 'function') return { initialView: options }
  return options ?? {}
}

export function useRayshonViewer(
  container: Readonly<Ref<HTMLElement | null>>,
  options?: UseRayshonViewerOptions | (() => InitialView | undefined),
): UseRayshonViewerReturn {
  const resolved = resolveOptions(options)
  // 实例归当前组件所有，浅层引用避免代理 Cesium 的内部对象。
  const viewerRef = shallowRef<Viewer>()
  const ready = shallowRef(false)
  const error = shallowRef('')
  let owner: ExpanderViewer | undefined
  let removeRenderError: (() => void) | undefined

  function resetView(viewer = viewerRef.value) {
    if (!viewer || viewer.isDestroyed()) return
    const { longitude, latitude, height } = toValue(resolved.initialView) ?? defaultView
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = resolved.minimumZoomDistance ?? 200
    viewer.camera.cancelFlight()
    viewer.camera.setView({
      // fromDegrees 将 WGS84 经纬度和高度（度/米）转换为地心笛卡尔坐标（ECEF），供 Cesium 相机定位。
      destination: Cartesian3.fromDegrees(longitude, latitude, height),
      // heading=0 朝正北，pitch=-π/2（-90°转弧度）为垂直俯视，roll=0 保持水平。
      orientation: { heading: 0, pitch: CesiumMath.toRadians(-90), roll: 0 },
    })
    viewer.scene.requestRender()
  }

  function lookDown() {
    const viewer = viewerRef.value
    if (!viewer || viewer.isDestroyed()) return
    // 保留当前世界坐标位置和航向角，仅把俯仰角设为 -π/2 垂直俯视，避免查看局部区域时回到初始范围。
    viewer.camera.setView({
      destination: viewer.camera.positionWC.clone(),
      orientation: { heading: viewer.camera.heading, pitch: CesiumMath.toRadians(-90), roll: 0 },
    })
    viewer.scene.requestRender()
  }

  function destroy() {
    removeRenderError?.()
    removeRenderError = undefined
    if (owner?.cesium && !owner.cesium.isDestroyed()) owner.destroy()
    owner = undefined
  }

  onMounted(() => {
    if (!container.value) return
    let viewer: Viewer
    try {
      owner = new ExpanderViewer({
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        // 默认关闭引擎自带底图，由宿主或 @rayshon/map-switcher 接管以避免重复加载；可通过 viewerOptions 覆盖。
        baseLayer: false,
        coverage: [],
        requestRenderMode: true,
        maximumRenderTimeChange: Infinity,
        shouldAnimate: false,
        ...resolved.viewerOptions,
      })
      const plugins = resolved.plugins
        ? resolved.plugins
        : [...DEFAULT_VIEWER_PLUGINS, ...(resolved.extraPlugins ?? [])]
      for (const plugin of plugins) {
        owner.usePlugin(plugin)
      }
      viewer = owner.init(container.value, resolved.debug ?? false)
      // 画布按 CSS 尺寸乘设备像素比绘制。resolutionScale 归一为 1，避免扩展库重复缩放。
      viewer.useBrowserRecommendedResolution = false
      viewer.resolutionScale = 1
      // 禁用额外抗锯齿平滑并收紧地表屏幕像素误差，保留影像与细线的清晰度。
      viewer.scene.postProcessStages.fxaa.enabled = false
      viewer.scene.globe.maximumScreenSpaceError = 1
      removeRenderError = viewer.scene.renderError.addEventListener((_scene, cause: unknown) => {
        error.value = '地图渲染失败，请刷新页面重试。'
        ready.value = false
        console.error('Cesium 场景渲染失败', cause)
      })
      resetView(viewer)
    } catch (cause) {
      error.value = '地图初始化失败，请检查浏览器是否支持 WebGL。'
      console.error('Cesium 场景初始化失败', cause)
      destroy()
      return
    }
    // 在 try 块之外发布 viewerRef，避免业务图层同步监听抛错时被误判为 WebGL 初始化失败并销毁地球。
    viewerRef.value = viewer
    ready.value = true
  })

  // 先通知适配器，再等子组件释放鼠标事件和图层，最后销毁原生场景。
  onBeforeUnmount(() => {
    ready.value = false
    viewerRef.value = undefined
  })
  onUnmounted(destroy)

  return {
    ready: readonly(ready),
    error: readonly(error),
    viewerRef: shallowReadonly(viewerRef),
    resetView: () => resetView(),
    lookDown,
  }
}
