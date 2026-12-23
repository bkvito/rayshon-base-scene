# @rayshon/base-hook

内部测试版 0.1.0-alpha.4。尚未发布到任何 registry。暂按 UNLICENSED 保留所有权，不授予开源许可。

## 构建和本地安装

在本目录运行 `npm install`、`npm run build`、`npm test`、`npm pack`。
其他项目通过 `npm install /绝对路径/rayshon-base-hook-0.1.0-alpha.4.tgz` 安装。
本仓库亦可使用根目录已有依赖构建，不修改应用的锁文件。

## 入口与依赖

- 从 `@rayshon/base-hook` 导入基础 Hook（含 `useViewportScope`）和产品数据 Hook，仅需 Vue。
- `/loader`：时间匹配、路径加载器及 Base64/zlib 二维切片解码（`decodeBase64TypedArray` / `parseTwoDimSliceResponse`），仅依赖 dayjs（同时重导出 `/worker` 二进制解析与客户端工具）。
- `/worker`：通用 Web Worker 二进制拉取/解码/3D 超限分块及主线程去重调度客户端，零外部运行时依赖（解码器与业务格式转换均由宿主注入）。
- `/rayshon-api`：图标、标注、栅格、风场、单雷达原语。需要宿主安装 Cesium 1.140.0、rayshon-cesium-expander 1.22.5，配置 Cesium 静态资源，并应用对应的 Cesium 1.140 补丁（`patches/@cesium__engine@24.0.0.patch` 与 `patches/cesium@1.140.0.patch`，pnpm 通过 `patchedDependencies` 自动生效）。
- 从 `/platform` 导入色斑、风场、图标和单雷达的高层图层 Hook，渲染依赖与 `/rayshon-api` 相同。
- Vue peer 范围为 3.5.x 至 4 之前；当前验证 Vue 3.5.26。Cesium 渲染仅支持浏览器，未承诺 SSR 可加载渲染入口。
- 仅提供原生 ESM，不支持 require；所有依赖保持外置，不打包 Vue/Cesium 副本。

## 基础示例

```ts
import { ref } from 'vue';
import { useAsyncData } from '@rayshon/base-hook';
const selected = ref('');
const { data, loading, error } = useAsyncData([selected], async signal => {
  const response = await fetch(`/api/items/${encodeURIComponent(selected.value)}`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<{ name: string }>;
}, () => !!selected.value);
```

## 生命周期与响应式约定

所有 Hook 在组件 setup 或有效 effectScope 中调用；作用域结束自动清理。Cesium 实例采用 shallowRef，禁止深层代理。仅约定替换 Ref.value 触发数据/配置更新，不深度监听大栅格或风场数组。

- useAsyncData：监听 sources 变化，初次不请求；enabled 只在 sources 变化时求值，若启用状态需独立触发，把它也加入 sources。提供 data/error/loading；请求失效或卸载后旧结果不会写回。
- useTimeline：立即订阅，销毁作用域时取消订阅。
- useHeightAxis：监听选择、配置 getter 和启用 getter，初次不更新。
- useLayerPrimitive：初次立即创建，兼容单块或多分块 `GridData | GridData[]`（同块数就地 `update`，块数变化自动重建）；`layer` 为稳定数组，不是响应式 UI 状态。支持可选的细粒度响应式外观/滤波/过渡参数（`opacity`、`dataSmoothness`、`dataSmoothnessStrength`、`spatialFilterRadius`、`colorSmoothness`、`colorTransitionWidth`、`gaussian`、`gaussianNumber`、`filter`、`twinkle`、`dataTransition`、`dataTransitionDuration`、`zIndex`、`renderScope`），变更时优先走轻量 uniform 更新不重建原语；返回 `{ layer, transitioning, prepareNext }`，并内置兼容 Cesium `requestRenderMode: true` 的就绪帧驱动。关闭/无数据时清空，销毁时清理。
- useViewportScope：监听 Cesium 相机视口变化（支持传入 `Viewer` 或 `Ref<Viewer | undefined>`），按节流时间与 `rectangleOffset` 外扩比例产出响应式的 `{ range, lodLayer, cameraHeight }`，供视口动态切片模式并入 `query`；`enabled` 为 `false` 或作用域销毁时自动解绑 `camera.changed`。
- useWindApi：初次立即创建，data 变化更新数据；heightIndex/elevation 单独变化也生效；config 替换会销毁并重建，以覆盖上游没有 setter 的参数。关闭时销毁。返回 layer 浅引用及 dispose。
- useMark：初次立即处理 model；model 或 dataList Ref 替换时销毁旧标注后创建新标注。返回 markLayer 浅引用及 dispose。
- useIconApi：立即创建；data Ref 替换更新图标，flash Ref 变化即时更新闪烁。其余选项为初始化选项。返回 iconLayer 浅引用及 dispose。宿主负责将 iconLayer.value 加入 viewer.scene.primitives，销毁时自动移除。riskLevels 需自行提供图标地址。
- dispose 只清除当前渲染实例，不停止监听；若后续输入变化，实例可重新创建。彻底停用请停止所属 effectScope。
- popupRender 返回 HTML，调用者负责确保自定义 HTML 可信；默认弹窗将业务文本转义。

