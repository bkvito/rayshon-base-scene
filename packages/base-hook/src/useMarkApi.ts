import type { Viewer } from 'cesium';
import { shallowRef, onScopeDispose, watch, unref, type Ref } from 'vue';
import { MarkConstructor, type Disposable } from './renderers';
export interface MarkProps {
  id: string;
  model: Ref<string>;
  dataList: unknown[] | Ref<unknown[]>;
  viewer: Viewer;
  scaleRate?: number;
  checkedCallback: (index: number) => void;
}
export function useMark(params: MarkProps) {
  // 用浅引用暴露原语，既能感知创建/销毁，又不代理 Cesium 实例内部状态。
  const markLayer = shallowRef<Disposable | null>(null);
  const dispose = () => {
    markLayer.value?.destroy();
    markLayer.value = null;
  };
  watch(
    [params.model, () => unref(params.dataList)],
    ([model, data]) => {
      dispose();
      if (model)
        markLayer.value = new MarkConstructor(params.id, params.viewer, data, {
          scaleRate: params.scaleRate ?? 1,
          checkedCallback: (index) => {
            if (Number.isFinite(index)) params.checkedCallback(index);
          },
        });
    },
    { immediate: true },
  );
  onScopeDispose(dispose);
  return { markLayer, dispose };
}
