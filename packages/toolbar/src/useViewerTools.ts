import { computed, shallowRef, watch, onScopeDispose } from 'vue';
import type { BasemapViewer as Viewer } from '@rayshon/map-switcher';
import type { MapPickOptions } from '@rayshon/pick';
import type { DrawFactory } from '@rayshon/draw';

/** 同时接受原生 Viewer 与项目扩展 Viewer，不读取项目的全局单例。 */
export type ToolbarViewer = Viewer | { readonly cesium?: Viewer | null };
interface Overrides {
  pickOptions?: MapPickOptions;
  drawFactory?: DrawFactory;
}

export function nativeViewer(
  value: ToolbarViewer | null | undefined,
): Viewer | undefined {
  const raw = value && ('cesium' in value ? value.cesium : (value as Viewer));
  // raw 是待连接的原生实例；扩展 Viewer 在 init 前可能尚无 cesium 属性，
  // 因此先确认销毁检查方法存在，避免把未初始化的包装对象当作原生 Viewer。
  return raw && typeof raw.isDestroyed === 'function' && !raw.isDestroyed()
    ? raw
    : undefined;
}

export function useViewerTools(
  viewer: () => ToolbarViewer | null | undefined,
  overrides: () => Overrides,
  refresh: () => unknown,
  onError: (error: unknown) => void,
) {
  /** 默认配置只保存当前 Viewer 的连接；实例替换时让子组件释放旧监听和图形。 */
  const defaultPick = shallowRef<MapPickOptions>();
  const defaultDraw = shallowRef<DrawFactory>();
  const loading = shallowRef(false);
  let connected: Viewer | undefined;
  let version = 0;
  watch(
    [
      () => nativeViewer(viewer()),
      () => overrides().pickOptions,
      () => overrides().drawFactory,
      refresh,
    ],
    async ([raw, customPick, customDraw]) => {
      const ticket = ++version;
      if (connected !== raw) {
        connected = raw;
        defaultPick.value = undefined;
        defaultDraw.value = undefined;
      }
      loading.value = false;
      if (!raw) return;
      loading.value =
        (!customPick && !defaultPick.value) ||
        (!customDraw && !defaultDraw.value);
      try {
        // Cesium 适配按需加载；使用自定义适配器的调用方不必加载默认 SDK 代码。
        const [pick, draw] = await Promise.all([
          !customPick && !defaultPick.value
            ? import('@rayshon/pick/cesium')
            : undefined,
          !customDraw && !defaultDraw.value
            ? import('@rayshon/draw/cesium')
            : undefined,
        ]);
        // 地图切换或组件卸载后，旧导入结果不得重新连接已失效的地图。
        if (ticket !== version || raw.isDestroyed()) return;
        if (pick) defaultPick.value = pick.createCesiumPickOptions(raw);
        if (draw) defaultDraw.value = () => draw.createCesiumDrawAdapter(raw);
      } catch (error) {
        if (ticket === version) onError(error);
      } finally {
        if (ticket === version) loading.value = false;
      }
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    version++;
  });
  return {
    pickOptions: computed(() => overrides().pickOptions ?? defaultPick.value),
    drawFactory: computed(() => overrides().drawFactory ?? defaultDraw.value),
    loading,
  };
}
