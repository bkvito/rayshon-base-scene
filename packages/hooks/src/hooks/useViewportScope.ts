import {
  isRef,
  onScopeDispose,
  readonly,
  ref,
  shallowRef,
  watch,
  type Ref,
} from 'vue';
import type { Viewer } from 'cesium';

const RAD_TO_DEG = 180 / Math.PI;

/** 默认相机视距分层阈值（米），与 MultiBand-BASE 保持一致。 */
export const DEFAULT_LOD_HEIGHTS = [
  8e5, 5e5, 4e5, 3e5, 2e5, 1.5e5, 1e5, 8e4, 6e4, 4e4, 0,
] as const;

export interface ViewportScope {
  /** 外扩后的视口经纬度范围 [west, south, east, north]（单位：度）。 */
  range: [number, number, number, number];
  /** 按相机视距映射的抽稀/LOD 层级索引。 */
  lodLayer: number;
  /** 当前相机海拔高度（单位：米）。 */
  cameraHeight: number;
}

export interface UseViewportScopeOptions {
  /** Cesium Viewer 实例或响应式引用（如 RayshonMap 的 context.viewerRef）。 */
  viewer: Viewer | Readonly<Ref<Viewer | undefined>>;
  /** 为 false 时挂起相机监听，避免隐藏图层空转。 */
  enabled?: Ref<boolean>;
  /** 相机变化节流时间（毫秒），默认 100。 */
  throttleMs?: number;
  /** 视口四周外扩比例，默认 0.2（各扩 20%）。 */
  rectangleOffset?: number;
  /** 写入 camera.percentageChanged 的敏感度阈值，默认 0.05。 */
  percentageChanged?: number;
  /** LOD 视距阈值表（降序，单位：米）。 */
  heightThresholds?: readonly number[];
  /** 无法通过相机反算视口时的兜底范围 [west, south, east, north]。 */
  fallbackRange?: [number, number, number, number];
}

function computeCameraHeight(viewer: any): number {
  const cartographic = viewer?.camera?.positionCartographic;
  if (cartographic && Number.isFinite(cartographic.height)) {
    return cartographic.height;
  }
  const ellipsoid = viewer?.scene?.globe?.ellipsoid;
  const position = viewer?.camera?.position;
  if (ellipsoid?.cartesianToCartographic && position) {
    const pos = ellipsoid.cartesianToCartographic(position);
    if (pos && Number.isFinite(pos.height)) return pos.height;
  }
  return 0;
}

/** 计算当前相机视口经纬度 [west, south, east, north]（度）。 */
export function computeViewRange(
  viewer: any,
  fallbackRange?: [number, number, number, number],
): [number, number, number, number] | null {
  const scene = viewer?.scene;
  const camera = viewer?.camera;
  if (!scene || !camera) return fallbackRange ?? null;

  const ellipsoid = scene.globe?.ellipsoid;
  const rect =
    typeof camera.computeViewRectangle === 'function'
      ? camera.computeViewRectangle(ellipsoid)
      : undefined;

  if (scene.mode === 3 && rect) {
    return [
      rect.west * RAD_TO_DEG,
      rect.south * RAD_TO_DEG,
      rect.east * RAD_TO_DEG,
      rect.north * RAD_TO_DEG,
    ];
  }

  const canvas = scene.canvas;
  if (
    canvas &&
    ellipsoid?.cartesianToCartographic &&
    typeof camera.pickEllipsoid === 'function'
  ) {
    const topLeft = camera.pickEllipsoid({ x: 0, y: 0 }, ellipsoid);
    const bottomRight = camera.pickEllipsoid(
      { x: canvas.clientWidth ?? canvas.width ?? 0, y: canvas.clientHeight ?? canvas.height ?? 0 },
      ellipsoid,
    );
    if (topLeft && bottomRight) {
      const a = ellipsoid.cartesianToCartographic(topLeft);
      const b = ellipsoid.cartesianToCartographic(bottomRight);
      if (a && b) {
        return [
          a.longitude * RAD_TO_DEG,
          b.latitude * RAD_TO_DEG,
          b.longitude * RAD_TO_DEG,
          a.latitude * RAD_TO_DEG,
        ];
      }
    }
  }

  if (rect) {
    return [
      rect.west * RAD_TO_DEG,
      rect.south * RAD_TO_DEG,
      rect.east * RAD_TO_DEG,
      rect.north * RAD_TO_DEG,
    ];
  }

  return fallbackRange ?? null;
}

