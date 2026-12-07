import type { ToolbarItem, ToolbarToolId } from './types';
/** 固定按钮定义负责名称、顺序与图标，调用方无需重复声明业务菜单。 */
export const defaultToolbarItems: readonly (ToolbarItem & {
  value: ToolbarToolId;
})[] = Object.freeze(
  [
    { value: 'restoreView', label: '还原', icon: '⌂', kind: 'action' },
    { value: 'topView', label: '垂直', icon: '↓', kind: 'action' },
    { value: 'ranging', label: '测距', icon: '↔', kind: 'toggle' },
    { value: 'mouseValue', label: '拾取', icon: '⌖', kind: 'toggle' },
    { value: 'drawTool', label: '画笔', icon: '✎', kind: 'toggle' },
    { value: 'map', label: '地图', icon: '▧', kind: 'toggle' },
    { value: 'fullScreen', label: '全屏', icon: '⛶', kind: 'action' },
  ].map((item) => Object.freeze(item)) as (ToolbarItem & {
    value: ToolbarToolId;
  })[],
);
