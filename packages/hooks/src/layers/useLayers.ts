import { computed, ref, shallowRef, type Ref } from 'vue';
import type { Viewer } from 'cesium';
import { useAsyncData } from '../hooks/useAsyncData';
import {
  useLayerPrimitive,
  type GridData,
  type GridDataInput,
  type ColorConfig,
  type LayerRenderOptions,
} from './renderers/useLayerPrimitive';
import {
  useWindApi,
  type WindData,
  type WindOptions,
} from './renderers/useWindApi';
import {
  useSingleRadarPrimitive,
  type SingleRadarData,
  type SingleRadarOptions,
  type SingleRadarViewType,
} from './renderers/useSingleRadarPrimitive';
import { useIconApi, type UseIconApiProps } from './renderers/icon/useIconApi';
import type { IconItem } from './renderers/icon/IconPrimitive';

/** 二选一：接入已有响应式数据，或由本层管理查询与异步加载；不依赖宿主 Store。 */
export type LayerSource<T, Q> =
  | { data: Ref<T | null | undefined>; query?: never; load?: never }
  | {
      data?: never;
      query: Ref<Q>;
      load: (query: Q, signal: AbortSignal) => Promise<T | null>;
    };
export interface LayerControl {
  /** 关闭时清空显示并取消在途请求；重新启用时按最新查询加载。 */
  enabled?: Ref<boolean>;
}
function useLayerSource<T, Q>(
  source: LayerSource<T, Q>,
  enabled: Ref<boolean>,
) {
  if (source.load) {
    const query = source.query;
    const load = source.load;
    // enabled 也作为监听源，避免关闭期间旧请求重新绘图；立即加载支持初始已有查询。
    return useAsyncData(
      [query, enabled],
      (signal) => load(query.value, signal),
      () => enabled.value,
      { immediate: true },
    );
  }
  return {
    data: computed(() => (enabled.value ? source.data.value : null)),
    loading: ref(false),
    error: shallowRef<unknown>(),
  };
}
export type ColorMapLayerProps<Q = unknown> = LayerSource<
  GridData | GridData[],
  Q
> &
  LayerControl &
  LayerRenderOptions & {
    viewer: Viewer;
    colorConfig: Ref<ColorConfig>;
  };
/** 组合查询加载与色斑渲染；时间、高度、视口范围和产品标识均可由 query 表达。 */
export function useColorMapLayer<Q = unknown>(options: ColorMapLayerProps<Q>) {
  const enabled = options.enabled ?? ref(true);
  const state = useLayerSource(options, enabled);
  const renderer = useLayerPrimitive({
    viewer: options.viewer,
    data: state.data as Ref<GridDataInput>,
    enabled,
    colorConfig: options.colorConfig,
    opacity: options.opacity,
    dataSmoothness: options.dataSmoothness,
    dataSmoothnessStrength: options.dataSmoothnessStrength,
    spatialFilterRadius: options.spatialFilterRadius,
    colorSmoothness: options.colorSmoothness,
    colorTransitionWidth: options.colorTransitionWidth,
    gaussian: options.gaussian,
    gaussianNumber: options.gaussianNumber,
    zIndex: options.zIndex,
    filter: options.filter,
    twinkle: options.twinkle,
    twinkleInterval: options.twinkleInterval,
    dataTransition: options.dataTransition,
    dataTransitionDuration: options.dataTransitionDuration,
    renderScope: options.renderScope,
  });
  return { ...state, ...renderer };
}
export type WindLayerProps<Q = unknown> = LayerSource<WindData, Q> &
  LayerControl & {
    config: Ref<WindOptions>;
    heightIndex: Ref<number>;
    elevation: Ref<number>;
  };
/** 风场参数、时间查询和高度均由调用者提供，内部统一处理加载和实例生命周期。 */
export function useWindLayer<Q = unknown>(options: WindLayerProps<Q>) {
  const enabled = options.enabled ?? ref(true);
  const state = useLayerSource(options, enabled);
  const renderer = useWindApi({ ...options, data: state.data, enabled });
  return {
    ...state,
    ...renderer,
    heightData: computed(() => state.data.value?.heightList ?? []),
  };
}
export type IconLayerProps<Q = unknown> = LayerSource<IconItem[], Q> &
  LayerControl &
  Omit<UseIconApiProps, 'data'>;
/** 图标层负责接入场景；底层 useIconApi 仍允许宿主自行管理场景集合。 */
export function useIconLayer<Q = unknown>(options: IconLayerProps<Q>) {
  const enabled = options.enabled ?? ref(true);
  const state = useLayerSource(options, enabled);
  const data = computed(() => state.data.value ?? []);
  const renderer = useIconApi({ ...options, data });
  // 图标原语初始化即创建，高层统一注册；底层销毁时负责从集合移除。
  if (renderer.iconLayer.value)
    options.viewer.scene.primitives.add(renderer.iconLayer.value);
  return { ...state, layer: renderer.iconLayer };
}

export type SingleRadarLayerProps<Q = unknown> = LayerSource<
  SingleRadarData,
  Q
> &
  LayerControl & {
    config: Ref<SingleRadarOptions>;
    colorConfig: Ref<ColorConfig | undefined>;
    viewType?: Ref<SingleRadarViewType[]>;
    elevation?: Ref<number>;
    azimuth?: Ref<number>;
    ppiOpacity?: Ref<number>;
    rhiOpacity?: Ref<number>;
    showCenter?: Ref<boolean>;
    showScope?: Ref<boolean>;
    terrain?: Ref<unknown>;
    onAzimuthChange?: (azimuth: number) => void;
  };
/** 组合单雷达体扫数据加载与 SingleRadarPrimitive 渲染生命周期；不依赖宿主 Store。 */
export function useSingleRadarLayer<Q = unknown>(
  options: SingleRadarLayerProps<Q>,
) {
  const enabled = options.enabled ?? ref(true);
  const state = useLayerSource(options, enabled);
  const renderer = useSingleRadarPrimitive({
    ...options,
    data: state.data,
    enabled,
  });
  return { ...state, ...renderer };
}
