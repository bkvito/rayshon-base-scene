/** 色块与刻度定义；颜色接受 CSS 颜色文本，包不依赖地图引擎。 */
export interface LegendStop {
  /** 可选稳定键；省略时按原始顺序渲染。 */
  id?: string;
  color?: string;
  value?: string | number;
  label?: string | number;
  textDescription?: string | number;
  /** false 表示过滤该色块；缺省代表启用。 */
  checked?: boolean;
  /** 横向布局是否省略此刻度，保留色块宽度。 */
  skipValue?: boolean;
  /** 渐变模式仅为 gradient 类型显示数值刻度，兼容原色表。 */
  type?: string;
}
export interface LegendData {
  name?: string;
  unit?: string;
  /** middle 使用分类标签，其他值使用边界数值。 */
  mode?: string;
  list?: readonly LegendStop[];
  /** 纵向单色块高度，例如 14px。 */
  itemHeight?: string;
  group?: string;
  colorKey?: string;
  showGradient?: boolean;
}
/** group 表示业务实例，value 表示色表键；同一色表可供多个实例使用。 */
export interface LegendSelection {
  key: string;
  value?: string | null;
  showGradient?: boolean;
}
/** 宿主根据索引更新自己的色表，组件不修改传入对象。 */
export interface LegendToggle {
  index: number;
  checked: boolean;
  group?: string;
  colorKey?: string;
}
export type LegendPosition = 'left' | 'right' | 'center';
export type LegendFormatter = (
  stop: LegendStop,
  data: LegendData,
) => string | number;