/** 根据相机高度与俯仰角映射 LOD 层级索引。 */
export function computeLodLayer(
  cameraHeight: number,
  pitch: number,
  thresholds: readonly number[] = DEFAULT_LOD_HEIGHTS,
): number {
  if (thresholds.length === 0) return 0;
  const sinPitch = Math.sin(Math.abs(pitch));
  const distance = sinPitch > 1e-10 ? cameraHeight / sinPitch : Infinity;
  const index = thresholds.findIndex((limit) => distance > limit);
  if (index === -1) return 0;
  return thresholds.length - index - 1;
}

/**
 * 响应式相机视口与 LOD 范围 Hook。
 *
 * 将 Cesium 相机视野变化（含外扩比例与节流）抽象为响应式 ViewportScope，
 * 可直接并入 useColorMapLayer 的 query，使视口动态切片与时间轴共享同一套 useAsyncData 取消管道。
 */
export function useViewportScope(options: UseViewportScopeOptions) {
  const viewerRef = isRef(options.viewer)
    ? options.viewer
    : shallowRef<Viewer | undefined>(options.viewer);
  const enabledRef = options.enabled ?? ref(true);
  const throttleMs = Math.max(0, options.throttleMs ?? 100);
  const rectangleOffset = options.rectangleOffset ?? 0.2;
  const percentageChanged = options.percentageChanged ?? 0.05;
  const thresholds = options.heightThresholds ?? DEFAULT_LOD_HEIGHTS;

  const scope = shallowRef<ViewportScope | null>(null);

  let activeViewer: any = null;
  let boundListener: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastInvokeTime = 0;
  let hasPending = false;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    hasPending = false;
  };

  const evaluate = () => {
    const viewer = viewerRef.value as any;
    if (!enabledRef.value || !viewer || viewer.isDestroyed?.()) {
      return;
    }
    const baseRange = computeViewRange(viewer, options.fallbackRange);
    if (!baseRange) return;

    const [startLon, startLat, endLon, endLat] = baseRange;
    const lonOffset = (endLon - startLon) * rectangleOffset;
    const latOffset = (endLat - startLat) * rectangleOffset;
    const clampLon = (lon: number) => Math.max(-180, Math.min(180, lon));
    const clampLat = (lat: number) => Math.max(-90, Math.min(90, lat));
    const range: [number, number, number, number] = [
      clampLon(startLon - lonOffset),
      clampLat(startLat - latOffset),
      clampLon(endLon + lonOffset),
      clampLat(endLat + latOffset),
    ];
    const cameraHeight = computeCameraHeight(viewer);
    const pitch = Number.isFinite(viewer.camera?.pitch)
      ? viewer.camera.pitch
      : -Math.PI / 2;
    const lodLayer = computeLodLayer(cameraHeight, pitch, thresholds);

    const prev = scope.value;
    if (
      prev &&
      prev.lodLayer === lodLayer &&
      Math.abs(prev.cameraHeight - cameraHeight) < 1e-3 &&
      prev.range.every((v, idx) => Math.abs(v - range[idx]) < 1e-6)
    ) {
      return;
    }

    scope.value = { range, lodLayer, cameraHeight };
  };

  const scheduleEvaluate = () => {
    if (throttleMs <= 0) {
      evaluate();
      return;
    }
    const now = Date.now();
    const remaining = throttleMs - (now - lastInvokeTime);
    if (remaining <= 0) {
      clearTimer();
      lastInvokeTime = now;
      evaluate();
      return;
    }
    hasPending = true;
    if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        if (hasPending) {
          hasPending = false;
          lastInvokeTime = Date.now();
          evaluate();
        }
      }, remaining);
    }
  };

  const unbind = () => {
    clearTimer();
    if (activeViewer && boundListener) {
      activeViewer.camera?.changed?.removeEventListener?.(boundListener);
    }
    activeViewer = null;
    boundListener = null;
  };

  const bind = () => {
    unbind();
    const viewer = viewerRef.value as any;
    if (!enabledRef.value || !viewer || viewer.isDestroyed?.()) return;
    if (viewer.camera && typeof percentageChanged === 'number') {
      viewer.camera.percentageChanged = percentageChanged;
    }
    boundListener = scheduleEvaluate;
    viewer.camera?.changed?.addEventListener?.(boundListener);
    activeViewer = viewer;
    lastInvokeTime = Date.now();
    evaluate();
  };

  watch([viewerRef, enabledRef], bind, { immediate: true });
  onScopeDispose(unbind);

  return {
    scope: readonly(scope),
    refresh: evaluate,
  };
}
