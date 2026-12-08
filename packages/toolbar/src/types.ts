/** 工具展示契约；内置工具使用固定业务标识，扩展工具可自定义。 */
export interface ToolbarItem {
  value: string;
  /** label 提供完整提示，title 用于按钮短标题。 */
  label: string;
  title?: string;
  /** icon 是文本图标，字体图标或 SVG 通过插槽接入。 */
  icon?: string;
  /** action 每次触发；toggle 根据宿主 checked 反转。 */
  kind?: 'action' | 'toggle';
  checked?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}
/** 地图状态由宿主计算；barWidth 的单位是 CSS 像素。 */
export interface ToolbarScaleState {
  distanceLabel?: string;
  barWidth?: number;
  longitude?: string | number;
  latitude?: string | number;
}
/** 测距面板状态；toolId 用于将面板定位到对应按钮。 */
export interface ToolbarRanging {
  toolId: string;
  active: boolean;
  drawing?: boolean;
  hint?: string;
}

/** 固定业务标识用于接入地图命令，无需重复声明按钮名称。 */
export type ToolbarToolId =
  | 'restoreView'
  | 'topView'
  | 'ranging'
  | 'mouseValue'
  | 'drawTool'
  | 'map'
  | 'fullScreen';
/** 按标识控制可见性；省略的项默认显示。 */
export type ToolbarVisibility = Partial<Record<ToolbarToolId, boolean>>;
/** 宿主按需接管选中状态，未配置项由组件独立维护。 */
export type ToolbarChecked = Partial<Record<ToolbarToolId, boolean>>;
export type {
  BasemapOption,
  BasemapConfig,
  TileSource,
  WindySource,
  LayerStyle,
} from '@rayshon/map-switcher';
