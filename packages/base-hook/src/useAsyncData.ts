import { shallowRef, ref, watch, onScopeDispose, type WatchSource } from 'vue';
/** sources 只决定何时加载；load 由适配层读取最新参数并执行请求。 */
export function useAsyncData<T>(
  sources: WatchSource[],
  load: (signal: AbortSignal) => Promise<T>,
  enabled: () => boolean = () => true,
  options: { immediate?: boolean } = {},
) {
  const data = shallowRef<T>();
  const error = shallowRef<unknown>();
  const loading = ref(false);
  // 每次输入变化同步递增版本，防止旧请求在下一轮 watcher 执行前写回。
  let version = 0;
  let controller: AbortController | undefined;
  const invalidate = () => {
    version++;
    controller?.abort();
  };
  watch(sources, invalidate, { flush: 'sync' });
  watch(
    sources,
    async () => {
      const requestVersion = version;
      controller = new AbortController();
      error.value = undefined;
      if (!enabled()) {
        data.value = undefined;
        loading.value = false;
        return;
      }
      loading.value = true;
      try {
        const result = await load(controller.signal);
        if (version === requestVersion) data.value = result;
      } catch (reason) {
        if (version === requestVersion) {
          error.value = reason;
          data.value = undefined;
        }
      } finally {
        if (version === requestVersion) loading.value = false;
      }
    },
    { immediate: options.immediate ?? false },
  );
  onScopeDispose(() => {
    invalidate();
    loading.value = false;
  });
  return { data, loading, error };
}
