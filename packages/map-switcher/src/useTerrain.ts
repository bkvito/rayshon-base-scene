import { watch, type Ref } from 'vue';
import type { BasemapViewer } from './types';

/** 只在开关打开时接管地形，独立监听服务地址以免切换影像时重载高程。 */
export function useTerrain(
  viewer: () => BasemapViewer | undefined,
  terrainUrl: () => string | undefined,
  enabled: Ref<boolean>,
  onError: (error: unknown) => void,
  onSuccess?: () => void,
) {
  watch(
    [viewer, terrainUrl, enabled],
    async ([map, url, show], _, onCleanup) => {
      if (!map || map.isDestroyed() || !url || !show) return;
      // active 标记这次加载是否仍有效，快速关闭、换图或卸载时丢弃迟到的结果。
      let active = true;
      onCleanup(() => {
        active = false;
      });
      try {
        const { CesiumTerrainProvider } = await import('cesium');
        if (!active || map.isDestroyed()) return;
        const provider = await CesiumTerrainProvider.fromUrl(url);
        if (!active || map.isDestroyed()) return;
        // previous 保存宿主原地表，关闭时恢复它，通常是无网络请求的椭球地表。
        const previous = map.terrainProvider;
        map.terrainProvider = provider;
        map.scene.requestRender();
        onSuccess?.();
        onCleanup(() => {
          if (!map.isDestroyed() && map.terrainProvider === provider) {
            map.terrainProvider = previous;
            map.scene.requestRender();
          }
        });
      } catch (error) {
        if (!active || map.isDestroyed()) return;
        enabled.value = false;
        onError(error);
      }
    },
    { immediate: true },
  );
}
