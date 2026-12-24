import { shallowRef, onScopeDispose, type ShallowRef } from 'vue';
/** subscribe 返回取消订阅函数，使时间源无需绑定具体 Store 或事件库。 */
export function useTimeline<T>(
  initial: T,
  subscribe: (receive: (value: T) => void) => () => void,
  enabled: () => boolean = () => true,
  onChange?: (value: T) => void,
): { current: ShallowRef<T> } {
  const current = shallowRef(initial);
  const stop = subscribe((value) => {
    if (enabled()) {
      current.value = value;
      onChange?.(value);
    }
  });
  onScopeDispose(stop);
  return { current };
}
