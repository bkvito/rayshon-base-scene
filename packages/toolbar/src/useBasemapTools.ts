import { onScopeDispose, shallowRef, watch } from 'vue';
import type { Viewer } from 'cesium';
import {
  createBasemapController,
  type BasemapConfig,
  type BasemapController,
} from '@rayshon/map-switcher';
import { nativeViewer, type ToolbarViewer } from './useViewerTools';

/** 控制器跟随工具栏作用域；面板的 v-if 只负责选择界面的挂载。 */
export function useBasemapTools(options: {
  viewer: () => ToolbarViewer | null | undefined;
  config: () => BasemapConfig | undefined;
  value: () => string;
  refresh: () => unknown;
  onChange: (value: string) => void;
  onError: (error: unknown) => void;
}) {
  /** ready 表示已连接原生 Viewer，防止晚传实例时提前提交选择。 */
  const ready = shallowRef(false);
  /** controller 仅拥有底图；connected/configured 记录当前连接和配置引用。 */
  let controller: BasemapController | undefined;
  let connected: Viewer | undefined;
  let configured: BasemapConfig | undefined;
  /** requested 记录模型输入，emittedValue 区分成功回写与外部切换请求。 */
  let requested: string | undefined;
  let emittedValue: string | undefined;
  /** version 过滤过期回调；cleanup 等待旧图层清理，避免同一实例重新接入时交叉覆盖颜色。 */
  let version = 0;
  let cleanup: Promise<void> = Promise.resolve();

  watch(
    [
      () => nativeViewer(options.viewer()),
      options.config,
      options.value,
      options.refresh,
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
        ready.value = false;
      }
      connected = viewer;
      configured = config;
      requested = value;
      try {
        await cleanup;
        if (ticket !== version || !viewer || !config) return;
        if (!controller)
          controller = createBasemapController({ viewer, config });
        else if (configChanged) controller.setConfig(config);
        ready.value = true;
        if (!isEcho) await controller.switchTo(value);
      } catch (error) {
        if (ticket === version) options.onError(error);
      }
    },
    { immediate: true },
  );

  async function select(value: string) {
    // 未配置服务时保留旧版事件模式，由宿主处理实际图层。
    if (!options.config()) {
      options.onChange(value);
      return;
    }
    const active = controller;
    const ticket = version;
    if (!ready.value || !active) return;
    try {
      if (
        (await active.switchTo(value)) &&
        active === controller &&
        ticket === version
      ) {
        emittedValue = value;
        options.onChange(value);
      }
    } catch (error) {
      if (active === controller && ticket === version) options.onError(error);
    }
  }

  onScopeDispose(() => {
    version++;
    ready.value = false;
    void controller?.destroy();
    controller = undefined;
  });
  return { ready, select };
}
