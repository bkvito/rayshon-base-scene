import { shallowRef, watchEffect, onScopeDispose } from 'vue';

/** target getter 支持懒创建容器；默认对整个页面使用浏览器原生全屏。 */
export type FullscreenTarget =
  | HTMLElement
  | null
  | (() => HTMLElement | null | undefined);
export function useFullscreen(
  target: () => FullscreenTarget | undefined,
  onChange: (value: boolean) => void,
  onError: (error: unknown) => void,
) {
  const active = shallowRef(false);
  const pending = shallowRef(false);
  let disposed = false;
  function element() {
    const value = target();
    return typeof value === 'function'
      ? value()
      : value === undefined
        ? typeof document === 'undefined'
          ? null
          : document.documentElement
        : value;
  }
  watchEffect((cleanup) => {
    const node = element();
    const doc = node?.ownerDocument;
    function sync() {
      const value = !!node && doc?.fullscreenElement === node;
      if (active.value !== value) {
        active.value = value;
        onChange(value);
      }
    }
    sync();
    doc?.addEventListener('fullscreenchange', sync);
    cleanup(() => doc?.removeEventListener('fullscreenchange', sync));
  });
  async function toggle() {
    if (pending.value || disposed) return;
    const node = element();
    if (!node) {
      onError(new Error('全屏目标尚未挂载'));
      return;
    }
    const doc = node.ownerDocument;
    pending.value = true;
    try {
      // 调用发生在按钮用户手势内，不先等待其他异步操作，以保留 Fullscreen API 所需的用户激活状态。
      if (doc.fullscreenElement === node) await doc.exitFullscreen();
      else {
        if (typeof node.requestFullscreen !== 'function')
          throw new Error('当前浏览器不支持 Fullscreen API');
        await node.requestFullscreen();
      }
    } catch (error) {
      if (!disposed) onError(error);
    } finally {
      if (!disposed) pending.value = false;
    }
  }
  onScopeDispose(() => {
    disposed = true;
  });
  return { active, pending, toggle };
}
