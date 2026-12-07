import * as Cesium from 'cesium';
import type { Cartesian3, Viewer } from 'cesium';
import type { MapPickOptions, PickPoint, PickRow } from './types';

// 整体读取可选引擎模块，避免纯界面宿主在构建时解析缺失的 Cesium 命名导出。
const {
  Cartesian2,
  Cartographic,
  Math: CesiumMath,
  SceneTransforms,
} = Cesium;

/** 将地图像素投影到地表；优先使用深度拾取以支持模型，失败后回退地形与椭球。 */
function worldAt(viewer: Viewer, point: PickPoint): Cartesian3 | undefined {
  const pixel = new Cartesian2(point.x, point.y);
  const scene = viewer.scene;
  if (scene.pickPositionSupported && scene.pick(pixel)) {
    try {
      const world = scene.pickPosition(pixel);
      if (world) return world;
    } catch {
      /* 透明对象无有效深度时继续使用地形投影。 */
    }
  }
  const ray = viewer.camera.getPickRay(pixel);
  return (
    (ray && scene.globe?.pick(ray, scene)) ||
    viewer.camera.pickEllipsoid(pixel, scene.globe?.ellipsoid)
  );
}

/** 默认适配只依赖传入的地图实例，业务格点和接口查询仍可通过 options 覆盖。 */
export function createCesiumPickOptions(viewer: Viewer): MapPickOptions {
  return {
    target: () => (viewer.isDestroyed() ? null : viewer.scene.canvas),
    resolve: ({ position }) => {
      if (viewer.isDestroyed()) return null;
      const pixel = new Cartesian2(position.x, position.y);
      const world = worldAt(viewer, position);
      const rows: PickRow[] = [];
      if (world) {
        // Cesium 地理坐标使用弧度；转换为角度并保留六位小数供人阅读，高程单位为米。
        const coordinates = Cartographic.fromCartesian(world);
        rows.push(
          {
            label: '经度',
            value: CesiumMath.toDegrees(coordinates.longitude).toFixed(6),
            unit: '°',
          },
          {
            label: '纬度',
            value: CesiumMath.toDegrees(coordinates.latitude).toFixed(6),
            unit: '°',
          },
          { label: '高程', value: coordinates.height.toFixed(2), unit: 'm' },
        );
      }
      const hit = viewer.scene.pick(pixel);
      // Entity 的属性可能随时间变化，读取当前时钟值，不直接展示 Cesium Property 对象。
      const entity = hit?.id ?? hit?.primitive?.id;
      if (entity?.name)
        rows.push({ label: '名称', value: String(entity.name) });
      if (entity?.id != null)
        rows.push({ label: '标识', value: String(entity.id) });
      const attributes = entity?.properties?.getValue?.(
        viewer.clock.currentTime,
      );
      if (attributes && typeof attributes === 'object') {
        for (const [label, value] of Object.entries(attributes)) {
          if (
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean'
          )
            rows.push({ label, value: String(value) });
        }
      }
      // 3D Tiles feature 通过公开的属性接口提供业务字段，与 Entity 分支保持同一结果格式。
      if (
        typeof hit?.getPropertyIds === 'function' &&
        typeof hit?.getProperty === 'function'
      ) {
        for (const label of hit.getPropertyIds()) {
          const value = hit.getProperty(label);
          if (
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean'
          )
            rows.push({ label, value: String(value) });
        }
      }
      return rows.length ? { title: '地图拾取', rows } : null;
    },
    captureAnchor: (point) => worldAt(viewer, point),
    projectAnchor: (anchor) =>
      viewer.isDestroyed()
        ? null
        : SceneTransforms.worldToWindowCoordinates(
            viewer.scene,
            anchor as Cartesian3,
          ),
    subscribeViewChange: (refresh) =>
      viewer.scene.postRender.addEventListener(refresh),
  };
}
