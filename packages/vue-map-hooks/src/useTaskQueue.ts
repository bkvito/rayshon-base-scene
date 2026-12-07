import type { Ref } from 'vue';
import { useAsyncData } from './useAsyncData';
/** 管道内各阶段共享 T 类型，避免隐式 any 传播。 */
export function useTaskQueue<T>(
  model: Ref<T>,
  tasks: Array<(value: T) => T | Promise<T>>,
) {
  return useAsyncData(
    [model],
    async (signal) => {
      let value = model.value;
      for (const task of tasks) {
        if (signal.aborted) return undefined;
        value = await task(value);
      }
      return tasks.length ? value : undefined;
    },
    () => !!model.value,
  );
}
