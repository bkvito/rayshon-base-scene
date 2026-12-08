import { shallowRef, watch, onScopeDispose, type Ref } from 'vue';
import type { Viewer } from 'cesium';
import { WindConstructor, type WindData, type WindRenderer } from './renderers';
export type { WindData, WindRenderer } from './renderers';
export interface WindOptions {
  viewer: Viewer;
  viewType?: number;
  heightScale?: number;
  shaftColor?: string;
  shaftOutColor?: string;
  shaftWidth?: number;
  gridDensity?: number;
  arrowColors?: string[];
  flowColors?: string[];
  speedScope?: [number, number];
  flowDensity?: number;
  flowSpeed?: number;
  clampToGround?: boolean;
}
export function useWindApi(options: {
  data: Ref<WindData | null | undefined>;
  config: Ref<WindOptions>;
  enabled: Ref<boolean>;
  heightIndex: Ref<number>;
  elevation: Ref<number>;
}) {
  const layer = shallowRef<WindRenderer | null>(null);
  const dispose = () => {
    layer.value?.destroy();
    layer.value = null;
  };
  watch(
    [
      options.data,
      options.enabled,
      options.config,
      options.heightIndex,
      options.elevation,
    ],
    ([data, enabled, config, height, elevation], previous) => {
      if (!data || !enabled) {
        dispose();
        return;
      }
      // 构造配置替换时重建，确保无对应 setter 的参数同样生效；数据和高度变化只更新原语。
      if (layer.value && config !== previous[2]) dispose();
      if (!layer.value)
        layer.value = new WindConstructor({ ...data, ...config, height });
      else if (data !== previous[0])
        layer.value.changeData({ ...data, height });
      else if (height !== previous[3]) layer.value.changeHeight(height);
      layer.value.canvasEntity.rectangle.height = elevation;
    },
    { immediate: true },
  );
  onScopeDispose(dispose);
  return { layer, dispose };
}
