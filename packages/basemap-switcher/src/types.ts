/** @ts-ignore 纯界面宿主可省略 Cesium；地图宿主安装后检查原生 Viewer 类型。 */
export type BasemapViewer = import('cesium').Viewer;
/** @ts-ignore Cesium 为可选对等依赖，此类型仅由地图运行时使用。 */
type ImageryLayer = import('cesium').ImageryLayer;
/** @ts-ignore Cesium 为可选对等依赖，此类型仅由地图运行时使用。 */
type Color = import('cesium').Color;

/** 单个换肤选项；value 对应宿主配置中的底图键。 */
export interface BasemapOption {
  /** 底图标识，用于选中匹配和换肤事件。 */
  value: string;
  /** 展示名称。 */
  label: string;
  /** 随包或由宿主提供的缩略图地址。 */
  thumbnail: string;
  /** color 使用颜色选择器，提交值为十六进制颜色。 */
  kind?: 'map' | 'color';
  /** 此底图暂不可用时禁用交互。 */
  disabled?: boolean;
}

/** 图层色调参数；直接使用 Cesium 的同名属性，避免宿主依赖图层下标。 */
export interface LayerStyle {
  brightness?: number;
  contrast?: number;
  hue?: number;
  saturation?: number;
  gamma?: number;
  alpha?: number;
}

/** 兼容 cesium.conf.ts 的影像瓦片条目。 */
export interface TileSource {
  tile: string;
  tileLabel?: string;
  typeMap?: 'tianditu' | 'gaode' | 'gaode2' | 'baidu' | 'mapbox' | string;
  format?: string;
  formatLabel?: string;
  params?: Record<string, unknown>;
  style?: LayerStyle;
}

/** 水系瓦片按数组顺序叠加；style 作用于对应图层。 */
export interface WindySource {
  tiles: Array<{ url: string; maximumLevel?: number; style?: LayerStyle }>;
  backgroundColor?: string;
  labels?: {
    tileSize?: number;
    baseFontSize?: number;
    fontWeight?: number;
    fontColor?: string;
    maximumLevel?: number;
    minimumLevel?: number;
    /** 返回城市名称与经纬度；不提供时使用空列表，避免请求未配置的服务。 */
    load?: (
      x: number,
      y: number,
      level: number,
    ) => Promise<
      Array<{
        name: string;
        lon: number;
        lat: number;
        type?: string;
      }>
    >;
  };
}

/** 所有服务地址由宿主提供，包不读取环境变量或应用路径。 */
export interface BasemapConfig {
  tiles: Record<string, TileSource>;
  /** 三维地形服务目录，Cesium 从该目录读取 layer.json 和高程瓦片。 */
  terrainUrl?: string;
  windy?: WindySource;
  showLabels?: boolean;
  showWindyLabels?: boolean;
}

/** 单次构建结果记录归属，切换时只移除这些图层。 */
export interface BasemapLayers {
  layers: ImageryLayer[];
  labels?: ImageryLayer[];
  windyLabels?: ImageryLayer[];
  color?: Color;
}

/** 渲染适配器用于测试或替换底层引擎；正常接入无需提供。 */
export interface BasemapRuntime {
  build(
    viewer: BasemapViewer,
    config: BasemapConfig,
    value: string,
  ): Promise<BasemapLayers>;
}

export interface BasemapController {
  readonly current: string | undefined;
  /** 返回 false 表示请求被更新的选择替代，未提交到地图。 */
  switchTo(value: string): Promise<boolean>;
  setConfig(config: BasemapConfig): void;
  setLabels(show: boolean): void;
  setWindyLabels(show: boolean): void;
  /** 销毁自身图层，不销毁宿主 Viewer。 */
  destroy(): Promise<void>;
}
