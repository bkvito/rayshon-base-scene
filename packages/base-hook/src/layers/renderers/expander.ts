import type { Viewer } from 'cesium';
// 上游包尚无完整类型声明；只在此处桥接运行时构造器，公开 API 使用本包的接口。
// @ts-ignore 上游 JavaScript 包没有声明文件。
import { Wind, Mark, LayerPrimitive, SingleRadarPrimitive } from 'rayshon-cesium-expander';
export interface Disposable {
  destroy(): void;
}
/** 栅格原语初始化参数（与 rayshon-cesium-expander LayerPrimitive 对齐）。 */
export interface RasterInitOptions {
  viewer: Viewer;
  gridData2D: import('./useLayerPrimitive').GridData;
  colorConfig: ColorConfig;
  opacity?: number;
  colorSmoothness?: boolean;
  colorTransitionWidth?: number;
  dataSmoothness?: boolean | number;
  dataSmoothnessStrength?: number;
  spatialFilterRadius?: number;
  gaussian?: boolean;
  gaussianNumber?: number;
  zIndex?: number;
  filter?: [number, number][];
  twinkle?: [number, number][];
  twinkleInterval?: number;
  dataTransition?: boolean;
  dataTransitionDuration?: number;
  renderScope?: [number, number, number, number];
}
/** 栅格原语公开能力；参数由适配器转换成渲染库格式。 */
export interface RasterRenderer extends Disposable {
  primitive?: { ready?: boolean; show?: boolean } | null;
  update(options: {
    gridData2D: import('./useLayerPrimitive').GridData;
    colorConfig?: ColorConfig;
    filter?: [number, number][];
    twinkle?: [number, number][];
  }): Promise<void> | void;
  updateOpacity?(opacity: number): void;
  updateColor?(colorConfig: ColorConfig): void;
  switchDataSmoothness?(enabled: boolean): void;
  setDataSmoothnessStrength?(strength: number): void;
  setSpatialFilterRadius?(radius: number): void;
  switchColorSmoothness?(enabled: boolean): void;
  setColorTransitionWidth?(width?: number): void;
  switchGaussian?(enabled: boolean): void;
  changeGaussianNumber?(value: number): void;
  switchDataTransition?(enabled: boolean): void;
  changeDataTransitionDuration?(duration: number): void;
  updateFilterAndTwinkle?(options: {
    filter?: [number, number][];
    twinkle?: [number, number][];
  }): void;
  updateZIndex?(zIndex: number): void;
  prepareNextData?(gridData2D: import('./useLayerPrimitive').GridData): boolean;
  removePrimitive?(): void;
}
export interface ColorConfig {
  list: Array<{ value: number; color: string; label?: string }>;
  min: number;
  max: number;
  mode: string;
  band?: string;
  label?: string;
  name?: string;
  unit?: string;
  accuracy?: number;
}
export interface WindData {
  dataList: Array<ArrayLike<number> | undefined>;
  invalidList: number[];
  startLon: number;
  startLat: number;
  endLon: number;
  endLat: number;
  gridX: number;
  gridY: number;
  plies: number;
  pliesStep?: number;
  heightList: number[];
  offset: Array<number | undefined>;
  scale: Array<number | undefined>;
  fileTime?: string;
}
export interface WindRenderer extends Disposable {
  changeData(data: (WindData & { height: number }) | null): void;
  changeHeight(index: number): void;
  changeViewType(value: number): void;
  changeArrowColors(value: string[]): void;
  changeFlowColors(value: string[]): void;
  changeGridDensity(value: number): void;
  changeDensity(value: number): void;
  changeSpeed(value: number): void;
  changeClampToGround(value: boolean): void;
  changeShaftWidth(value: number): void;
  canvasEntity: { rectangle: { height: number } };
}
export const WindConstructor = Wind as new (
  options: WindData & import('./useWindApi').WindOptions & { height: number },
) => WindRenderer;
export const RasterConstructor = LayerPrimitive as new (
  options: RasterInitOptions,
) => RasterRenderer;
export const MarkConstructor = Mark as new (
  id: string,
  viewer: Viewer,
  data: unknown[],
  options: { scaleRate: number; checkedCallback: (index: number) => void },
) => Disposable;

export type SingleRadarViewType = 'ppi' | 'rhi' | 'rcs' | (string & {});

/** 归一化单雷达极坐标体扫数据，业务原始 META_DATA 应由宿主格式转换层适配。 */
export interface SingleRadarData {
  data: ArrayLike<number> | null;
  type?: string;
  lon?: number;
  lat?: number;
  center?: [number, number];
  height?: number;
  stationHeight?: number;
  radius?: number;
  elevationList?: number[];
  eleSize?: number;
  azimuthList?: number[];
  allDis?: number;
  offset?: number;
  scale?: number;
  invalid?: number;
  pixelDatatype?: string;
  pixelFormat?: string;
  dataTextureRangeSize?: number;
  dataTextureChunkCount?: number;
  radarName?: string;
  ppiCircles?: number[];
  [key: string]: unknown;
}

export interface SingleRadarOptions {
  viewer: Viewer;
  wallHeight?: number;
  wallHeightScale?: number;
  viewWall?: boolean;
  ppiCircles?: number[];
  zIndex?: number;
  mouseValueOption?: Record<string, unknown>;
  otherEntityStyle?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SingleRadarAzimuthProperty {
  getValue(): number;
}

export interface SingleRadarRenderer extends Disposable {
  switchRadar(data: Record<string, unknown>): void;
  changeElevation(value: number): void;
  changeAzimuth(value: number): void;
  changePPIOpacity(value: number): void;
  changeRHIOpacity(value: number): void;
  changeViewType(value: SingleRadarViewType[]): void;
  changeCenterVisible(visible: boolean): void;
  changeRadarCircle(visible: boolean): void;
  addEventListener?(
    event: string,
    listener: (property: SingleRadarAzimuthProperty) => void,
  ): void;
  removeEventListener?(
    event: string,
    listener: (property: SingleRadarAzimuthProperty) => void,
  ): void;
}

export interface SingleRadarConstructorType {
  new (options: Record<string, unknown>): SingleRadarRenderer;
  installTerrain?(terrain: unknown): void;
}

export const SingleRadarConstructor =
  SingleRadarPrimitive as SingleRadarConstructorType;