## 数据契约

GridData.positions 为 `[west, south, east, north]` 四元组，data 为数值数组或 TypedArray；scale/offset/invalid 由业务格式转换层提供。风场输入使用导出的 WindData；不要传入项目原始 META_DATA 对象。
createLoader 使用泛型 API 返回值；getActiveTimes 返回 Date 或 ISO 字符串列表；matcher 总是返回 Date 或 undefined。请求无法匹配时返回 null，API 异常向调用方传播。同一个 controllerMap key 的请求互相取消，独立实例使用独立 Map 或不同 key。

## 验证与限制

`npm test` 覆盖请求乱序、错误、卸载、取消归属、时间轴释放、高度同步，以及原语替身下的图层创建/销毁、标注切换、风场参数更新。
真实 WebGL 地图、所有 Cesium 静态资源和其他渲染库版本仍需接入项目验收。此版本适合内部集成测试，不应直接当作生产稳定版发布。

## 高层图层组合（/platform）

```ts
import { computed, ref } from 'vue';
import { useColorMapLayer } from '@rayshon/base-hook/platform';

// 把产品、时间、高度组合成查询对象；任一值变化都会取消旧请求并加载新数据。
const query = computed(() => ({ product: selected.value, time: currentTime.value, height: currentHeight.value }));
const result = useColorMapLayer({
  viewer,
  query,
  enabled: computed(() => !!selected.value),
  colorConfig,
  load: async (query, signal) => {
    const response = await fetch(buildProductUrl(query), { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return decodeGrid(await response.arrayBuffer());
  },
});
```

其中 viewer、selected、currentTime、currentHeight、colorConfig、buildProductUrl 和 decodeGrid 由宿主提供；decodeGrid 返回 GridData。高层不读取项目 Store，也不规定后端协议。

三个高层函数都支持互斥的数据源模式：

- `data: Ref<T | null | undefined>`：接入已有数据，不发请求；loading 为 false。
- `query: Ref<Q>` + `load(query, signal)`：初次立即加载；query 替换或 enabled 变化触发加载。返回 data/loading/error，旧请求结果不会覆盖新值。

`enabled` 默认 true。关闭时取消请求并清空显示，重新开启按最新 query 加载。作用域停止后释放请求和原语。

- useColorMapLayer：另外传 `viewer`、`colorConfig` 及可选的响应式渲染参数（同 `useLayerPrimitive`）；兼容单块或多分块 `GridData | GridData[]`，返回 `{ data, loading, error, layer, transitioning, prepareNext }`。

### 回波双模式接入（全量静态二进制 vs 视口动态切片）

同一套 `useColorMapLayer` 可同时兼容两类回波数据调度方式，无需使用 `LayerPrimitive` 内置命令式 `viewChangeSetting` 回调：

1. **全量静态二进制模式（Worker 解码，拖动/缩放地图不重拉）**：
   使用 `@rayshon/base-hook/worker` 的 `attachBinaryWorker` + `createBinaryWorkerClient` 拉取 `.dat` 文件，返回单块或多分块 `GridData[]` 给 `useColorMapLayer`。
2. **视口动态切片模式（相机视口 + LOD 动态重拉）**：
   使用 `@rayshon/base-hook` 的 `useViewportScope` 产出响应式 `{ range, lodLayer, cameraHeight }` 并入 `query`，再由 `@rayshon/base-hook/loader` 的 `parseTwoDimSliceResponse`（同时兼容 `camelCase` 与后端原生 `snake_case`，默认使用原生 `DecompressionStream('deflate')` 零外部依赖，也支持传入 `pako.inflate`）解码为标准 `GridData`。

