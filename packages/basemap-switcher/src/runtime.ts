import type { Viewer, ImageryLayer } from 'cesium';
import type { BasemapRuntime, BasemapLayers, BasemapConfig } from './types';

/** 动态加载引擎，让仅使用选择界面的项目无需初始化 Cesium。 */
export const defaultRuntime: BasemapRuntime = {
  async build(viewer, config, value) {
    // 上游 1.22.4 未发布声明；在包内限定所使用的接口，不把 any 传播给宿主。
    // @ts-ignore 上游包当前没有 .d.ts。
    const engine = (await import('rayshon-cesium-expander')) as {
      TilePlugin: new (viewer: Viewer) => {
        addImageLayer(
          url: string,
          format?: string,
          type?: string,
          params?: Record<string, unknown>,
        ): Promise<ImageryLayer>;
      };
      WindyTileProvider: new (options: Record<string, unknown>) => {
        tileLayers: ImageryLayer[];
      };
    };
    const { Color } = await import('cesium');
    /** result 保存本次创建的图层，失败时逐一回收，保留原来的底图。 */
    const result: BasemapLayers = { layers: [] };
    /** oldColor 防止上游构造器提前改变地球颜色，颜色在提交阶段统一生效。 */
    const oldColor = viewer.scene.globe.baseColor;
    try {
      if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) {
        result.color = Color.fromCssColorString(value);
      } else if (value === 'windy') {
        const windy = config.windy!;
        // 构造器同步添加多层；监听本次添加可在中途失败时完整回滚。
        const stopTracking = viewer.imageryLayers.layerAdded.addEventListener(
          (layer: ImageryLayer) => {
            layer.show = false;
            result.layers.push(layer);
          },
        );
        try {
          new engine.WindyTileProvider({
            viewer,
            showBaseColor: false,
            tileConfig: windy.tiles,
            labelTileConfig: {
              tileSize: 512,
              baseFontSize: 16,
              fontWeight: 600,
              fontColor: '#fff',
              maximumLevel: 16,
              minimumLevel: 0,
              ...windy.labels,
              load: windy.labels?.load ?? (() => Promise.resolve([])),
              tag: 'windy_label',
            },
          });
        } finally {
          stopTracking();
        }
        result.windyLabels = result.layers.slice(windy.tiles.length);
        windy.tiles.forEach((tile, index) =>
          Object.assign(result.layers[index], tile.style),
        );
        result.color = Color.fromCssColorString(
          windy.backgroundColor ?? '#a1beda',
        );
      } else {
        const source = config.tiles[value];
        /** plugin 仅提供图层创建能力；不调用全局 config，保证多个地图配置隔离。 */
        const plugin = new engine.TilePlugin(viewer);
        const base = await plugin.addImageLayer(
          source.tile,
          source.format,
          source.typeMap,
          source.params,
        );
        base.show = false;
        result.layers.push(base);
        Object.assign(base, source.style);
        if (source.tileLabel) {
          const label = await plugin.addImageLayer(
            source.tileLabel,
            source.formatLabel,
            source.typeMap,
            source.params,
          );
          label.show = false;
          result.layers.push(label);
          result.labels = [label];
        }
        result.color =
          value === 'mountains'
            ? Color.fromCssColorString('#9ab5ce')
            : source.typeMap === 'mapbox'
              ? Color.fromCssColorString('#0b0c28')
              : undefined;
      }
      return result;
    } catch (error) {
      result.layers.forEach((layer) =>
        viewer.imageryLayers.remove(layer, true),
      );
      throw error;
    } finally {
      viewer.scene.globe.baseColor = oldColor;
    }
  },
};

/** 在改变地图前验证配置，未知底图不能清空当前画面。 */
export function validateSelection(config: BasemapConfig, value: string): void {
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return;
  if (value === 'windy') {
    if (
      !config.windy?.tiles.length ||
      config.windy.tiles.some((tile) => !tile.url)
    ) {
      throw new Error('水系图需要配置 windy.tiles 的瓦片地址');
    }
    return;
  }
  const source = Object.prototype.hasOwnProperty.call(config.tiles, value)
    ? config.tiles[value]
    : undefined;
  if (!source?.tile) throw new Error(`底图未配置：${value}`);
  if (
    source.typeMap &&
    !['tianditu', 'gaode', 'gaode2', 'baidu', 'mapbox'].includes(source.typeMap)
  ) {
    throw new Error(`不支持的底图类型：${source.typeMap}`);
  }
}
