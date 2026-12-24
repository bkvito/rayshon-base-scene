import type { Viewer } from 'cesium';
import { onScopeDispose, shallowRef, type Ref, watch } from 'vue';
import {
  IconPrimitive,
  type IconItem,
  type IconHoverInfo,
  type RiskLevelIcon,
} from './IconPrimitive';

export interface UseIconApiProps {
  /** 场景实例由调用方提供，允许不同地图独立使用。 */
  viewer: Viewer;
  data: Ref<IconItem[]>;
  riskLevels?: RiskLevelIcon[];
  minPixelDistance?: number;
  flash?: Ref<boolean>;
  popup?: boolean;
  popupRender?: (item: IconItem) => string;
  onHover?: (info: IconHoverInfo | null) => void;
}

/** 以浅引用持有图标原语，让 Vue 监听输入变化，并在作用域结束时释放场景资源。 */
export function useIconApi(params: UseIconApiProps) {
  const {
    data,
    riskLevels,
    minPixelDistance,
    flash,
    popup,
    popupRender,
    onHover,
  } = params;
  const iconLayer = shallowRef<IconPrimitive | null>(null);
  const dispose = () => {
    iconLayer.value?.destroy();
    iconLayer.value = null;
  };
  watch(
    data,
    (value) => {
      iconLayer.value ??= new IconPrimitive({
        viewer: params.viewer,
        riskLevels,
        minPixelDistance: minPixelDistance ?? 20,
        flash: flash?.value ?? false,
        popup: popup ?? true,
        popupRender,
        onHover,
      });
      iconLayer.value.setData(value ?? []);
    },
    { immediate: true },
  );
  if (flash) watch(flash, (value) => iconLayer.value?.setFlash(value));
  onScopeDispose(dispose);
  return { iconLayer, dispose };
}
