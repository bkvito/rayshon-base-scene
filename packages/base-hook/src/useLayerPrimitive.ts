import { onScopeDispose, watch, type Ref } from 'vue';
import type { Viewer } from 'cesium';
import {
  RasterConstructor,
  type RasterRenderer,
  type ColorConfig,
} from './renderers';
export type { ColorConfig, RasterRenderer } from './renderers';
/** 归一化栅格：边界按经纬度排列，scale/offset 用于恢复物理量。 */
export interface GridData {
  positions: [number, number, number, number];
  width: number;
  height: number;
  data: ArrayLike<number>;
  scale: number;
  offset: number;
  invalid: number;
}
export interface LayerOptions {
  viewer: Viewer;
  data: Ref<GridData | null | undefined>;
  enabled: Ref<boolean>;
  colorConfig: Ref<ColorConfig>;
}
export function useLayerPrimitive(options: LayerOptions) {
  // 保持数组引用稳定，调用方拿到的 layer 始终对应当前原语集合。
  const layer: RasterRenderer[] = [];
  const clear = () => {
    while (layer.length) layer.pop()?.destroy();
  };
  watch(
    [options.data, options.enabled, options.colorConfig],
    ([data, enabled, colorConfig]) => {
      if (!enabled || !data) {
        clear();
        return;
      }
      if (layer.length) layer[0].update({ gridData2D: data, colorConfig });
      else
        layer.push(
          new RasterConstructor({
            viewer: options.viewer,
            gridData2D: data,
            colorConfig,
            opacity: 0.8,
            colorSmoothness: false,
            dataSmoothness: 0,
            gaussian: false,
          }),
        );
    },
    { immediate: true },
  );
  onScopeDispose(clear);
  return { layer };
}
