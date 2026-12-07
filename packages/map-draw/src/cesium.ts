import * as Cesium from 'cesium';
import type { Cartesian2 as Pixel, Cartesian3 as Position, Entity, Viewer } from 'cesium';
import type { DrawAdapter, DrawMode, DrawStyle } from './types';

// 整体读取可选引擎模块，保证只有实际加载绘制适配器时才需要这些构造器。
const {
  Cartesian2,
  Cartesian3,
  CallbackProperty,
  Color,
  ConstantProperty,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
} = Cesium;

/** 原生 Cesium 绘制适配器，每个实例只操作自己创建的 Entity 和输入处理器。 */
export function createCesiumDrawAdapter(viewer: Viewer): DrawAdapter {
  if (viewer.isDestroyed()) throw new Error('地图实例已销毁');
  const canvas = viewer.scene.canvas;
  const handler = new ScreenSpaceEventHandler(canvas);
  const controls = viewer.scene.screenSpaceCameraController;
  const owned = new Set<Entity>();
  let mode: DrawMode = 'line';
  let style: DrawStyle = { color: '#ee0230', size: 6 };
  let disposed = false;
  let previousInputs: boolean | undefined;
  let start: Pixel | undefined;
  let points: Position[] = [];
  let current: Entity | undefined;

  function worldAt(point: Pixel) {
    const ray = viewer.camera.getPickRay(point);
    return (
      (ray && viewer.scene.globe?.pick(ray, viewer.scene)) ||
      viewer.camera.pickEllipsoid(point, viewer.scene.globe?.ellipsoid)
    );
  }
  function requestRender() {
    if (!viewer.isDestroyed()) viewer.scene.requestRender();
  }
  function finish(cancel = false) {
    if (current) {
      if (cancel || points.length < 2) {
        if (!viewer.isDestroyed()) viewer.entities.remove(current);
        owned.delete(current);
      } else if (current.polyline)
        current.polyline.positions = new ConstantProperty(
          points.map((point) => Cartesian3.clone(point)),
        );
    }
    current = undefined;
    start = undefined;
    points = [];
    // 只在拖动期间锁定相机，并恢复开始拖动前的权限，不假定宿主允许全部交互。
    if (previousInputs !== undefined) {
      controls.enableInputs = previousInputs;
      previousInputs = undefined;
    }
    requestRender();
  }
  function update(point: Pixel) {
    if (!start) return;
    if (mode === 'line') {
      const world = worldAt(point);
      if (world) points.push(world);
    } else {
      const projected: Position[] = [];
      if (mode === 'rect') {
        // 用屏幕包围框的四角投影地表，保留拖动方向和屏幕上的矩形选择范围。
        for (const pixel of [
          start,
          new Cartesian2(point.x, start.y),
          point,
          new Cartesian2(start.x, point.y),
          start,
        ]) {
          const world = worldAt(pixel);
          if (!world) return;
          projected.push(world);
        }
      } else {
        // 椭圆参数方程 x=cx+rx*cos(t), y=cy+ry*sin(t)；64 段闭合折线投影地表形成平滑轮廓。
        const centerX = (start.x + point.x) / 2,
          centerY = (start.y + point.y) / 2;
        const radiusX = Math.abs(point.x - start.x) / 2,
          radiusY = Math.abs(point.y - start.y) / 2;
        for (let index = 0; index <= 64; index++) {
          const angle = (index * 2 * Math.PI) / 64;
          const world = worldAt(
            new Cartesian2(
              centerX + radiusX * Math.cos(angle),
              centerY + radiusY * Math.sin(angle),
            ),
          );
          if (!world) return;
          projected.push(world);
        }
      }
      points = projected;
    }
    requestRender();
  }
  handler.setInputAction((event: { position: Pixel }) => {
    if (mode === 'move' || disposed || viewer.isDestroyed()) return;
    const world = worldAt(event.position);
    if (!world) return;
    finish(true);
    start = Cartesian2.clone(event.position);
    points = [world];
    previousInputs = controls.enableInputs;
    controls.enableInputs = false;
    // 省略 Entity.id 让 Cesium 自动生成唯一标识，避免多个工具栏实例发生图形命名冲突。
    current = viewer.entities.add({
      polyline: {
        positions: new CallbackProperty(() => points, false),
        width: style.size,
        material: Color.fromCssColorString(style.color),
        clampToGround: true,
      },
    });
    owned.add(current);
    requestRender();
  }, ScreenSpaceEventType.LEFT_DOWN);
  handler.setInputAction((event: { endPosition: Pixel }) => {
    if (start) update(event.endPosition);
  }, ScreenSpaceEventType.MOUSE_MOVE);
  handler.setInputAction((event: { position: Pixel }) => {
    if (start) {
      update(event.position);
      finish();
    }
  }, ScreenSpaceEventType.LEFT_UP);
  // 捕获画布外抬起/失焦，避免拖动越界后相机一直被锁住。
  const releaseOutside = (event: MouseEvent) => {
    if (event.target !== canvas) finish();
  };
  const blur = () => finish();
  canvas.ownerDocument.addEventListener('mouseup', releaseOutside);
  canvas.ownerDocument.defaultView?.addEventListener('blur', blur);
  return {
    setTool(nextMode, nextStyle) {
      if (disposed) return;
      if (
        !Number.isFinite(nextStyle.size) ||
        nextStyle.size <= 0 ||
        !Color.fromCssColorString(nextStyle.color)
      )
        throw new Error('无效的画笔样式');
      finish();
      mode = nextMode;
      style = { ...nextStyle };
    },
    clear() {
      if (disposed) return;
      finish(true);
      if (!viewer.isDestroyed())
        for (const entity of owned) viewer.entities.remove(entity);
      owned.clear();
      requestRender();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      finish(true);
      if (!viewer.isDestroyed())
        for (const entity of owned) viewer.entities.remove(entity);
      owned.clear();
      handler.destroy();
      canvas.ownerDocument.removeEventListener('mouseup', releaseOutside);
      canvas.ownerDocument.defaultView?.removeEventListener('blur', blur);
    },
  };
}
