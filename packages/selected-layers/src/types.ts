/** 面板只读取展示字段，业务属性可以通过扩展接口保留在宿主状态中。 */
export interface SelectedLayerItem {
  /** 图层名称，用于列表主标题。 */
  label?: string;
  /** 所属产品组，用于列表副标题。 */
  group?: string;
  /** 图层开关；未提供时视为关闭。 */
  checked?: boolean;
  /** 是否列出该项；仅显式 false 隐藏，不影响实际图层开关。 */
  display?: boolean;
  /** 单个时刻，默认按浏览器本地时区显示。 */
  date?: Date | string | number;
  /** 时间范围文本，优先于单个时刻显示。 */
  timeRange?: string;
}

/** 记录键作为稳定图层标识，列表排序遵循对象枚举顺序。 */
export type SelectedLayerMap<T extends SelectedLayerItem = SelectedLayerItem> =
  Record<string, T>;

/** 状态仍归宿主管理，适配器仅把用户操作转发到宿主动作。 */
export interface SelectedLayersAdapter<T extends SelectedLayerItem> {
  getItems: () => SelectedLayerMap<T>;
  update: (key: string, patch: { checked: boolean }) => void;
  remove: (key: string) => void;
}
