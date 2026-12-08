import { watch, type Ref } from 'vue';
/** 高度列表的结构由宿主定义；这里只负责产品选择和配置同步。 */
export function useHeightAxis<T>(
  model: Ref<string>,
  config: () => Record<string, T>,
  update: (value?: T) => void,
  enabled: () => boolean,
) {
  watch([model, config, enabled], ([key, values, active]) =>
    update(active ? values?.[key] : undefined),
  );
}
