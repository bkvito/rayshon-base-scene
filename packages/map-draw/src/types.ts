/** move 释放地图交互；其余类型对应已有画笔的绘制形状。 */
export type DrawMode = 'move' | 'rect' | 'ellipse' | 'line';
export interface DrawStyle {
  color: string;
  size: number;
}
/** 每次启用创建独立适配器；dispose 必须释放事件和临时图形。 */
export interface DrawAdapter {
  setTool(mode: DrawMode, style: DrawStyle): void;
  clear(): void;
  dispose(): void;
}
export type DrawFactory = () => DrawAdapter;
/** 结构化约束允许注入 BrushPlugin，而不要求安装特定地图 SDK。 */
export interface BrushLike {
  bindLeftDown(options: DrawStyle & { type: string }): void;
  removeHandlers(): void;
  toggleMapMove(enabled: boolean): void;
  deleteAll(): void;
  destroy(): unknown;
  handler?: { destroy(): unknown; isDestroyed?(): boolean };
}
/** 记录地图原有交互状态，避免退出画笔后擅自启用宿主禁用的交互。 */
export interface CameraControls {
  enableRotate: boolean;
  enableTranslate: boolean;
  enableZoom: boolean;
  enableTilt: boolean;
  enableLook: boolean;
}
