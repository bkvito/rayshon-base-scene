import type { BrushLike, CameraControls, DrawAdapter } from './types';

export function createBrushDrawAdapter(
  createBrush: () => BrushLike,
  controls?: CameraControls,
): DrawAdapter {
  /** previous 保留地图进入画笔前的权限；brush 完全归当前适配器所有。 */
  const previous = controls
    ? {
        enableRotate: controls.enableRotate,
        enableTranslate: controls.enableTranslate,
        enableZoom: controls.enableZoom,
        enableTilt: controls.enableTilt,
        enableLook: controls.enableLook,
      }
    : undefined;
  const brush = createBrush();
  let disposed = false;
  function restore() {
    if (controls && previous) Object.assign(controls, previous);
    else brush.toggleMapMove(true);
  }
  return {
    setTool(mode, style) {
      if (disposed) return;
      if (!Number.isFinite(style.size) || style.size <= 0)
        throw new Error('画笔粗细必须大于 0');
      // 切换工具时先结束前一个拖动，避免残留移动/抬起监听继续修改旧图形。
      brush.removeHandlers();
      restore();
      if (mode !== 'move') brush.bindLeftDown({ type: mode, ...style });
    },
    clear() {
      if (!disposed) brush.deleteAll();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        brush.destroy();
      } finally {
        // 旧 BrushPlugin.destroy 只移除输入动作，额外销毁其专属 Cesium handler。
        try {
          if (brush.handler && !brush.handler.isDestroyed?.())
            brush.handler.destroy();
        } finally {
          restore();
        }
      }
    },
  };
}