```ts
import { computed, ref } from 'vue';
import { useViewportScope } from '@rayshon/base-hook';
import { parseTwoDimSliceResponse } from '@rayshon/base-hook/loader';
import { useColorMapLayer } from '@rayshon/base-hook/platform';

const enabled = ref(true);
const opacity = ref(0.85);
const dataSmoothness = ref(true);
const spatialFilterRadius = ref(0);
const { scope } = useViewportScope({ viewer: viewerRef, enabled, throttleMs: 120, rectangleOffset: 0.2 });

const query = computed(() => ({ curTime: currentTime.value, viewport: scope.value }));
const echo = useColorMapLayer({
  viewer,
  enabled,
  colorConfig,
  opacity,
  dataSmoothness,
  spatialFilterRadius,
  query,
  load: async (q, signal) => {
    if (!q.viewport || !q.curTime) return null;
    const [w, s, e, n] = q.viewport.range;
    const res = await fetch(
      `/api/v1/radar_products/two_dim_data?range=${w},${e},${s},${n}&cur_time=${q.curTime}&stype=cr&band=X&layer=${q.viewport.lodLayer}&hgt=`,
      { signal },
    );
    const json = await res.json();
    return parseTwoDimSliceResponse(json?.data);
  },
});
// 播放态背压可直接接入 BaseMap 的 canAdvance: () => !echo.loading.value && !echo.transitioning.value
```
- useWindLayer：另外传 config（内含 viewer）、heightIndex、elevation；返回 layer 浅引用、heightData 和底层 dispose。
- useIconLayer：另外传 viewer、riskLevels 等图标选项；高层自动加入 scene.primitives，无需手动 add。返回 layer 浅引用；关闭时清空图标，空原语保留直到作用域停止。
- useSingleRadarLayer：另外传 config（内含 viewer）、colorConfig 以及可选的 viewType/elevation/azimuth/ppiOpacity/rhiOpacity/showCenter/showScope/terrain/onAzimuthChange；数据变更走 switchRadar，纯视觉参数就地更新不重建原语。

只需使用已有数据时可以直接 `useColorMapLayer({ viewer, data, colorConfig })`。产品列表、互斥、时间轴 UI、色标面板和 Store 的绑定依然属于宿主项目。

原项目的色斑、风场适配入口已经改用高层的数据模式。旧图标入口保留手动注册语义，防止已有 useAlarmIconLayer 重复加入场景；新项目使用 /platform 的 useIconLayer 自动注册即可。

原 platform 下的点、线、面、PNG 原本只是占位，不属于本包已实现功能。

## 产品数据更新 useUpdateData

`useUpdateData` 从包根入口导入，用于根据时间和高度更新实况或预报数据，无需绑定时间轴 Store。

```ts
import { computed, ref } from 'vue';
import { useUpdateData, type UpdateDataLoader } from '@rayshon/base-hook';

const currentTime = ref(new Date());
const currentHeight = ref(100);
const forecastTime = ref<string | number>('0');
const loader = ref<UpdateDataLoader<{ value: number }> | undefined>(async (request, signal) => {
  const query = new URLSearchParams({
    time: request.currentTime.toISOString(),
    height: String(request.matches.height ?? ''),
    forecast: String(request.matches.time ?? ''),
  });
  const response = await fetch(`/api/product?${query}`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
});
const { data, loading, error } = useUpdateData({ loader, currentTime, currentHeight, forecastTime, immediate: true });
```

- 默认监听所有已提供的 loader、currentTime、currentHeight、forecastTime；enabled 始终监听。
- `watchFields: ['currentHeight']` 只让高度触发请求；其他参数在请求时读取最新值。被排除字段的变化不会单独触发请求或取消旧请求，宿主如需要该行为，应把对应字段加入 watchFields。
- 默认 immediate 为 false；需要初始加载时显式设置 true。
- currentTime 必须是有效 Date 才会加载；空 loader、无效时间或 enabled=false 时，在监听触发后清空 data。
- currentTime 是最终查询日期；forecastTime 仅映射到 matches.time，不自动加到日期上，避免预报时间被重复偏移。
- currentHeight 映射到 matches.height；返回 data、loading、error，错误不直接抛出到组件。
- loader 第二个参数是 AbortSignal。必须将其传给 fetch/请求客户端才能实际中止网络；即使 loader 忽略 signal，过期结果也不会覆盖新结果。
- `/loader` 的 createLoader 返回函数可直接作为 loader；它有自己的 controllerMap 取消机制，当前不会消费 useUpdateData 传入的第二个 signal，因此停止 Hook 不保证中断该函数的网络请求，但会拒绝其过期写回。

