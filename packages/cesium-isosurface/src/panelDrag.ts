import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

const DEFAULT_IGNORE_SELECTOR =
  'input, select, textarea, button, a, .minimize-btn, .close-icon, .close-btn, .tab-btn, .toggle-legend-btn'

export interface PanelDragBoundsInput {
  nextLeft: number
  nextTop: number
  containerWidth: number
  containerHeight: number
  panelWidth: number
  panelHeight: number
}

/** 将面板坐标约束在定位容器内部，防止拖出可视区域。 */
export function clampPanelPosition({
  nextLeft,
  nextTop,
  containerWidth,
  containerHeight,
  panelWidth,
  panelHeight,
}: PanelDragBoundsInput): { left: number; top: number } {
  const maxLeft = Math.max(0, containerWidth - panelWidth)
  const maxTop =
    panelHeight <= containerHeight
      ? Math.max(0, containerHeight - panelHeight)
      : Math.max(0, containerHeight - 44)
  return {
    left: Math.min(Math.max(0, nextLeft), maxLeft),
    top: Math.min(Math.max(0, nextTop), maxTop),
  }
}

/**
 * 接管底层 IsosurfacePanel / PureIsosurfacePanel 的标题栏拖拽：
 * 底层 useDraggable 将 getBoundingClientRect() 视口坐标直接写入 position: absolute 的 left/top，
 * 当父容器不在视口 (0, 0) 或页面滚动时会发生瞬移偏飞。此处在捕获阶段拦截并改为相对 offsetParent 计算。
 */
export function useContainedPanelDrag(wrapperRef: Ref<HTMLElement | null>, active: Ref<boolean>) {
  let cleanupHeader: (() => void) | null = null
  let cleanupActiveDrag: (() => void) | null = null

  const detach = () => {
    cleanupActiveDrag?.()
    cleanupActiveDrag = null
    cleanupHeader?.()
    cleanupHeader = null
  }

  const attach = () => {
    detach()
    const wrapper = wrapperRef.value
    if (!wrapper) return
    const panel = wrapper.querySelector<HTMLElement>('.rayshon-isosurface-panel')
    const header = panel?.querySelector<HTMLElement>('.panel-header')
    if (!panel || !header) return

    header.style.cursor = 'move'

    // 若默认初始位置（如 right: 360px）在较窄容器中超出了左/上边界，挂载时修正至容器内。
    const offsetParent =
      (panel.offsetParent as HTMLElement | null) ?? (panel.parentElement as HTMLElement | null)
    if (offsetParent) {
      const parentRect = offsetParent.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      const currentLeft = panelRect.left - parentRect.left - offsetParent.clientLeft
      const currentTop = panelRect.top - parentRect.top - offsetParent.clientTop
      if (
        currentLeft < 0 ||
        currentTop < 0 ||
        currentLeft + panelRect.width > offsetParent.clientWidth
      ) {
        const clamped = clampPanelPosition({
          nextLeft: currentLeft < 0 ? Math.max(0, offsetParent.clientWidth - panelRect.width - 16) : currentLeft,
          nextTop: currentTop < 0 ? 16 : currentTop,
          containerWidth: offsetParent.clientWidth,
          containerHeight: offsetParent.clientHeight,
          panelWidth: panelRect.width,
          panelHeight: panelRect.height,
        })
        panel.style.right = 'auto'
        panel.style.bottom = 'auto'
        panel.style.left = `${clamped.left}px`
        panel.style.top = `${clamped.top}px`
      }
    }

    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return
      const target = event.target as Element | null
      const ignoredControl = target?.closest(DEFAULT_IGNORE_SELECTOR)
      if (ignoredControl) {
        // 允许子控件自身正常接收 mousedown/focus/click，但在子控件冒泡阶段截断，防止触发底层 header 冒泡拖拽 Bug（如 .close-btn 未被底层忽略）。
        if (ignoredControl !== header && header.contains(ignoredControl)) {
          ignoredControl.addEventListener('mousedown', (ev) => ev.stopPropagation(), { once: true })
        }
        return
      }

      // 阻止底层有视口坐标偏移缺陷的冒泡监听器运行。
      event.stopImmediatePropagation()
      event.preventDefault()

      const container =
        (panel.offsetParent as HTMLElement | null) ??
        (panel.parentElement as HTMLElement | null) ??
        document.documentElement
      const containerRect = container.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()

      const startX = event.clientX
      const startY = event.clientY
      const startLeft = panelRect.left - containerRect.left - container.clientLeft
      const startTop = panelRect.top - containerRect.top - container.clientTop

      panel.style.right = 'auto'
      panel.style.bottom = 'auto'
      panel.style.left = `${startLeft}px`
      panel.style.top = `${startTop}px`

      const onMouseMove = (moveEvent: MouseEvent) => {
        const dx = moveEvent.clientX - startX
        const dy = moveEvent.clientY - startY
        const latestPanelRect = panel.getBoundingClientRect()
        const clamped = clampPanelPosition({
          nextLeft: startLeft + dx,
          nextTop: startTop + dy,
          containerWidth: container.clientWidth,
          containerHeight: container.clientHeight,
          panelWidth: latestPanelRect.width,
          panelHeight: latestPanelRect.height,
        })
        panel.style.left = `${clamped.left}px`
        panel.style.top = `${clamped.top}px`
      }

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove)
        document.removeEventListener('mouseup', onMouseUp)
        cleanupActiveDrag = null
      }

      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
      cleanupActiveDrag = onMouseUp
    }

    header.addEventListener('mousedown', onMouseDown, { capture: true })
    cleanupHeader = () => header.removeEventListener('mousedown', onMouseDown, { capture: true })
  }

  watch(
    [wrapperRef, active],
    async ([, isReady]) => {
      if (!isReady) {
        detach()
        return
      }
      await nextTick()
      attach()
    },
    { immediate: true },
  )

  onBeforeUnmount(detach)
}
