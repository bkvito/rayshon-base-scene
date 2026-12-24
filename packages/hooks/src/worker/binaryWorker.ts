import type { StaticDataSourceApi } from '../data/createLoader';
import {
  collectTransferables,
  detectMaxTextureSize,
  isInvalidBinaryResult,
  splitBinaryData,
  transformBinaryData,
  type BinaryConverter,
  type BinaryDataItem,
  type MaxTextureSize,
} from './binaryTransform';

export interface WorkerFetchMessage {
  type?: 'fetch';
  id: string;
  url: string;
  useGpu?: boolean;
  split?: boolean;
  token?: string;
  headers?: Record<string, string>;
}

export interface WorkerCancelMessage {
  type: 'cancel';
  id: string;
}

export type WorkerInboundMessage = WorkerFetchMessage | WorkerCancelMessage;

export interface WorkerResponseMessage {
  id: string;
  url: string;
  data: BinaryDataItem | BinaryDataItem[] | null;
  error?: string;
}

export interface WorkerScopeLike {
  onmessage: ((this: any, event: any) => any) | null;
  postMessage(message: WorkerResponseMessage, transfer?: Transferable[]): void;
}

export interface WorkerLike {
  onmessage: ((this: any, event: any) => any) | null;
  onerror: ((this: any, event: any) => any) | null;
  postMessage(message: WorkerInboundMessage): void;
  terminate(): void;
}

export interface BinaryWorkerHandlerOptions {
  converter: BinaryConverter;
  fetch?: typeof globalThis.fetch;
  resolveUrl?: (url: string) => string;
  maxTextureSize?: MaxTextureSize | (() => MaxTextureSize);
  /** 默认开启零拷贝 ArrayBuffer 转移，测试或共享缓冲场景可设为 false。 */
  transfer?: boolean;
}

function createAbortError(message = 'The operation was aborted'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

/** 创建可挂载到 Web Worker 的消息处理器，支持二进制拉取、解码、3D 超限分块及在途取消。 */
export function createBinaryWorkerHandler(options: BinaryWorkerHandlerOptions) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const inflight = new Map<string, AbortController>();
  let cachedMaxSize: MaxTextureSize | undefined;

  const getMaxTextureSize = (): MaxTextureSize => {
    if (typeof options.maxTextureSize === 'function') {
      return options.maxTextureSize();
    }
    if (options.maxTextureSize) return options.maxTextureSize;
    if (!cachedMaxSize) cachedMaxSize = detectMaxTextureSize();
    return cachedMaxSize;
  };

  return async (
    event: { data: WorkerInboundMessage },
    postMessage: (
      message: WorkerResponseMessage,
      transfer?: Transferable[],
    ) => void,
  ): Promise<void> => {
    const payload = event?.data;
    if (!payload) return;

    if (payload.type === 'cancel') {
      const controller = inflight.get(payload.id);
      if (controller) {
        controller.abort();
        inflight.delete(payload.id);
      }
      return;
    }

    const { id, url, useGpu = false, split = true, token, headers } = payload;
    if (!url) {
      postMessage({ id, url: '', data: null });
      return;
    }

    const controller = new AbortController();
    inflight.set(id, controller);

    try {
      const realUrl = options.resolveUrl ? options.resolveUrl(url) : url;
      const mergedHeaders: Record<string, string> = { ...(headers ?? {}) };
      if (token && !mergedHeaders.Authorization) {
        mergedHeaders.Authorization = token;
      }
      const hasHeaders = Object.keys(mergedHeaders).length > 0;
      const response = await fetchImpl(realUrl, {
        headers: hasHeaders ? mergedHeaders : undefined,
        signal: controller.signal,
      });

      if (!response || response.status !== 200) {
        postMessage({ id, url, data: null });
        return;
      }

      const buffer = await response.arrayBuffer();
      if (controller.signal.aborted) return;

      const converted = transformBinaryData(buffer, options.converter, useGpu);
      if (!converted) {
        postMessage({ id, url, data: null });
        return;
      }

      const finalData = split
        ? splitBinaryData(converted, getMaxTextureSize())
        : converted;
      const transferables =
        options.transfer === false ? undefined : collectTransferables(finalData);
      postMessage({ id, url, data: finalData }, transferables);
    } catch (reason) {
      if (controller.signal.aborted) return;
      const message =
        reason instanceof Error ? reason.message : String(reason);
      postMessage({ id, url, data: null, error: message });
    } finally {
      if (inflight.get(id) === controller) {
        inflight.delete(id);
      }
    }
  };
}

/** 在 Web Worker 入口文件中一步绑定 onmessage 处理器。 */
export function attachBinaryWorker(
  scope: WorkerScopeLike,
  options: BinaryWorkerHandlerOptions,
) {
  const handler = createBinaryWorkerHandler(options);
  scope.onmessage = (event) => {
    void handler(event, (message, transfer) => {
      if (transfer && transfer.length > 0) {
        scope.postMessage(message, transfer);
      } else {
        scope.postMessage(message);
      }
    });
  };
  return handler;
}

export interface BinaryWorkerClientOptions {
  createWorker: () => WorkerLike;
  getToken?: () => string | undefined;
  getHeaders?: () => Record<string, string> | undefined;
  defaultSplit?: boolean;
  defaultUseGpu?: boolean;
}

