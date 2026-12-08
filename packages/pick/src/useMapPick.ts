import { shallowRef, watch, onScopeDispose, type Ref } from 'vue';
import type {
  MapPickOptions,
  PickContext,
  PickPoint,
  PickResult,
} from './types';

export function useMapPick(
  options: () => MapPickOptions | undefined,
  active: Ref<boolean>,
  onError: (error: unknown) => void,
) {
  /** result/position 只保存当前查询的展示状态；每个组件实例独立持有。 */
  const result = shallowRef<PickResult | null>(null);
  const position = shallowRef<PickPoint | null>(null);
  const pinned = shallowRef(false);
  const loading = shallowRef(false);
  let request: AbortController | undefined;
  let last: Omit<PickContext, 'signal'> | undefined;
  let anchor: unknown;
  let unbind = () => {};
  function cancel() {
    request?.abort();
    request = undefined;
    loading.value = false;
  }
  async function query(context: Omit<PickContext, 'signal'>) {
    cancel();
    const config = options();
    if (!active.value || !config) return;
    const controller = new AbortController();
    request = controller;
    last = context;
    position.value = context.clientPosition;
    result.value = null;
    loading.value = true;
    try {
      const value = await config.resolve({
        ...context,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) result.value = value;
    } catch (error) {
      if (!controller.signal.aborted) {
        result.value = null;
        onError(error);
      }
    } finally {
      if (request === controller) loading.value = false;
    }
  }
  function reset() {
    cancel();
    last = undefined;
    anchor = undefined;
    result.value = null;
    position.value = null;
    pinned.value = false;
  }
  function target() {
    const value = options()?.target;
    return typeof value === 'function' ? value() : value;
  }
  watch(
    [active, target, () => options()?.subscribeViewChange],
    ([enabled, element]) => {
      unbind();
      reset();
      if (!enabled || !element) return;
      function context(event: MouseEvent) {
        const bounds = element!.getBoundingClientRect();
        // DOM 鼠标坐标是视口坐标，减去元素左上角得到地图画布内 CSS 像素，不乘设备像素比。
        return {
          position: {
            x: event.clientX - bounds.left,
            y: event.clientY - bounds.top,
          },
          clientPosition: { x: event.clientX, y: event.clientY },
        };
      }
      const move = (event: MouseEvent) => {
        if (!pinned.value) void query(context(event));
      };
      const leave = () => {
        if (!pinned.value) reset();
      };
      const refresh = () => {
        if (!pinned.value || anchor == null || !options()?.projectAnchor)
          return;
        try {
          const projected = options()?.projectAnchor?.(anchor);
          if (!projected) {
            position.value = null;
            return;
          }
          const bounds = element!.getBoundingClientRect();
          // 投影返回画布坐标，加上元素偏移得到浮层使用的视口坐标。
          const clientPosition = {
            x: projected.x + bounds.left,
            y: projected.y + bounds.top,
          };
          if (
            position.value?.x === clientPosition.x &&
            position.value?.y === clientPosition.y
          )
            return;
          void query({ position: projected, clientPosition });
        } catch (error) {
          onError(error);
        }
      };
      const click = (event: MouseEvent) => {
        if (options()?.pinOnClick === false) return;
        const point = context(event);
        pinned.value = !pinned.value;
        try {
          anchor = pinned.value
            ? options()?.captureAnchor?.(point.position)
            : undefined;
        } catch (error) {
          pinned.value = false;
          onError(error);
        }
        void query(point);
      };
      element.addEventListener('mousemove', move);
      element.addEventListener('mouseleave', leave);
      element.addEventListener('click', click);
      let unsubscribe: (() => void) | undefined;
      try {
        unsubscribe = options()?.subscribeViewChange?.(refresh);
      } catch (error) {
        onError(error);
      }
      unbind = () => {
        unsubscribe?.();
        element.removeEventListener('mousemove', move);
        element.removeEventListener('mouseleave', leave);
        element.removeEventListener('click', click);
      };
    },
    { immediate: true, flush: 'post' },
  );
  watch(
    () => [options()?.resolve, options()?.revision],
    () => {
      if (last) void query(last);
    },
  );
  onScopeDispose(() => {
    unbind();
    reset();
  });
  return { result, position, pinned, loading, reset };
}