原项目 `common/useUpdateData` 现在仅负责读取预报 Store 和转换旧 bindProperties 监听配置，实际更新交给独立包。

## 产品编排接口（alpha.3）

从包根入口 `@rayshon/base-hook` 可以导入以下六个产品编排接口。

| 接口 | 输入依赖 | 返回/行为 |
| --- | --- | --- |
| useBindLoader | model、products Ref、getId、createLoader 工厂 | computed loader；选择或目录更新时重建，未匹配则 undefined |
| useBindProductGroup | products Ref、groupName、createLoader；可选 model/defaultValue/activeGroup/exclusive | model、productsGroup Ref、loader；异步目录到达后自动匹配 |
| useBindSelect | model、selected Ref、update 回调 | 双向同步，值相等不重复写入 |
| useBindColorBatch | model、key、notify 回调 | 通知 `{ key, value, showGradient }` |
| useRealtimeProduct | group 配置或已有 binding，加时间/高度、选择/色标选项 | 产品状态及 data/loading/error |
| useForecastProduct | 同上，以 baseTime 和 forecastTime 替代 currentTime | 在起报时间上加分钟时效，返回计算后的 currentTime |

```ts
import { ref } from 'vue';
import { useRealtimeProduct } from '@rayshon/base-hook';
import { useColorMapLayer } from '@rayshon/base-hook/platform';

const products = ref([{ identify: 'echo', menuGroup: 'radar', name: '回波' }]);
const currentTime = ref(new Date());
const currentHeight = ref(100);
const product = useRealtimeProduct({
  group: {
    products,
    groupName: 'radar',
    defaultValue: 'echo',
    createLoader: item => async (request, signal) => {
      const response = await fetch(buildUrl(item, request), { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return decodeGrid(await response.arrayBuffer());
    },
  },
  currentTime,
  currentHeight,
  immediate: true,
});
const { layer } = useColorMapLayer({ viewer, data: product.data, colorConfig });
```

viewer、colorConfig、buildUrl、decodeGrid 由宿主实现。这样产品选择与图层渲染都无需复制原项目 Store。风场同样把 useForecastProduct/useRealtimeProduct 的 data 传给 useWindLayer。

- 产品最小字段为 identify、menuGroup，可带 name 和宿主自定义字段；工厂参数保留泛型元数据。
- group 与 binding 二选一。binding 用于复用已经创建的 model/productsGroup/loader，避免重复 watcher。
- productsGroup 在包内为响应式 Ref；旧项目适配层保留原数组返回习惯。
- activeGroup 由宿主管理：当值变为其他非空组且 exclusive 不为 false 时清空当前选择；本包不主动修改外部 activeGroup。
- 默认产品立即写入内部 model；传入自有 model 时以它为准。旧项目适配层保留 onMounted 设置默认值的行为。
- useBindSelect/useBindColorBatch 默认不立即通知，可设置 immediate；useBindSelect 的 immediate 初始化以 model 为准。
- 目录未就绪或选中标识失效时 loader 为空，不因异步目录为空而抛错；保留 model 以便后续目录恢复匹配。
- 实况/预报默认不立即请求，设置 immediate:true 开启首屏加载。取消产品或 enabled=false 时使请求失效并清空数据。
- 预报日期计算为 baseTime + Number(forecastTime) × 60000 毫秒，时效单位固定为分钟；不要把已经偏移过的日期作为 baseTime。无效日期/时效停止加载。
- 高层包只接收时间/高度 Ref；时间轴订阅、页面显示和产品组之间的联动由宿主使用 useTimeline、useHeightAxis 或现有 UI 完成。

原项目六个对应入口均已接入包实现。预报页面的事件回调只更新响应式起报时间和时效，事件加载与高度加载统一由包内请求链处理；旧请求不再拥有另一条独立写入通道。

### 原 hooks 覆盖清单

已覆盖：产品组、loader 绑定、实况、预报、选择同步、色标通知、时间轴（useTimeline）、高度轴（useHeightAxis）、useUpdateData、任务管道、色斑/风场/图标高层与底层、标注。
未实现：useBindApiHooks、点/线/面/PNG，原项目中这些仍为占位。没有把空接口作为完成能力发布。