export interface BinaryWorkerRequestOptions {
  url: string;
  useGpu?: boolean;
  split?: boolean;
  token?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

interface PendingWaiter<T = unknown> {
  resolve: (value: T | null) => void;
  reject: (reason: unknown) => void;
  cleanup?: () => void;
}

interface PendingEntry {
  id: string;
  key: string;
  waiters: Set<PendingWaiter>;
}

export interface BinaryWorkerClient {
  request<T = BinaryDataItem | BinaryDataItem[]>(
    options: BinaryWorkerRequestOptions,
  ): Promise<T | null>;
  dispose(): void;
}

/** 主线程 Worker 调度客户端：懒创建单例 Worker、并发同 URL 请求去重、支持按调用方独立 AbortSignal 取消。 */
export function createBinaryWorkerClient(
  options: BinaryWorkerClientOptions,
): BinaryWorkerClient {
  let worker: WorkerLike | null = null;
  let disposed = false;
  let seq = 0;

  const pendingByKey = new Map<string, PendingEntry>();
  const pendingById = new Map<string, PendingEntry>();

  const settleAllWithError = (reason: unknown) => {
    const entries = Array.from(pendingById.values());
    pendingByKey.clear();
    pendingById.clear();
    for (const entry of entries) {
      for (const waiter of entry.waiters) {
        waiter.cleanup?.();
        waiter.reject(reason);
      }
      entry.waiters.clear();
    }
  };

  const resetWorker = () => {
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      worker = null;
    }
  };

  const ensureWorker = (): WorkerLike => {
    if (disposed) {
      throw new Error('BinaryWorkerClient has been disposed');
    }
    if (!worker) {
      const instance = options.createWorker();
      instance.onmessage = (event) => {
        const payload = event?.data;
        if (!payload?.id) return;
        const entry = pendingById.get(payload.id);
        if (!entry) return;
        pendingById.delete(entry.id);
        if (pendingByKey.get(entry.key) === entry) {
          pendingByKey.delete(entry.key);
        }
        const waiters = Array.from(entry.waiters);
        entry.waiters.clear();

        if (payload.error) {
          const err = new Error(payload.error);
          for (const waiter of waiters) {
            waiter.cleanup?.();
            waiter.reject(err);
          }
          return;
        }

        const result = isInvalidBinaryResult(payload.data)
          ? null
          : payload.data;
        for (const waiter of waiters) {
          waiter.cleanup?.();
          waiter.resolve(result);
        }
      };
      instance.onerror = (event) => {
        const message =
          (event as { message?: string } | null | undefined)?.message ??
          'Binary worker error';
        resetWorker();
        settleAllWithError(new Error(message));
      };
      worker = instance;
    }
    return worker;
  };

  const request = <T = BinaryDataItem | BinaryDataItem[]>(
    req: BinaryWorkerRequestOptions,
  ): Promise<T | null> => {
    if (disposed) {
      return Promise.reject(new Error('BinaryWorkerClient has been disposed'));
    }
    if (req.signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    const useGpu = req.useGpu ?? options.defaultUseGpu ?? false;
    const split = req.split ?? options.defaultSplit ?? true;
    const token = req.token ?? options.getToken?.();
    const headers = req.headers ?? options.getHeaders?.();
    const key = `${req.url}\0${useGpu ? 1 : 0}\0${split ? 1 : 0}\0${token ?? ''}`;

    const activeWorker = ensureWorker();

    return new Promise<T | null>((resolve, reject) => {
      let entry = pendingByKey.get(key);
      const isNew = !entry;
      if (!entry) {
        entry = {
          id: `bw_${++seq}`,
          key,
          waiters: new Set(),
        };
        pendingByKey.set(key, entry);
        pendingById.set(entry.id, entry);
      }

      const waiter: PendingWaiter<T> = { resolve, reject };
      if (req.signal) {
        const signal = req.signal;
        const onAbort = () => {
          if (!entry!.waiters.delete(waiter as PendingWaiter)) return;
          waiter.cleanup?.();
          reject(createAbortError());
          // 仅当同一请求的所有等待者都取消时，才通知 Worker 中止底层 fetch。
          if (entry!.waiters.size === 0) {
            pendingById.delete(entry!.id);
            if (pendingByKey.get(entry!.key) === entry) {
              pendingByKey.delete(entry!.key);
            }
            worker?.postMessage({ type: 'cancel', id: entry!.id });
          }
        };
        signal.addEventListener('abort', onAbort, { once: true });
        waiter.cleanup = () => signal.removeEventListener('abort', onAbort);
      }

      entry.waiters.add(waiter as PendingWaiter);

      if (isNew) {
        activeWorker.postMessage({
          type: 'fetch',
          id: entry.id,
          url: req.url,
          useGpu,
          split,
          token,
          headers,
        });
      }
    });
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    resetWorker();
    settleAllWithError(createAbortError('BinaryWorkerClient disposed'));
  };

  return { request, dispose };
}

export interface BinaryWorkerApiOptions<T> {
  split?: boolean;
  /** 可选后处理，由宿主将原始二进制块转换为渲染层所需结构。 */
  transform?: (raw: BinaryDataItem | BinaryDataItem[]) => T;
}

/** 将 BinaryWorkerClient 适配为 createLoader 可直接消费的 StaticDataSourceApi。 */
export function createBinaryWorkerApi<T = BinaryDataItem | BinaryDataItem[]>(
  client: BinaryWorkerClient,
  options: BinaryWorkerApiOptions<T> = {},
): StaticDataSourceApi<T | null> {
  return async ({ url, controller, useGpu }) => {
    const raw = await client.request<BinaryDataItem | BinaryDataItem[]>({
      url,
      useGpu,
      split: options.split,
      signal: controller?.signal,
    });
    if (!raw) return null;
    return options.transform ? options.transform(raw) : (raw as unknown as T);
  };
}
