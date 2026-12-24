import { onScopeDispose, readonly, ref, watch, type Ref } from 'vue';
import type { Viewer } from 'cesium';
import {
  RasterConstructor,
  type RasterInitOptions,
  type RasterRenderer,
  type ColorConfig,
} from './expander';
export type { ColorConfig, RasterInitOptions, RasterRenderer } from './expander';

/** 归一化栅格：边界按经纬度排列，scale/offset 用于恢复物理量。 */
export interface GridData {
  positions: [number, number, number, number];
  width: number;
  height: number;
  data: ArrayLike<number>;
  scale: number;
  offset: number;
  invalid: number;
}

/** 单块或多分块二维格点数据输入。 */
export type GridDataInput = GridData | GridData[] | null | undefined;

/** 可选的响应式渲染外观与过渡选项；未传入时沿用原有默认配置。 */
export interface LayerRenderOptions {
  opacity?: Ref<number | undefined>;
  dataSmoothness?: Ref<boolean | number | undefined>;
  dataSmoothnessStrength?: Ref<number | undefined>;
  spatialFilterRadius?: Ref<number | undefined>;
  colorSmoothness?: Ref<boolean | undefined>;
  colorTransitionWidth?: Ref<number | undefined>;
  gaussian?: Ref<boolean | undefined>;
  gaussianNumber?: Ref<number | undefined>;
  zIndex?: Ref<number | undefined>;
  filter?: Ref<[number, number][] | undefined>;
  twinkle?: Ref<[number, number][] | undefined>;
  twinkleInterval?: Ref<number | undefined>;
  dataTransition?: Ref<boolean | undefined>;
  dataTransitionDuration?: Ref<number | undefined>;
  renderScope?: Ref<[number, number, number, number] | undefined>;
}

export interface LayerOptions extends LayerRenderOptions {
  viewer: Viewer;
  data: Ref<GridDataInput>;
  enabled: Ref<boolean>;
  colorConfig: Ref<ColorConfig>;
}

function normalizeGridList(input: GridDataInput): GridData[] {
  if (!input) return [];
  return Array.isArray(input) ? input.filter(Boolean) : [input];
}

