import { computed } from 'vue';
import type { SelectedLayerItem, SelectedLayersAdapter } from './types';

/** 每次调用独立绑定宿主状态，不创建全局单例或强制依赖某种 store。 */
export function useSelectedLayers<T extends SelectedLayerItem>(
  adapter: SelectedLayersAdapter<T>,
) {
  // items 保留所有项，使清空操作也能清理不在面板展示的业务图层。
  const items = computed(adapter.getItems);
  function toggle(key: string) {
    const item = items.value[key];
    if (item) adapter.update(key, { checked: !item.checked });
  }
  function remove(key: string) {
    if (items.value[key]) adapter.remove(key);
  }
  function clear() {
    // 先取得键的快照，避免删除期间枚举对象使剩余项漏删。
    Object.keys(items.value).forEach((key) => adapter.remove(key));
  }
  return { items, toggle, remove, clear };
}
