import { computed, ref, watch, type Ref } from 'vue';
import {
  useUpdateData,
  type UpdateDataLoader,
  type UpdateDataProps,
} from './useUpdateData';
/** 产品目录只要求标识和组名，其余元数据保留给宿主的加载器工厂。 */
export interface ProductItem {
  identify: string;
  menuGroup: string;
  name?: string;
}
export interface BindLoaderProps<P, T> {
  model: Ref<string>;
  products: Ref<readonly P[]>;
  getId: (product: P) => string;
  createLoader: (product: P) => UpdateDataLoader<T>;
}
export function useBindLoader<P, T>(options: BindLoaderProps<P, T>) {
  // computed 同时跟踪选择和异步目录；找不到产品时自然清空旧加载器。
  return computed(() => {
    const product = options.model.value
      ? options.products.value.find(
          (item) => options.getId(item) === options.model.value,
        )
      : undefined;
    return product ? options.createLoader(product) : undefined;
  });
}
export interface ProductGroupProps<P extends ProductItem, T> {
  products: Ref<readonly P[]>;
  groupName: string;
  defaultValue?: string;
  model?: Ref<string>;
  activeGroup?: Ref<string | undefined>;
  exclusive?: boolean;
  createLoader: (product: P) => UpdateDataLoader<T>;
}
export interface ProductBinding<P, T> {
  model: Ref<string>;
  productsGroup: Ref<readonly P[]>;
  loader: Ref<UpdateDataLoader<T> | undefined | null>;
}
export function useBindProductGroup<P extends ProductItem, T>(
  options: ProductGroupProps<P, T>,
): ProductBinding<P, T> {
  const model = options.model ?? ref(options.defaultValue ?? '');
  const productsGroup = computed(() =>
    options.products.value.filter(
      (item) => item.menuGroup === options.groupName,
    ),
  );
  if (options.activeGroup)
    watch(
      options.activeGroup,
      (active) => {
        if (
          options.exclusive !== false &&
          active &&
          active !== options.groupName
        )
          model.value = '';
      },
      { immediate: true },
    );
  const loader = useBindLoader({
    model,
    products: productsGroup,
    getId: (item) => item.identify,
    createLoader: options.createLoader,
  });
  return { model, productsGroup, loader };
}
export interface SelectionBinding {
  /** 外部状态以选中产品标识表达，空字符串代表取消。 */
  selected: Ref<string>;
  update: (value: string) => void;
  immediate?: boolean;
}
export function useBindSelect(model: Ref<string>, binding: SelectionBinding) {
  // 只有值不同才传播，防止双向同步产生递归写入；初始化默认以 model 为准。
  watch(
    model,
    (value) => {
      if (value !== binding.selected.value) binding.update(value);
    },
    { immediate: binding.immediate ?? false },
  );
  watch(binding.selected, (value) => {
    if (value !== model.value) model.value = value;
  });
}
export interface ColorBatchEvent {
  key: string;
  value: string;
  showGradient: boolean;
}
export interface ColorBatchBinding {
  key: string;
  showGradient?: boolean;
  notify: (event: ColorBatchEvent) => void;
  immediate?: boolean;
}
export function useBindColorBatch(
  model: Ref<string>,
  options: ColorBatchBinding,
) {
  watch(
    model,
    (value) =>
      options.notify({
        key: options.key,
        value,
        showGradient: options.showGradient ?? true,
      }),
    { immediate: options.immediate ?? false },
  );
}
export type ProductSource<P extends ProductItem, T> =
  | { group: ProductGroupProps<P, T>; binding?: never }
  | { binding: ProductBinding<P, T>; group?: never };
export type RealtimeProductProps<P extends ProductItem, T> = ProductSource<
  P,
  T
> &
  Omit<UpdateDataProps<T>, 'loader'> & {
    selection?: SelectionBinding;
    colorBatch?: ColorBatchBinding;
  };
/** 组合产品目录、选择同步、色标和数据更新，时间/高度以 Ref 接入任意 UI。 */
export function useRealtimeProduct<P extends ProductItem, T>(
  options: RealtimeProductProps<P, T>,
) {
  const binding = options.binding ?? useBindProductGroup(options.group!);
  if (options.selection) useBindSelect(binding.model, options.selection);
  if (options.colorBatch) useBindColorBatch(binding.model, options.colorBatch);
  const enabled = computed(
    () => !!binding.model.value && options.enabled?.value !== false,
  );
  const state = useUpdateData({ ...options, loader: binding.loader, enabled });
  return { ...binding, ...state };
}
export type ForecastProductProps<P extends ProductItem, T> = ProductSource<
  P,
  T
> &
  Omit<UpdateDataProps<T>, 'loader' | 'currentTime' | 'forecastTime'> & {
    selection?: SelectionBinding;
    colorBatch?: ColorBatchBinding;
    baseTime: Ref<Date | undefined>;
    forecastTime: Ref<string | number | undefined>;
  };
/** 预报时效以分钟为单位；只在本层偏移一次，useUpdateData 直接使用最终日期。 */
export function useForecastProduct<P extends ProductItem, T>(
  options: ForecastProductProps<P, T>,
) {
  const currentTime = computed(() => {
    const base = options.baseTime.value;
    const minutes = Number(options.forecastTime.value ?? 0);
    // Date 时间戳单位为毫秒，一分钟为 60×1000 毫秒；无效输入交由更新层停止加载。
    return base ? new Date(base.getTime() + minutes * 60 * 1000) : undefined;
  });
  const result = useRealtimeProduct<P, T>({
    ...options,
    currentTime,
  });
  return { ...result, currentTime };
}