export function useLayerPrimitive(options: LayerOptions) {
  // 保持数组引用稳定，调用方拿到的 layer 始终对应当前原语集合。
  const layer: RasterRenderer[] = [];
  const transitioning = ref(false);
  let updateToken = 0;
  let rafId: number | null = null;
  let rafFrames = 0;

  const stopRenderPump = () => {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    rafFrames = 0;
  };

  const requestSceneRender = () => {
    const scene = (options.viewer as any)?.scene;
    if (!scene || typeof scene.requestRender !== 'function') return;
    scene.requestRender();
  };

  /**
   * 兼容 Cesium requestRenderMode: true。
   * LayerPrimitive 新建 GroundPrimitive 时初始 show=false，需在异步几何编译 ready 后的
   * 下一帧 preRender 才会置 show=true；在过渡动画期间也需持续驱动 preRender。
   */
  const pumpUntilReady = () => {
    requestSceneRender();
    const scene = (options.viewer as any)?.scene;
    if (
      !scene?.requestRenderMode ||
      typeof requestAnimationFrame !== 'function'
    ) {
      return;
    }
    stopRenderPump();
    const tick = () => {
      rafId = null;
      const viewer = options.viewer as any;
      if (!viewer || viewer.isDestroyed?.()) return;
      requestSceneRender();
      const hasPendingPrimitive = layer.some(
        (item) =>
          item.primitive && (!item.primitive.ready || !item.primitive.show),
      );
      rafFrames += 1;
      if ((hasPendingPrimitive || transitioning.value) && rafFrames < 180) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
  };

  const clear = () => {
    updateToken += 1;
    transitioning.value = false;
    stopRenderPump();
    while (layer.length) layer.pop()?.destroy();
    requestSceneRender();
  };

  const buildInitOptions = (
    gridData2D: GridData,
    colorConfig: ColorConfig,
  ): RasterInitOptions => {
    const init: RasterInitOptions = {
      viewer: options.viewer,
      gridData2D,
      colorConfig,
      opacity: options.opacity?.value ?? 0.8,
      colorSmoothness: options.colorSmoothness?.value ?? false,
      dataSmoothness: options.dataSmoothness?.value ?? 0,
      gaussian: options.gaussian?.value ?? false,
    };
    if (options.colorTransitionWidth?.value !== undefined)
      init.colorTransitionWidth = options.colorTransitionWidth.value;
    if (options.dataSmoothnessStrength?.value !== undefined)
      init.dataSmoothnessStrength = options.dataSmoothnessStrength.value;
    if (options.spatialFilterRadius?.value !== undefined)
      init.spatialFilterRadius = options.spatialFilterRadius.value;
    if (options.gaussianNumber?.value !== undefined)
      init.gaussianNumber = options.gaussianNumber.value;
    if (options.zIndex?.value !== undefined) init.zIndex = options.zIndex.value;
    if (options.filter?.value !== undefined) init.filter = options.filter.value;
    if (options.twinkle?.value !== undefined) init.twinkle = options.twinkle.value;
    if (options.twinkleInterval?.value !== undefined)
      init.twinkleInterval = options.twinkleInterval.value;
    if (options.dataTransition?.value !== undefined)
      init.dataTransition = options.dataTransition.value;
    if (options.dataTransitionDuration?.value !== undefined)
      init.dataTransitionDuration = options.dataTransitionDuration.value;
    if (options.renderScope?.value !== undefined)
      init.renderScope = options.renderScope.value;
    return init;
  };

  const syncData = (
    data: GridDataInput,
    enabled: boolean,
    colorConfig: ColorConfig,
  ) => {
    const list = normalizeGridList(data);
    if (!enabled || list.length === 0) {
      clear();
      return;
    }

    if (layer.length === list.length) {
      const token = ++updateToken;
      const promises: Promise<void>[] = [];
      for (let i = 0; i < list.length; i += 1) {
        const result = layer[i].update({
          gridData2D: list[i],
          colorConfig,
          ...(options.filter?.value !== undefined
            ? { filter: options.filter.value }
            : {}),
          ...(options.twinkle?.value !== undefined
            ? { twinkle: options.twinkle.value }
            : {}),
        });
        if (result && typeof (result as Promise<void>).then === 'function') {
          promises.push(result as Promise<void>);
        }
      }
      if (promises.length > 0) {
        transitioning.value = true;
        Promise.allSettled(promises).finally(() => {
          if (token === updateToken) {
            transitioning.value = false;
            requestSceneRender();
          }
        });
      } else {
        transitioning.value = false;
      }
      pumpUntilReady();
      return;
    }

    clear();
    for (let i = 0; i < list.length; i += 1) {
      layer.push(new RasterConstructor(buildInitOptions(list[i], colorConfig)));
    }
    pumpUntilReady();
  };

  // 数据或开关变化时按块数复用或重建原语。
  watch(
    [options.data, options.enabled],
    ([data, enabled]) => {
      syncData(data, enabled, options.colorConfig.value);
    },
    { immediate: true },
  );

  // 仅色标变化时优先走轻量 updateColor，兼容未实现 updateColor 的替身。
  watch(options.colorConfig, (colorConfig) => {
    if (!options.enabled.value || layer.length === 0) return;
    const list = normalizeGridList(options.data.value);
    for (let i = 0; i < layer.length; i += 1) {
      const item = layer[i];
      if (typeof item.updateColor === 'function') {
        item.updateColor(colorConfig);
      } else if (list[i]) {
        item.update({ gridData2D: list[i], colorConfig });
      }
    }
    pumpUntilReady();
  });

  if (options.opacity) {
    watch(options.opacity, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.updateOpacity?.(value);
      requestSceneRender();
    });
  }
  if (options.dataSmoothness) {
    watch(options.dataSmoothness, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.switchDataSmoothness?.(Boolean(value));
      requestSceneRender();
    });
  }
  if (options.dataSmoothnessStrength) {
    watch(options.dataSmoothnessStrength, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.setDataSmoothnessStrength?.(value);
      requestSceneRender();
    });
  }
  if (options.spatialFilterRadius) {
    watch(options.spatialFilterRadius, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.setSpatialFilterRadius?.(value);
      requestSceneRender();
    });
  }
  if (options.colorSmoothness) {
    watch(options.colorSmoothness, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.switchColorSmoothness?.(value);
      requestSceneRender();
    });
  }
  if (options.colorTransitionWidth) {
    watch(options.colorTransitionWidth, (value) => {
      for (const item of layer) item.setColorTransitionWidth?.(value);
      requestSceneRender();
    });
  }
  if (options.gaussian) {
    watch(options.gaussian, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.switchGaussian?.(value);
      requestSceneRender();
    });
  }
  if (options.gaussianNumber) {
    watch(options.gaussianNumber, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.changeGaussianNumber?.(value);
      requestSceneRender();
    });
  }
  if (options.dataTransition) {
    watch(options.dataTransition, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.switchDataTransition?.(value);
      requestSceneRender();
    });
  }
  if (options.dataTransitionDuration) {
    watch(options.dataTransitionDuration, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.changeDataTransitionDuration?.(value);
      requestSceneRender();
    });
  }
  if (options.zIndex) {
    watch(options.zIndex, (value) => {
      if (value === undefined) return;
      for (const item of layer) item.updateZIndex?.(value);
      requestSceneRender();
    });
  }
  if (options.filter || options.twinkle) {
    const sources = [options.filter, options.twinkle].filter(
      Boolean,
    ) as Ref<unknown>[];
    watch(sources, () => {
      for (const item of layer) {
        item.updateFilterAndTwinkle?.({
          filter: options.filter?.value,
          twinkle: options.twinkle?.value,
        });
      }
      pumpUntilReady();
    });
  }
  if (options.renderScope) {
    // renderScope 仅在构造时生效，变化时重建原语以更新裁剪范围。
    watch(options.renderScope, () => {
      if (!options.enabled.value || layer.length === 0) return;
      const list = normalizeGridList(options.data.value);
      clear();
      for (let i = 0; i < list.length; i += 1) {
        layer.push(
          new RasterConstructor(
            buildInitOptions(list[i], options.colorConfig.value),
          ),
        );
      }
      pumpUntilReady();
    });
  }

  /** 将下一时次格点提前上传到 GPU 预备纹理槽位，配合播放态双纹理过渡使用。 */
  const prepareNext = (nextData: GridDataInput): boolean => {
    const nextList = normalizeGridList(nextData);
    if (nextList.length === 0 || nextList.length !== layer.length) return false;
    return layer.every((item, index) =>
      Boolean(item.prepareNextData?.(nextList[index])),
    );
  };

  onScopeDispose(clear);
  return {
    layer,
    transitioning: readonly(transitioning),
    prepareNext,
  };
}
