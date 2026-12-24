import { type Ref, type WatchSource } from 'vue';
import { useAsyncData } from '../hooks/useAsyncData';
/** currentTime 为实际查询日期；time 是预报时效占位值，本层不擅自再次偏移日期。 */
export interface UpdateDataRequest {
  currentTime: Date;
  matches: { height: number | undefined; time: string | number | undefined };
}
export type UpdateDataLoader<T> = (
  request: UpdateDataRequest,
  signal: AbortSignal,
) => Promise<T>;
export type UpdateDataField =
  | 'loader'
  | 'currentTime'
  | 'currentHeight'
  | 'forecastTime';
export interface UpdateDataProps<T> {
  loader: Ref<UpdateDataLoader<T> | null | undefined>;
  currentTime?: Ref<Date | undefined>;
  currentHeight?: Ref<number | undefined>;
  forecastTime?: Ref<string | number | undefined>;
  enabled?: Ref<boolean>;
  /** 默认监听所有提供的输入；预报页面可只监听高度，避免和时间轴事件重复请求。 */
  watchFields?: readonly UpdateDataField[];
  /** 默认不立即请求，兼容旧调用；独立页面可显式启用首屏加载。 */
  immediate?: boolean;
}
export function useUpdateData<T>(options: UpdateDataProps<T>) {
  const fields = options.watchFields ?? [
    'loader',
    'currentTime',
    'currentHeight',
    'forecastTime',
  ];
  const sources: WatchSource[] = [];
  for (const field of new Set(fields)) {
    const source = options[field];
    if (source) sources.push(source);
  }
  // enabled 始终参与监听，使关闭动作能够及时使旧请求失效并清空数据。
  if (options.enabled) sources.push(options.enabled);
  return useAsyncData(
    sources,
    (signal) => {
      const loader = options.loader.value;
      const time = options.currentTime?.value;
      // 防御检查也覆盖外部直接修改引用的情况；错误经 error 返回，不泄漏未处理拒绝。
      if (!loader || !time || !Number.isFinite(time.getTime()))
        throw new Error(
          'useUpdateData requires a loader and a valid currentTime',
        );
      return loader(
        {
          currentTime: time,
          matches: {
            height: options.currentHeight?.value,
            time: options.forecastTime?.value,
          },
        },
        signal,
      );
    },
    () =>
      options.enabled?.value !== false &&
      !!options.loader.value &&
      !!options.currentTime?.value &&
      Number.isFinite(options.currentTime.value.getTime()),
    { immediate: options.immediate },
  );
}
