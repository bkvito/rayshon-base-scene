export interface SideMenuNavItem {
  /** 稳定键名，通常对应分区的 anchorKey 或 key */
  key: string;
  /** 展示文本 */
  label: string;
  /** 图标图片 URL；未传时可使用 #icon 插槽或退化为首字徽标 */
  icon?: string;
  /** 图标尺寸（px），默认 20 */
  iconSize?: number;
  /** 是否禁用点击 */
  disabled?: boolean;
}

export interface SideMenuGroup<TMeta = Record<string, unknown>> {
  /** 分组在当前分区内的唯一键 */
  key: string;
  /** 分组标题（为空时不渲染标题行） */
  title?: string;
  /** 可选标题栏背景图 */
  backgroundImage?: string;
  /** 宿主透传的扩展元数据（如异步组件配置、extra 组件等） */
  meta?: TMeta;
}

export interface SideMenuSection<
  TGroupMeta = Record<string, unknown>,
  TSectionMeta = Record<string, unknown>,
> {
  /** 折叠面板唯一键 */
  key: string;
  /** 分区标题 */
  title: string;
  /** 用于左侧锚点定位与样式钩子的标识，缺省回退为 key */
  anchorKey?: string;
  /** 左侧快捷导航图标（与快捷栏共用同一份数据源时使用） */
  icon?: string;
  /** 左侧快捷导航图标尺寸（px） */
  iconSize?: number;
  /** 二级产品分组 */
  groups?: SideMenuGroup<TGroupMeta>[];
  /** 宿主透传的扩展元数据 */
  meta?: TSectionMeta;
}

export interface SideMenuProductItem<TMeta = Record<string, unknown>> {
  /** 产品唯一键 */
  key: string;
  /** 按钮文案 */
  label: string;
  /** 禁用态 */
  disabled?: boolean;
  /** 右上角角标文案，如 "new" */
  badge?: string;
  /** 原生 title 提示 */
  title?: string;
  /** 宿主透传元数据 */
  meta?: TMeta;
}

export interface ScrollToSectionOptions {
  /** 滚动行为，默认 'auto' */
  behavior?: ScrollBehavior;
  /** 是否触发闪烁高亮动画，默认 true */
  highlight?: boolean;
}

export interface SideMenuDrawerExpose {
  scrollToSection: (key: string, options?: ScrollToSectionOptions) => boolean;
  scrollToTop: () => void;
  getScrollContainer: () => HTMLElement | null;
}

export interface UseSideMenuOptions {
  /** 初始展开状态，默认 true */
  defaultOpen?: boolean;
  /** 初始高亮锚点，默认 '' */
  defaultActiveAnchor?: string;
  /** 获取当前所有分区，用于派生锚点列表与默认展开键 */
  getSections?: () => SideMenuSection[];
  /** 初始展开的分区键；省略且提供 getSections 时默认全部展开 */
  defaultExpandedKeys?: string[];
  /** 再次点击已激活锚点时是否取消激活，默认 true */
  allowDeselectAnchor?: boolean;
}
