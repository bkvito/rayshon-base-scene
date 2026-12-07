import type {
  BasemapViewer,
  BasemapConfig,
  BasemapController,
  BasemapLayers,
  BasemapRuntime,
} from './types';
import { defaultRuntime, validateSelection } from './runtime';

/** 一个 Viewer 交由一个控制器管理底图；业务覆盖图层始终归宿主管理。 */
export function createBasemapController(options: {
  viewer: BasemapViewer;
  config: BasemapConfig;
  runtime?: BasemapRuntime;
}): BasemapController {
  const { viewer, runtime = defaultRuntime } = options;
  /** config 是实例配置；队列中的每个请求捕获提交时的配置快照。 */
  let config = options.config;
  let owned: BasemapLayers = { layers: [] };
  let current: string | undefined;
  let destroyed = false;
  /** revision 使快速点击仅提交最后一次选择；queue 避免异步图层交叉创建。 */
  let revision = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const originalColor = viewer.scene.globe.baseColor;
  let showLabels = config.showLabels ?? false;
  let showWindyLabels = config.showWindyLabels ?? true;

  function remove(group: BasemapLayers) {
    if (!viewer.isDestroyed())
      group.layers.forEach((layer) => viewer.imageryLayers.remove(layer, true));
  }
  function applyLabels() {
    owned.labels?.forEach((layer) => {
      layer.show = showLabels;
    });
    owned.windyLabels?.forEach((layer) => {
      layer.show = showWindyLabels;
    });
    if (!viewer.isDestroyed()) viewer.scene.requestRender();
  }

  return {
    get current() {
      return current;
    },
    setConfig(next) {
      config = next;
      revision++;
      showLabels = next.showLabels ?? showLabels;
      showWindyLabels = next.showWindyLabels ?? showWindyLabels;
      applyLabels();
    },
    setLabels(show) {
      showLabels = show;
      applyLabels();
    },
    setWindyLabels(show) {
      showWindyLabels = show;
      applyLabels();
    },
    switchTo(value) {
      const request = ++revision;
      const snapshot = config;
      const task = queue.then(async () => {
        if (destroyed || viewer.isDestroyed())
          throw new Error('底图控制器或 Viewer 已销毁');
        if (request !== revision) return false;
        validateSelection(snapshot, value);
        const next = await runtime.build(viewer, snapshot, value);
        if (destroyed || viewer.isDestroyed() || request !== revision) {
          remove(next);
          return false;
        }
        remove(owned);
        owned = next;
        next.layers.forEach((layer) => {
          layer.show = true;
        });
        // 新图层从底部开始排序，确保已有气象等业务图层仍显示在底图上方。
        [...next.layers]
          .reverse()
          .forEach((layer) => viewer.imageryLayers.lowerToBottom(layer));
        viewer.scene.globe.baseColor = next.color ?? originalColor;
        current = value;
        applyLabels();
        return true;
      });
      // 吸收队列尾部的异常，让一次失败不会阻断后续重试；调用方仍收到 task 的错误。
      queue = task.catch(() => {});
      return task;
    },
    async destroy() {
      destroyed = true;
      revision++;
      await queue;
      remove(owned);
      owned = { layers: [] };
      if (!viewer.isDestroyed()) {
        viewer.scene.globe.baseColor = originalColor;
        viewer.scene.requestRender();
      }
    },
  };
}
