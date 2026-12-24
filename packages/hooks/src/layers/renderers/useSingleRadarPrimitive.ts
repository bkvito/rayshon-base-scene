import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import {
  SingleRadarConstructor,
  type ColorConfig,
  type SingleRadarAzimuthProperty,
  type SingleRadarData,
  type SingleRadarOptions,
  type SingleRadarRenderer,
  type SingleRadarViewType,
} from './expander';

export type {
  SingleRadarAzimuthProperty,
  SingleRadarData,
  SingleRadarOptions,
  SingleRadarRenderer,
  SingleRadarViewType,
} from './expander';

export interface UseSingleRadarPrimitiveProps {
  data: Ref<SingleRadarData | null | undefined>;
  enabled: Ref<boolean>;
  config: Ref<SingleRadarOptions>;
  colorConfig: Ref<ColorConfig | undefined>;
  viewType?: Ref<SingleRadarViewType[]>;
  elevation?: Ref<number>;
  azimuth?: Ref<number>;
  /** 0 到 1 的透明度值。 */
  ppiOpacity?: Ref<number>;
  /** 0 到 1 的透明度值。 */
  rhiOpacity?: Ref<number>;
  showCenter?: Ref<boolean>;
  showScope?: Ref<boolean>;
  /** 可选地形数据，非空时通过原语静态方法 installTerrain 注入。 */
  terrain?: Ref<unknown>;
  /** 在地图上拖拽 RHI 方位线时回调最新方位角。 */
  onAzimuthChange?: (azimuth: number) => void;
}

function buildSwitchPayload(
  data: SingleRadarData | null,
  colorConfig: ColorConfig | undefined,
): Record<string, unknown> {
  if (!data) return { data: null };
  const center =
    data.center ??
    (typeof data.lon === 'number' && typeof data.lat === 'number'
      ? [data.lon, data.lat]
      : undefined);
  return {
    ...data,
    ...(center ? { center } : {}),
    ...(colorConfig ? { colorConfig } : {}),
  };
}

/** 管理 SingleRadarPrimitive 生命周期：数据变更走 switchRadar，纯视觉参数就地更新不重建原语。 */
export function useSingleRadarPrimitive(
  options: UseSingleRadarPrimitiveProps,
) {
  const layer = shallowRef<SingleRadarRenderer | null>(null);
  let azimuthListener: ((property: SingleRadarAzimuthProperty) => void) | null =
    null;

  const dispose = () => {
    if (layer.value && azimuthListener) {
      layer.value.removeEventListener?.('azimuth', azimuthListener);
      azimuthListener = null;
    }
    layer.value?.destroy();
    layer.value = null;
  };

  const syncVisibility = (instance: SingleRadarRenderer) => {
    if (options.showCenter) {
      instance.changeCenterVisible(options.showCenter.value);
    }
    if (options.showScope) {
      instance.changeRadarCircle(options.showScope.value);
    }
  };

  if (options.terrain) {
    watch(
      options.terrain,
      (terrain) => {
        if (terrain) SingleRadarConstructor.installTerrain?.(terrain);
      },
      { immediate: true },
    );
  }

  watch(
    [options.data, options.enabled, options.config, options.colorConfig],
    ([data, enabled, config, colorConfig], previous) => {
      if (!enabled || data === undefined) {
        dispose();
        return;
      }

      // 构造配置替换时销毁并重建，覆盖无 setter 的构造参数。
      if (layer.value && previous && config !== previous[2]) {
        dispose();
      }

      if (!layer.value) {
        if (data === null) return;
        const payload = buildSwitchPayload(data, colorConfig);
        // SingleRadarPrimitive 构造阶段即读取体扫数据、极坐标角度表、站点中心与视图类型并执行首次渲染。
        const instance = new SingleRadarConstructor({
          ...config,
          ...payload,
          center:
            (payload.center as [number, number] | undefined) ??
            (config.center as [number, number] | undefined) ?? [0, 0],
          elevationList: data.elevationList ?? [],
          azimuthList: data.azimuthList ?? [],
          viewType: options.viewType
            ? [...options.viewType.value]
            : Array.isArray(config.viewType)
              ? [...config.viewType]
              : [],
          azimuth: options.azimuth
            ? options.azimuth.value
            : typeof config.azimuth === 'number'
              ? config.azimuth
              : 0,
          ...(options.elevation
            ? { elevation: options.elevation.value }
            : {}),
          ...(options.ppiOpacity
            ? { ppiOpacity: options.ppiOpacity.value }
            : {}),
          ...(options.rhiOpacity
            ? { rhiOpacity: options.rhiOpacity.value }
            : {}),
        });
        if (options.onAzimuthChange) {
          azimuthListener = (property) => {
            const value = property?.getValue?.();
            if (typeof value === 'number' && Number.isFinite(value)) {
              options.onAzimuthChange?.(Math.round(value));
            }
          };
          instance.addEventListener?.('azimuth', azimuthListener);
        }
        layer.value = instance;
        syncVisibility(instance);
        return;
      }

      if (
        !previous ||
        data !== previous[0] ||
        colorConfig !== previous[3]
      ) {
        layer.value.switchRadar(buildSwitchPayload(data, colorConfig));
        syncVisibility(layer.value);
      }
    },
    { immediate: true },
  );

  if (options.elevation) {
    watch(options.elevation, (value) => {
      layer.value?.changeElevation(value);
    });
  }
  if (options.azimuth) {
    watch(options.azimuth, (value) => {
      layer.value?.changeAzimuth(value);
    });
  }
  if (options.ppiOpacity) {
    watch(options.ppiOpacity, (value) => {
      layer.value?.changePPIOpacity(value);
    });
  }
  if (options.rhiOpacity) {
    watch(options.rhiOpacity, (value) => {
      layer.value?.changeRHIOpacity(value);
    });
  }
  if (options.viewType) {
    watch(options.viewType, (value) => {
      layer.value?.changeViewType([...value]);
    });
  }
  if (options.showCenter) {
    watch(options.showCenter, (value) => {
      layer.value?.changeCenterVisible(value);
    });
  }
  if (options.showScope) {
    watch(options.showScope, (value) => {
      layer.value?.changeRadarCircle(value);
    });
  }

  onScopeDispose(dispose);
  return { layer, dispose };
}
