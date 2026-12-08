/** position 为目标元素内的 CSS 像素，clientPosition 用于页面浮层定位。 */
export interface PickPoint {
  x: number;
  y: number;
}
/** 行数据不带产品或 Store 约束，可展示任意业务查询结果。 */
export interface PickRow {
  id?: string;
  label: string;
  value: string | number;
  unit?: string;
}
export interface PickResult {
  title?: string;
  rows: readonly PickRow[];
}
/** signal 在鼠标移走、重新查询和卸载时中止旧请求，避免过期结果覆盖新位置。 */
export interface PickContext {
  position: PickPoint;
  clientPosition: PickPoint;
  signal: AbortSignal;
}
export interface MapPickOptions {
  /** 使用 getter 支持地图晚于工具栏创建。 */
  target: HTMLElement | null | (() => HTMLElement | null | undefined);
  resolve: (
    context: PickContext,
  ) => PickResult | null | Promise<PickResult | null>;
  /** 数据或时间变化时更新此值，重新查询最后一个位置。 */
  revision?: unknown;
  pinOnClick?: boolean;
  /** 可选地理锚点适配；库不解释锚点结构，地图移动时由宿主投影回画布。 */
  captureAnchor?: (position: PickPoint) => unknown;
  projectAnchor?: (anchor: unknown) => PickPoint | null | undefined;
  subscribeViewChange?: (refresh: () => void) => () => void;
}
/** 经纬度格点为行优先数据；start/end 是外边界，沿用现有气象文件的单元格约定。 */
export interface PickGrid {
  type: string;
  data: ArrayLike<number>;
  width: number;
  height: number;
  startPoint: readonly number[];
  endPoint: readonly number[];
  scale?: number;
  offset?: number;
  invalid?: number;
}
