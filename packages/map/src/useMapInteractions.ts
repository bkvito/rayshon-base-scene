import { computed, onBeforeUnmount, shallowRef, watch, type ShallowRef } from 'vue'
import {
  Cartesian2, Cartesian3, Cartographic, Color, ConstantProperty, EllipsoidGeodesic,
  LabelStyle, Math as CesiumMath, VerticalOrigin, type Entity, type Viewer,
} from 'cesium'
interface GeoPosition {
  longitude: number
  latitude: number
}

// 使用 WGS84 椭球测地线累计距离，避免屏幕像素或穿过地球的空间弦长被误当作地表距离。
export function surfaceDistance(points: Cartesian3[]): number {
  return points.slice(1).reduce((total, point, index) => {
    const start = Cartographic.fromCartesian(points[index]!)
    const end = Cartographic.fromCartesian(point)
    if (Cartesian3.distance(points[index]!, point) < 0.01) return total
    return total + new EllipsoidGeodesic(start, end).surfaceDistance
  }, 0)
}

export function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters.toFixed(1)} m`
}

export function useMapInteractions(viewerRef: ShallowRef<Viewer | undefined>) {
  // mode/drawing 区分测距面板打开和正在添加顶点；右键结束后保留已完成结果。
  const mode = shallowRef<'' | 'ranging'>('')
  const drawing = shallowRef(false)
  const position = shallowRef<GeoPosition>()
  const distance = shallowRef(0)
  const scale = shallowRef<{ label: string; width: number }>()
  const hint = computed(() => drawing.value ? '左键添加点，右键完成；Esc 取消本次绘制' : '点击绘制开始新的测距')
  // draftEntities 只保存本次草稿，completed 保存历史测距，清除时不触碰业务实体。
  let vertices: Cartesian3[] = []
  let draftEntities: Entity[] = []
  let completed: Entity[] = []
  let line: Entity | undefined
  let detach: (() => void) | undefined

  function removeDraft(viewer = viewerRef.value) {
    if (viewer && !viewer.isDestroyed()) draftEntities.forEach(entity => viewer.entities.remove(entity))
    vertices = []
    draftEntities = []
    line = undefined
  }
  function cancel() {
    drawing.value = false
    removeDraft()
    distance.value = 0
    if (viewerRef.value && !viewerRef.value.isDestroyed()) viewerRef.value.scene.requestRender()
  }
  function start() {
    cancel()
    drawing.value = true
  }
  function finish() {
    if (vertices.length < 2) { cancel(); return }
    // 移动时的末尾预览点不属于确认顶点，结束时回写顶点数组避免留下悬空线段。
    if (line?.polyline) line.polyline.positions = new ConstantProperty(vertices.slice())
    distance.value = surfaceDistance(vertices)
    completed.push(...draftEntities)
    draftEntities = []
    vertices = []
    line = undefined
    drawing.value = false
    viewerRef.value?.scene.requestRender()
  }
  function clear() {
    cancel()
    const viewer = viewerRef.value
    if (viewer && !viewer.isDestroyed()) completed.forEach(entity => viewer.entities.remove(entity))
    completed = []
    if (viewer && !viewer.isDestroyed()) viewer.scene.requestRender()
  }
  watch(mode, (next) => {
    if (next === 'ranging') start()
    else cancel()
  }, { flush: 'sync' })
  watch(viewerRef, (viewer, previous) => {
    detach?.()
    removeDraft(previous)
    if (previous && !previous.isDestroyed()) completed.forEach(entity => previous.entities.remove(entity))
    completed = []
    if (!viewer) return
    const canvas = viewer.canvas
    // 外层看板使用 CSS scale；先将视口坐标还原成 canvas CSS 像素，再执行 Cesium 拾取。
    function screenPoint(event: MouseEvent) {
      const bounds = canvas.getBoundingClientRect()
      return new Cartesian2((event.clientX - bounds.left) * canvas.clientWidth / bounds.width,
        (event.clientY - bounds.top) * canvas.clientHeight / bounds.height)
    }
    function pick(point: Cartesian2) {
      const ray = viewer!.camera.getPickRay(point)
      return ray ? viewer!.scene.globe.pick(ray, viewer!.scene) : undefined
    }
    function geographic(point: Cartesian3): GeoPosition {
      const location = Cartographic.fromCartesian(point)
      // Cartographic 提供弧度，工具栏使用度数显示经纬度，便于和产品栅格范围核对。
      return { longitude: CesiumMath.toDegrees(location.longitude), latitude: CesiumMath.toDegrees(location.latitude) }
    }
    function move(event: MouseEvent) {
      const point = pick(screenPoint(event))
      position.value = point ? geographic(point) : undefined
      if (!point || !drawing.value || !line?.polyline) return
      const preview = [...vertices, point]
      line.polyline.positions = new ConstantProperty(preview)
      distance.value = surfaceDistance(preview)
      viewer!.scene.requestRender()
    }
    function click(event: MouseEvent) {
      if (!drawing.value) return
      const point = pick(screenPoint(event))
      if (!point) return
      vertices.push(point)
      distance.value = surfaceDistance(vertices)
      if (!line) {
        line = viewer!.entities.add({ polyline: { positions: vertices.slice(), width: 3, material: Color.YELLOW, clampToGround: true } })
        draftEntities.push(line)
      }
      line.polyline!.positions = new ConstantProperty(vertices.slice())
      draftEntities.push(viewer!.entities.add({ position: point,
        point: { pixelSize: 7, color: Color.YELLOW, disableDepthTestDistance: Infinity },
        label: { text: vertices.length === 1 ? '起点' : formatDistance(distance.value), font: '14px sans-serif',
          fillColor: Color.WHITE, outlineColor: Color.BLACK, outlineWidth: 3, style: LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: VerticalOrigin.BOTTOM, pixelOffset: new Cartesian2(0, -10), disableDepthTestDistance: Infinity },
      }))
      viewer!.scene.requestRender()
    }
    function context(event: MouseEvent) {
      if (!drawing.value) return
      event.preventDefault()
      finish()
    }
    function key(event: KeyboardEvent) { if (event.key === 'Escape') cancel() }
    function leave() { position.value = undefined }
    function updateScale() {
      // 地图中心附近相隔一个 CSS 像素的两条射线给出米/像素；采用 1/2/5 系列使比例尺易读。
      const x = canvas.clientWidth / 2
      const y = canvas.clientHeight / 2
      const start = pick(new Cartesian2(x, y))
      const end = pick(new Cartesian2(x + 1, y))
      if (!start || !end) { scale.value = undefined; return }
      const metersPerPixel = surfaceDistance([start, end])
      if (!Number.isFinite(metersPerPixel) || metersPerPixel <= 0) return
      // target 是约 100 CSS 像素对应的米数。从该数量级挑选不超过它的最大整刻度，再用米/像素换回条宽。
      const target = metersPerPixel * 100
      const magnitude = 10 ** Math.floor(Math.log10(target))
      const length = [1, 2, 5].map(value => value * magnitude).filter(value => value <= target).at(-1) ?? magnitude
      const label = formatDistance(length)
      const width = length / metersPerPixel
      if (scale.value?.label !== label || scale.value.width !== width) scale.value = { label, width }
    }
    canvas.addEventListener('mousemove', move)
    canvas.addEventListener('click', click)
    canvas.addEventListener('contextmenu', context)
    canvas.addEventListener('mouseleave', leave)
    window.addEventListener('keydown', key)
    const offRender = viewer.scene.postRender.addEventListener(updateScale)
    detach = () => {
      canvas.removeEventListener('mousemove', move)
      canvas.removeEventListener('click', click)
      canvas.removeEventListener('contextmenu', context)
      canvas.removeEventListener('mouseleave', leave)
      window.removeEventListener('keydown', key)
      offRender()
    }
  }, { flush: 'sync', immediate: true })
  onBeforeUnmount(() => { detach?.(); clear() })
  return { mode, drawing, position, distance, scale, hint, start, clear }
}
