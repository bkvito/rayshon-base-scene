import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import { createBasemapController } from './controller';
import { useTerrain } from './useTerrain';
import type { BasemapConfig, BasemapController, BasemapViewer } from './types';

/** 视图只读当前选择并提交操作，控制器的释放权留给创建绑定的作用域。 */
export interface BasemapBinding {
  readonly ready: boolean;
  readonly value: string;
  readonly terrainEnabled: boolean;
  select(value: string): Promise<boolean>;
  setTerrainEnabled(enabled: boolean): void;
}

export function useBasemapBinding(options: {
  viewer: () => BasemapViewer | undefined;
  config: () => BasemapConfig | undefined;
  value: Ref<string>;
  terrainEnabled: Ref<boolean>;
  refresh?: () => unknown;
  onError: (error: unknown, source: 'imagery' | 'terrain') => void;
  onSuccess?: (source: 'imagery' | 'terrain') => void;
}, createController = createBasemapController): BasemapBinding {
  /** ready 表示已连接原生 Viewer，防止晚传实例时提前提交选择。 */
  const ready = shallowRef(false);
  /** controller 仅拥有底图；connected/configured 记录当前连接和配置引用。 */
  let controller: BasemapController | undefined;
  let connected: BasemapViewer | undefined;
  let configured: BasemapConfig | undefined;
  // applied 只在控制器实际接收配置后更新，确保快速修改配置和模型时最后一份配置生效。
  let applied: BasemapConfig | undefined;
  /** requested 记录模型输入，emittedValue 区分成功回写与外部切换请求。 */
  let requested: string | undefined;
  let emittedValue: string | undefined;
  /** version 过滤过期回调；cleanup 等待旧图层清理，避免同一实例重新接入时交叉覆盖颜色。 */
  let version = 0;
  let cleanup: Promise<void> = Promise.resolve();

  watch(
    [
      options.viewer,
      options.config,
      options.value,
      () => options.refresh?.(),
    ],
    async ([viewer, config, value]) => {
      // 面板关闭、折叠、隐藏不改变地图连接，也不重复请求瓦片。
      if (viewer === connected && config === configured && value === requested)
        return;
      const ticket = ++version;
      const reconnect = viewer !== connected || !config;
      const configChanged = configured !== config;
      const isEcho = !reconnect && !configChanged && emittedValue === value;
      emittedValue = undefined;
      if (reconnect) {
        cleanup = controller?.destroy() ?? cleanup;
        controller = undefined;
        applied = undefined;
        ready.value = false;
      }
      connected = viewer;
      configured = config;
      requested = value;
      try {
        await cleanup;
        if (ticket !== version || !viewer || !config) return;
        if (!controller)
          controller = createController({ viewer, config });
        else if (applied !== config) controller.setConfig(config);
        applied = config;
        ready.value = true;
        if (!isEcho && await controller.switchTo(value) && ticket === version) options.onSuccess?.('imagery');
      } catch (error) {
        if (ticket === version) options.onError(error, 'imagery');
      }
    },
    { immediate: true },
  );

  async function select(value: string) {
    // 未配置服务时保留旧版事件模式，由宿主处理实际图层。
    if (!options.config()) {
      options.value.value = value;
      return true;
    }
    const active = controller;
    const ticket = version;
    if (!ready.value || !active) return false;
    try {
      if (
        (await active.switchTo(value)) &&
        active === controller &&
        ticket === version
      ) {
        emittedValue = value;
        options.value.value = value;
        options.onSuccess?.('imagery');
        return true;
      }
    } catch (error) {
      if (active === controller && ticket === version) options.onError(error, 'imagery');
    }
    return false;
  }

  useTerrain(
    () => ready.value ? options.viewer() : undefined,
    () => options.config()?.terrainUrl,
    options.terrainEnabled,
    error => options.onError(error, 'terrain'),
    () => options.onSuccess?.('terrain'),
  );

  onScopeDispose(() => {
    version++;
    ready.value = false;
    void controller?.destroy();
    controller = undefined;
  });
  return {
    get ready() { return ready.value; },
    get value() { return options.value.value; },
    get terrainEnabled() { return options.terrainEnabled.value; },
    select,
    setTerrainEnabled(enabled) { options.terrainEnabled.value = enabled; },
  };
}
