import type { ApiPackageDoc } from './types'

export const baseHookDoc: ApiPackageDoc = {
  id: 'base-hook',
  name: '@rayshon/base-hook',
  version: '0.1.0-alpha.4',
  deps: 'peer: vue >=3.5, cesium (可选), rayshon-cesium-expander (可选)',
  summary:
    '基础响应式 Hook、产品编排、观测时次匹配与路径加载器、Web Worker 二进制处理及 Cesium 图层原语。',
  exportsList: [
    { subpath: '.', desc: '基础 Hook、数据更新与产品编排（仅需 Vue）' },
    { subpath: './loader', desc: '时间匹配与路径加载器（仅需 dayjs，重导出 /worker）' },
    { subpath: './worker', desc: 'Web Worker 二进制拉取/解码与 3D 纹理分块（零外部依赖）' },
    { subpath: './platform', desc: '高层图层组合 Hook（需 Cesium + rayshon-cesium-expander）' },
    { subpath: './rayshon-api', desc: '底层渲染原语 Hook 与 IconPrimitive 类' },
  ],
  items: [
    {
      id: 'useAsyncData',
      name: 'useAsyncData',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '监听响应式 sources 自动发起异步请求，内置 AbortController 取消过期请求并防止乱序写回。',
      signature: `function useAsyncData<T>(
  sources: WatchSource[],
  fetcher: (signal: AbortSignal) => Promise<T>,
  enabled?: () => boolean,
  options?: { immediate?: boolean }
): { data: ShallowRef<T | undefined>; loading: Ref<boolean>; error: ShallowRef<unknown> }`,
      params: [
        { name: 'sources', type: 'WatchSource[]', required: true, desc: '触发请求的响应式依赖数组，任意一项变化均会中止旧请求' },
        { name: 'fetcher', type: '(signal: AbortSignal) => Promise<T>', required: true, desc: '异步加载函数，建议将 signal 透传给 fetch' },
        { name: 'enabled', type: '() => boolean', required: false, defaultValue: '() => true', desc: '启用判断 getter，仅在 sources 变化时求值' },
        { name: 'options.immediate', type: 'boolean', required: false, defaultValue: 'false', desc: '是否在初始化时立即执行一次请求' },
      ],
      returns: [
        { name: 'data', type: 'ShallowRef<T | undefined>', desc: '最新一次有效请求返回的数据；enabled 为 false 时清空' },
        { name: 'loading', type: 'Ref<boolean>', desc: '当前最新请求的加载状态' },
        { name: 'error', type: 'ShallowRef<unknown>', desc: '最近一次请求的异常对象（被中止请求不写入 error）' },
      ],
      notes: [
        '所有 Hook 须在组件 setup 或有效 effectScope 中调用，作用域结束自动取消在途请求。',
        '即使 fetcher 忽略了 signal，内部也会通过请求序号丢弃过期结果，不会覆盖新值。',
      ],
      demo: 'async',
      code: `import { ref } from 'vue'
import { useAsyncData } from '@rayshon/base-hook'

const stationId = ref('Z9010')
const { data, loading, error } = useAsyncData(
  [stationId],
  async (signal) => {
    const res = await fetch(\`/api/radar/\${stationId.value}\`, { signal })
    if (!res.ok) throw new Error(\`HTTP \${res.status}\`)
    return res.json()
  },
  () => Boolean(stationId.value),
  { immediate: true },
)`,
    },
    {
      id: 'useTaskQueue',
      name: 'useTaskQueue',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '基于 useAsyncData 的串行异步管道，按顺序执行多个变换任务并在模型变化时中止旧流水线。',
      signature: `function useTaskQueue<T>(
  model: Ref<T>,
  tasks: Array<(value: T) => T | Promise<T>>
): { data: ShallowRef<T | undefined>; loading: Ref<boolean>; error: ShallowRef<unknown> }`,
      params: [
        { name: 'model', type: 'Ref<T>', required: true, desc: '流水线初始输入模型（truthy 时执行）' },
        { name: 'tasks', type: 'Array<(value: T) => T | Promise<T>>', required: true, desc: '按顺序执行的同步或异步变换阶段' },
      ],
      returns: [
        { name: 'data', type: 'ShallowRef<T | undefined>', desc: '全部阶段执行完成后的最终结果' },
        { name: 'loading', type: 'Ref<boolean>', desc: '任务管道运行状态' },
        { name: 'error', type: 'ShallowRef<unknown>', desc: '任意阶段抛出的异常' },
      ],
      notes: ['每个阶段执行前都会检查 signal.aborted；model 变更立即放弃旧任务链。'],
      demo: 'task-queue',
      code: `import { ref } from 'vue'
import { useTaskQueue } from '@rayshon/base-hook'

const raw = ref('  radar_cref  ')
const { data, loading } = useTaskQueue(raw, [
  (s) => s.trim(),
  async (s) => s.toUpperCase(),
  (s) => \`PRODUCT::\${s}\`,
])`,
    },
    {
      id: 'useTimeline',
      name: 'useTimeline',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '立即订阅外部时间轴事件源，并在当前 Vue effectScope 销毁时自动取消订阅。',
      signature: `function useTimeline<T>(
  subscribe: (listener: (value: T) => void) => (() => void) | void,
  listener: (value: T) => void
): void`,
      params: [
        { name: 'subscribe', type: '(listener: (v: T) => void) => (() => void) | void', required: true, desc: '订阅函数，可返回取消订阅回调' },
        { name: 'listener', type: '(value: T) => void', required: true, desc: '时间轴变更监听回调' },
      ],
      returns: [{ name: 'void', type: 'void', desc: '作用域停止时自动执行清理回调' }],
      notes: ['用于将时间轴 UI 事件与业务数据更新解耦，避免手动管理卸载取消逻辑。'],
      demo: 'none',
      code: `import { useTimeline } from '@rayshon/base-hook'

useTimeline(timelineBus.onChange, (time) => {
  currentTime.value = time
})`,
    },
    {
      id: 'useHeightAxis',
      name: 'useHeightAxis',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '监听当前选中产品与高度配置表，在启用状态变更时同步更新宿主高度轴选项。',
      signature: `function useHeightAxis<T>(
  model: Ref<string>,
  config: () => Record<string, T>,
  update: (value?: T) => void,
  enabled: () => boolean
): void`,
      params: [
        { name: 'model', type: 'Ref<string>', required: true, desc: '当前选中的产品标识' },
        { name: 'config', type: '() => Record<string, T>', required: true, desc: '各产品对应的高度配置映射 getter' },
        { name: 'update', type: '(value?: T) => void', required: true, desc: '同步到高度轴 UI 的回调' },
        { name: 'enabled', type: '() => boolean', required: true, desc: '是否启用高度轴同步' },
      ],
      returns: [{ name: 'void', type: 'void', desc: '初次不更新；enabled 为 false 时传入 undefined' }],
      notes: ['高度列表的数据结构由宿主自定义，此 Hook 仅负责产品选择与配置同步。'],
      demo: 'none',
      code: `import { useHeightAxis } from '@rayshon/base-hook'

useHeightAxis(
  selectedProduct,
  () => ({ echo: [500, 1000, 3000], wind: [100, 500] }),
  (levels) => heightAxisStore.setLevels(levels),
  () => isPanelActive.value,
)`,
    },
    {
      id: 'useUpdateData',
      name: 'useUpdateData',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '根据时间、高度、预报时效驱动 loader 拉取产品数据，支持 watchFields 精准控制触发字段。',
      signature: `function useUpdateData<T>(options: UpdateDataProps<T>): {
  data: ShallowRef<T | undefined>
  loading: Ref<boolean>
  error: ShallowRef<unknown>
}`,
      params: [
        { name: 'options.loader', type: 'Ref<UpdateDataLoader<T> | undefined>', required: true, desc: '数据加载函数 Ref' },
        { name: 'options.currentTime', type: 'Ref<Date | undefined>', required: true, desc: '最终查询日期（有效 Date 才会加载）' },
        { name: 'options.currentHeight', type: 'Ref<number | string>', required: false, desc: '高度层，映射到 request.matches.height' },
        { name: 'options.forecastTime', type: 'Ref<number | string>', required: false, desc: '预报时效，映射到 request.matches.time（不自动偏移日期）' },
        { name: 'options.enabled', type: 'Ref<boolean>', required: false, defaultValue: 'ref(true)', desc: '始终监听；false 时清空 data' },
        { name: 'options.watchFields', type: 'UpdateDataField[]', required: false, desc: '仅监听指定字段变化；未列入字段仅在请求时读取最新值' },
        { name: 'options.immediate', type: 'boolean', required: false, defaultValue: 'false', desc: '是否开启初始加载' },
      ],
      returns: [
        { name: 'data', type: 'ShallowRef<T | undefined>', desc: '加载结果；空 loader / 无效 Date / disabled 时清空' },
        { name: 'loading', type: 'Ref<boolean>', desc: '请求加载状态' },
        { name: 'error', type: 'ShallowRef<unknown>', desc: '异常对象（不直接抛出到组件）' },
      ],
      notes: ['loader 第二个参数为 AbortSignal，建议透传给 fetch/请求客户端。'],
      demo: 'update-data',
      code: `import { ref } from 'vue'
import { useUpdateData, type UpdateDataLoader } from '@rayshon/base-hook'

const currentTime = ref(new Date())
const currentHeight = ref(1000)
const loader = ref<UpdateDataLoader<unknown>>(async (req, signal) => {
  const res = await fetch(\`/api/product?h=\${req.matches.height}\`, { signal })
  return res.json()
})
const { data, loading, error } = useUpdateData({ loader, currentTime, currentHeight, immediate: true })`,
    },
    {
      id: 'useBindLoader',
      name: 'useBindLoader',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '根据当前选中标识 model 与产品目录计算对应的 computed loader，未匹配时返回 undefined。',
      signature: `function useBindLoader<P, T>(
  options: BindLoaderProps<P, T>
): ComputedRef<UpdateDataLoader<T> | undefined>`,
      params: [
        { name: 'options.model', type: 'Ref<string>', required: true, desc: '当前选中的产品标识' },
        { name: 'options.products', type: 'Ref<P[]>', required: true, desc: '产品目录列表 Ref' },
        { name: 'options.getId', type: '(item: P) => string', required: true, desc: '从产品项提取唯一标识的函数' },
        { name: 'options.createLoader', type: '(item: P) => UpdateDataLoader<T> | undefined', required: true, desc: '根据产品元数据生成 loader 的工厂' },
      ],
      returns: [{ name: 'loader', type: 'ComputedRef<UpdateDataLoader<T> | undefined>', desc: '选择或目录更新时自动重建的 loader' }],
      notes: ['目录未就绪或选中标识失效时返回 undefined，不抛错。'],
      demo: 'none',
      code: `const loader = useBindLoader({ model, products, getId: (p) => p.identify, createLoader })`,
    },
    {
      id: 'useBindProductGroup',
      name: 'useBindProductGroup',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '按 groupName 过滤产品目录、管理默认选中，并响应外部 activeGroup 实现组间互斥清空。',
      signature: `function useBindProductGroup<P extends ProductItem, T>(
  options: ProductGroupProps<P, T>
): ProductBinding<P, T>`,
      params: [
        { name: 'options.products', type: 'Ref<P[]>', required: true, desc: '全量产品目录（支持异步到达）' },
        { name: 'options.groupName', type: 'string', required: true, desc: '当前菜单分组名，匹配 item.menuGroup' },
        { name: 'options.createLoader', type: '(item: P) => UpdateDataLoader<T> | undefined', required: true, desc: '产品加载器工厂' },
        { name: 'options.model', type: 'Ref<string>', required: false, desc: '外部传入的选中模型（传入时以它为准）' },
        { name: 'options.defaultValue', type: 'string', required: false, desc: '默认选中产品 identify' },
        { name: 'options.activeGroup', type: 'Ref<string>', required: false, desc: '宿主当前激活分组，切换他组时自动清空本组选中' },
        { name: 'options.exclusive', type: 'boolean', required: false, defaultValue: 'true', desc: '是否启用组间互斥清空' },
      ],
      returns: [
        { name: 'model', type: 'Ref<string>', desc: '当前组选中的产品 identify' },
        { name: 'productsGroup', type: 'ComputedRef<P[]>', desc: '过滤后的当前组产品列表' },
        { name: 'loader', type: 'ComputedRef<UpdateDataLoader<T> | undefined>', desc: '当前选中产品对应的 loader' },
      ],
      notes: ['本包不主动修改外部 activeGroup，仅被动响应其变化。'],
      demo: 'none',
      code: `const binding = useBindProductGroup({
  products,
  groupName: 'radar',
  defaultValue: 'cref',
  activeGroup,
  createLoader,
})`,
    },
    {
      id: 'useBindSelect',
      name: 'useBindSelect',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '将本地 model 与外部已选状态双向同步，值相等时跳过写入避免循环更新。',
      signature: `function useBindSelect(model: Ref<string>, binding: SelectionBinding): void`,
      params: [
        { name: 'model', type: 'Ref<string>', required: true, desc: '本地选中模型' },
        { name: 'binding.selected', type: 'Ref<string>', required: true, desc: '外部选择源 Ref' },
        { name: 'binding.update', type: '(value: string) => void', required: true, desc: '同步写回外部状态的回调' },
        { name: 'binding.immediate', type: 'boolean', required: false, defaultValue: 'false', desc: '为 true 时立即以 model 为准初始化同步' },
      ],
      returns: [{ name: 'void', type: 'void', desc: '响应式双向同步' }],
      demo: 'none',
      code: `useBindSelect(model, { selected: storeSelected, update: setStoreSelected })`,
    },
    {
      id: 'useBindColorBatch',
      name: 'useBindColorBatch',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '监听产品标识切换，向色标面板派发 { key, value, showGradient } 通知事件。',
      signature: `function useBindColorBatch(model: Ref<string>, binding: ColorBatchBinding): void`,
      params: [
        { name: 'model', type: 'Ref<string>', required: true, desc: '当前选中产品标识' },
        { name: 'binding.key', type: 'string', required: true, desc: '色标组或面板标识' },
        { name: 'binding.notify', type: '(event: ColorBatchEvent) => void', required: true, desc: '色标变更通知回调' },
        { name: 'binding.showGradient', type: 'boolean', required: false, defaultValue: 'true', desc: '是否显示渐变色带' },
        { name: 'binding.immediate', type: 'boolean', required: false, defaultValue: 'false', desc: '是否立即触发初次通知' },
      ],
      returns: [{ name: 'void', type: 'void', desc: '监听派发通知' }],
      demo: 'none',
      code: `useBindColorBatch(model, { key: 'radar', notify: (e) => colorBatch.update(e) })`,
    },
    {
      id: 'useRealtimeProduct',
      name: 'useRealtimeProduct',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '实况产品一站式编排 Hook：串联产品组绑定、选择/色标同步与基于 currentTime/currentHeight 的数据更新。',
      signature: `function useRealtimeProduct<P extends ProductItem, T>(
  options: RealtimeProductProps<P, T>
): ProductBinding<P, T> & { data: ShallowRef<T | undefined>; loading: Ref<boolean>; error: ShallowRef<unknown> }`,
      params: [
        { name: 'options.group | binding', type: 'ProductGroupProps | ProductBinding', required: true, desc: '产品组配置或复用已有 binding（二选一）' },
        { name: 'options.currentTime', type: 'Ref<Date | undefined>', required: true, desc: '当前实况时间' },
        { name: 'options.currentHeight', type: 'Ref<number | string>', required: false, desc: '当前高度层' },
        { name: 'options.selection / colorBatch', type: 'SelectionBinding / ColorBatchBinding', required: false, desc: '可选的选择同步与色标通知配置' },
        { name: 'options.immediate', type: 'boolean', required: false, defaultValue: 'false', desc: '是否开启首屏加载' },
      ],
      returns: [
        { name: 'model / productsGroup / loader', type: 'Ref / ComputedRef', desc: '产品组状态' },
        { name: 'data / loading / error', type: 'Ref', desc: '可直接传给 useColorMapLayer / useWindLayer 的数据与状态' },
      ],
      demo: 'none',
      code: `import { useRealtimeProduct } from '@rayshon/base-hook'

const product = useRealtimeProduct({
  group: { products, groupName: 'radar', defaultValue: 'echo', createLoader },
  currentTime,
  currentHeight,
  immediate: true,
})`,
    },
    {
      id: 'useForecastProduct',
      name: 'useForecastProduct',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'pure',
      summary: '预报产品一站式编排 Hook：自动按 baseTime + forecastTime（分钟）换算目标时间并拉取数据。',
      signature: `function useForecastProduct<P extends ProductItem, T>(
  options: ForecastProductProps<P, T>
): ProductBinding<P, T> & { currentTime: ComputedRef<Date | undefined>; data: ShallowRef<T | undefined>; loading: Ref<boolean>; error: ShallowRef<unknown> }`,
      params: [
        { name: 'options.group | binding', type: 'ProductGroupProps | ProductBinding', required: true, desc: '产品组配置或复用已有 binding' },
        { name: 'options.baseTime', type: 'Ref<Date | undefined>', required: true, desc: '起报时间（切勿传入已偏移的日期）' },
        { name: 'options.forecastTime', type: 'Ref<number | string>', required: true, desc: '预报时效（单位固定为分钟，按 ×60000ms 累加）' },
        { name: 'options.currentHeight', type: 'Ref<number | string>', required: false, desc: '高度层' },
        { name: 'options.immediate', type: 'boolean', required: false, defaultValue: 'false', desc: '是否开启首屏加载' },
      ],
      returns: [
        { name: 'currentTime', type: 'ComputedRef<Date | undefined>', desc: '换算后的预报目标日期' },
        { name: 'model / productsGroup / loader', type: 'Ref / ComputedRef', desc: '产品组状态' },
        { name: 'data / loading / error', type: 'Ref', desc: '异步加载结果与状态' },
      ],
      notes: ['无效日期或无效时效会自动停止加载并清空 data。'],
      demo: 'forecast',
      code: `import { ref } from 'vue'
import { useForecastProduct } from '@rayshon/base-hook'

const baseTime = ref(new Date('2026-12-17T08:00:00+08:00'))
const forecastTime = ref(120)
const forecast = useForecastProduct({
  group: { products, groupName: 'nwp', defaultValue: 'rain', createLoader },
  baseTime,
  forecastTime,
  immediate: true,
})`,
    },

    // /loader 入口
    {
      id: 'createLoader',
      name: 'createLoader',
      kind: 'Util',
      entry: '@rayshon/base-hook/loader',
      env: 'pure',
      summary: '根据可用观测时次与模板路径生成带去重取消能力的数据加载函数，可直传给 useUpdateData。',
      signature: `function createLoader<T>(
  config: ProductConfig,
  host: { api: StaticDataSourceApi<T> },
  getActiveTimes: () => Array<Date | string>,
  allowDuplicate?: boolean
): (options: LoadOptions) => Promise<T | null>`,
      params: [
        { name: 'config.productName', type: 'string', required: true, desc: '产品名称（用于取消控制器分组 key）' },
        { name: 'config.path', type: 'string', required: true, desc: '路径模板，如 /radar/${YYYYMMDDHHmm}.bin' },
        { name: 'config.direction', type: "'floor' | 'ceil' | 'both'", required: true, desc: '时次匹配方向（向前 / 向后 / 双向最近）' },
        { name: 'config.duration', type: 'number', required: true, desc: '允许的最大时间容差（秒）' },
        { name: 'host.api', type: '({ url, signal }) => Promise<T>', required: true, desc: '宿主注入的实际请求函数' },
        { name: 'getActiveTimes', type: '() => (Date | string)[]', required: true, desc: '返回可用观测时次列表' },
        { name: 'allowDuplicate', type: 'boolean', required: false, defaultValue: 'true', desc: '是否允许同路径重复请求' },
      ],
      returns: [{ name: 'loader', type: '(options: LoadOptions) => Promise<T | null>', desc: '未匹配到时次返回 null；命中时调用 host.api' }],
      demo: 'loader',
      code: `import { createLoader } from '@rayshon/base-hook/loader'

const load = createLoader({
  productName: 'radar',
  path: '/radar/\${YYYYMMDDHHmm}.json',
  direction: 'floor',
  duration: 600,
  viewType: 'demo',
}, { api: async ({ url }) => fetch(url).then((r) => r.json()) }, () => observationTimes, false)`,
    },
    {
      id: 'matcher',
      name: 'matcher',
      kind: 'Util',
      entry: '@rayshon/base-hook/loader',
      env: 'pure',
      summary: '在给定候选时间列表中按 floor / ceil / nearest 与窗口秒数查找最匹配的 Date。',
      signature: `function matcher(
  currentTime: Date,
  activeTimes: Array<Date | string>,
  direction: 'floor' | 'ceil' | 'both',
  duration: number
): Date | undefined`,
      params: [
        { name: 'currentTime', type: 'Date', required: true, desc: '目标查询时间' },
        { name: 'activeTimes', type: 'Array<Date | string>', required: true, desc: '候选观测时次列表' },
        { name: 'direction', type: "'floor' | 'ceil' | 'both'", required: true, desc: '向前 / 向后 / 双向最近匹配策略' },
        { name: 'duration', type: 'number', required: true, desc: '最大允许时间差（秒）' },
      ],
      returns: [{ name: 'matched', type: 'Date | undefined', desc: '命中的 Date 实例，超出容差返回 undefined' }],
      demo: 'loader',
      code: `import { matcher } from '@rayshon/base-hook/loader'

const hit = matcher(new Date(), times, 'floor', 600)`,
    },
    {
      id: 'createPathParser',
      name: 'createPathParser / getProductPath / getProductTime',
      kind: 'Util',
      entry: '@rayshon/base-hook/loader',
      env: 'pure',
      summary: '解析路径模板中的 ${YYYYMMDDHHmm} 日期格式与 ${height} 等扩展变量，支持独立计算产品时间与路径。',
      signature: `function createPathParser(template: string): (time: Date, matches?: Record<string, string | number>) => string
function getProductTime(options: ProductTimeOptions): Date | undefined
function getProductPath(config: ProductConfig, options: LoadOptions): string | undefined`,
      params: [
        { name: 'template', type: 'string', required: true, desc: '含日期与参数占位符的路径模板' },
        { name: 'time', type: 'Date', required: true, desc: '目标产品时间' },
        { name: 'matches', type: 'Record<string, string | number>', required: false, desc: '高度、预报时效等变量键值' },
      ],
      returns: [{ name: 'path / Date', type: 'string | Date | undefined', desc: '解析后的最终 URL 路径或匹配时间' }],
      demo: 'none',
      code: `import { createPathParser } from '@rayshon/base-hook/loader'
const parse = createPathParser('/nwp/\${YYYYMMDD}/\${height}m.bin')
parse(new Date(), { height: 500 })`,
    },

    // /worker 入口
    {
      id: 'createBinaryWorkerClient',
      name: 'createBinaryWorkerClient / Api / Handler',
      kind: 'Util',
      entry: '@rayshon/base-hook/worker',
      env: 'pure',
      summary: 'Web Worker 二进制拉取/解码去重调度客户端，与 Worker 侧消息处理器配套使用。',
      signature: `function createBinaryWorkerClient(worker: WorkerLike, options?: BinaryWorkerClientOptions): BinaryWorkerClient
function createBinaryWorkerApi<T = BinaryDataItem | BinaryDataItem[]>(client: BinaryWorkerClient, options?: BinaryWorkerApiOptions<T>): (url: string, signal?: AbortSignal) => Promise<T>
function createBinaryWorkerHandler(options: BinaryWorkerHandlerOptions): (event: MessageEvent) => void
function attachBinaryWorker(scope: WorkerScopeLike, options: BinaryWorkerHandlerOptions): void`,
      params: [
        { name: 'worker', type: 'WorkerLike', required: true, desc: '已挂载 attachBinaryWorker 的 Web Worker 实例' },
        { name: 'options.maxTextureSize', type: 'number', required: false, desc: 'WebGL 最大纹理尺寸上限' },
      ],
      returns: [
        { name: 'request / cancel / dispose', type: 'BinaryWorkerClient', desc: '主线程去重请求与取消控制接口' },
      ],
      notes: ['零外部运行时依赖；二进制解码器与业务格式转换由宿主在 Worker 侧注入。'],
      demo: 'none',
      code: `import { createBinaryWorkerClient, createBinaryWorkerApi } from '@rayshon/base-hook/worker'

const client = createBinaryWorkerClient(new MyBinaryWorker())
const fetchBinary = createBinaryWorkerApi(client)`,
    },
    {
      id: 'splitBinaryData',
      name: 'splitBinaryData / transformBinaryData / collectTransferables',
      kind: 'Util',
      entry: '@rayshon/base-hook/worker',
      env: 'pure',
      summary: '检测 3D 栅格是否超出 WebGL maxTextureSize 并按 XY 分块，附带列优先重排与 Transferable 缓冲提取。',
      signature: `function splitBinaryData(data: BinaryDataItem, maxTextureSize?: number): BinaryDataItem | BinaryDataItem[]
function collectTransferables(data: unknown): Transferable[]`,
      params: [
        { name: 'data', type: 'BinaryDataItem', required: true, desc: '含维度 nx/ny/nz 与 TypedArray 的栅格结构' },
        { name: 'maxTextureSize', type: 'number', required: false, defaultValue: '4096', desc: 'GPU 单张纹理最大边长' },
      ],
      returns: [
        { name: 'chunks', type: 'BinaryDataItem | BinaryDataItem[]', desc: '未超限原样返回；超限按 Z 层拆分为多块' },
      ],
      notes: [
        '同模块导出全部 8 个变换工具：getPixelTypeInfo、detectMaxTextureSize、transformBinaryData、split3DByXYCount、reshapeColumnMajor、splitBinaryData、isInvalidBinaryResult、collectTransferables。',
      ],
      demo: 'worker',
      code: `import { splitBinaryData, collectTransferables } from '@rayshon/base-hook/worker'

const chunks = splitBinaryData(grid3D, 4096)
const buffers = collectTransferables(chunks)`,
    },

    // /platform 入口
    {
      id: 'useColorMapLayer',
      name: 'useColorMapLayer',
      kind: 'Hook',
      entry: '@rayshon/base-hook/platform',
      env: 'cesium',
      summary: '色斑栅格高层图层 Hook，兼容单块（视口动态切片）与多块（全量静态二进制）GridData，支持响应式渲染参数与播放态双纹理过渡。',
      signature: `function useColorMapLayer<Q = unknown>(
  options: ColorMapLayerProps<Q>
): { layer: RasterRenderer[]; data: ShallowRef<GridData | GridData[] | null | undefined>; loading: Ref<boolean>; error: ShallowRef<unknown>; transitioning: Readonly<Ref<boolean>>; prepareNext: (next: GridDataInput) => boolean }`,
      params: [
        { name: 'options.viewer', type: 'Cesium.Viewer', required: true, desc: 'Cesium Viewer 实例' },
        { name: 'options.colorConfig', type: 'Ref<ColorConfig>', required: true, desc: '色标配置（变更时优先走轻量 updateColor）' },
        { name: 'options.data', type: 'Ref<GridData | GridData[] | null | undefined>', required: false, desc: '模式 A：直接传入已有单块/多块栅格数据，不发请求' },
        { name: 'options.query + load', type: 'Ref<Q> + (q, signal) => Promise<GridData | GridData[] | null>', required: false, desc: '模式 B：query（时间/高度/视口）变化时自动拉取并支持 AbortSignal 取消' },
        { name: 'options.enabled', type: 'Ref<boolean>', required: false, defaultValue: 'ref(true)', desc: '关闭时取消请求并清空显示' },
        { name: 'options.opacity / dataSmoothness / spatialFilterRadius / colorSmoothness / colorTransitionWidth / dataSmoothnessStrength / gaussian / dataTransition / renderScope', type: 'Ref', required: false, desc: '可选响应式渲染参数，变更时走细粒度 uniform 更新，不重建图层' },
      ],
      returns: [
        { name: 'layer', type: 'RasterRenderer[]', desc: '稳定原语数组引用（按块数自动复用或重建）' },
        { name: 'data / loading / error', type: 'Ref', desc: '图层数据与加载状态' },
        { name: 'transitioning', type: 'Readonly<Ref<boolean>>', desc: '双纹理过渡状态，可接入 BaseMap canAdvance 播放背压' },
        { name: 'prepareNext', type: '(next: GridDataInput) => boolean', desc: '将下一时次格点预上传至 GPU 预备纹理槽位' },
      ],
      types: `interface GridData {
  positions: [west: number, south: number, east: number, north: number]
  width: number
  height: number
  data: ArrayLike<number>
  scale: number
  offset: number
  invalid: number
}`,
      demo: 'cesium',
      code: `import { useViewportScope } from '@rayshon/base-hook'
import { parseTwoDimSliceResponse } from '@rayshon/base-hook/loader'
import { useColorMapLayer } from '@rayshon/base-hook/platform'

const { scope } = useViewportScope({ viewer: viewerRef, enabled, throttleMs: 100 })
const query = computed(() => ({ time: currentTime.value, scope: scope.value }))
const { layer, loading, transitioning } = useColorMapLayer({
  viewer,
  enabled,
  colorConfig,
  opacity,
  dataSmoothness: bilinear,
  spatialFilterRadius,
  query,
  load: async (q, signal) => {
    if (!q.scope || !q.time) return null
    const res = await fetchTwoDimSlice(q, { signal })
    return parseTwoDimSliceResponse(res?.data)
  },
})`,
    },
    {
      id: 'useViewportScope',
      name: 'useViewportScope / computeViewRange / computeLodLayer',
      kind: 'Hook',
      entry: '@rayshon/base-hook',
      env: 'cesium',
      summary: '响应式相机视口与 LOD 层级 Hook，用于替代 LayerPrimitive 内置命令式 viewChangeSetting，使视口动态切片与时间轴共享同一套 useAsyncData 取消管道。',
      signature: `function useViewportScope(options: UseViewportScopeOptions): {
  scope: Readonly<Ref<ViewportScope | null>>
  refresh: () => void
}`,
      params: [
        { name: 'options.viewer', type: 'Viewer | Readonly<Ref<Viewer | undefined>>', required: true, desc: 'Cesium Viewer 实例或 BaseMap context.viewerRef' },
        { name: 'options.enabled', type: 'Ref<boolean>', required: false, defaultValue: 'ref(true)', desc: 'false 时挂起 camera.changed 监听' },
        { name: 'options.throttleMs', type: 'number', required: false, defaultValue: '100', desc: '相机变化节流毫秒数' },
        { name: 'options.rectangleOffset', type: 'number', required: false, defaultValue: '0.2', desc: '视口四周外扩比例' },
        { name: 'options.heightThresholds', type: 'readonly number[]', required: false, desc: 'LOD 视距阈值表（降序，单位米）' },
      ],
      returns: [
        { name: 'scope', type: 'Readonly<Ref<ViewportScope | null>>', desc: '包含外扩经纬度 range、lodLayer 与 cameraHeight 的响应式对象' },
        { name: 'refresh', type: '() => void', desc: '主动重新采样一次当前视口' },
      ],
      demo: 'cesium',
      code: `import { useViewportScope } from '@rayshon/base-hook'

const { scope } = useViewportScope({
  viewer: context.viewerRef,
  enabled,
  throttleMs: 100,
  rectangleOffset: 0.2,
})`,
    },
    {
      id: 'decodeBase64Grid',
      name: 'decodeBase64TypedArray / parseTwoDimSliceResponse',
      kind: 'Util',
      entry: '@rayshon/base-hook/loader',
      env: 'pure',
      summary: '将 /radar_products/two_dim_data 返回的 Base64 + zlib/deflate 压缩数据解码为标准 GridData，默认零外部依赖（支持原生 DecompressionStream 或注入 pako.inflate）。',
      signature: `function decodeBase64TypedArray(
  data: string | string[],
  valueType: BinaryValueType,
  options?: DecodeBase64Options
): Promise<DecodedBase64Grid>
function parseTwoDimSliceResponse(
  payload: TwoDimSlicePayload | null | undefined,
  options?: DecodeBase64Options
): Promise<GridData | null>`,
      params: [
        { name: 'payload', type: 'TwoDimSlicePayload | null | undefined', required: true, desc: '后端二维切片响应数据体' },
        { name: 'options.inflate', type: '(bytes: Uint8Array) => Uint8Array | Promise<Uint8Array>', required: false, desc: '自定义解压函数（如 pako.inflate）；省略时使用原生 DecompressionStream' },
        { name: 'options.toFloat32', type: 'boolean', required: false, defaultValue: 'true', desc: '是否统一转换为 Float32Array 供 LayerPrimitive 上传' },
      ],
      returns: [
        { name: 'gridData', type: 'Promise<GridData | null>', desc: '含边界步进补偿的标准 GridData；dataShape <= 1 时返回 null' },
      ],
      demo: 'loader',
      code: `import { parseTwoDimSliceResponse } from '@rayshon/base-hook/loader'

const grid = await parseTwoDimSliceResponse(res.data, { inflate: pako.inflate })`,
    },
    {
      id: 'useWindLayer',
      name: 'useWindLayer',
      kind: 'Hook',
      entry: '@rayshon/base-hook/platform',
      env: 'cesium',
      summary: '风场高层图层 Hook，支持 heightIndex / elevation 就地更新，仅在 config 替换时重建原语。',
      signature: `function useWindLayer<Q = unknown>(options: WindLayerProps<Q>)`,
      params: [
        { name: 'options.config', type: 'Ref<WindOptions>', required: true, desc: '风场配置（内部需含 viewer）' },
        { name: 'options.data | (query + load)', type: 'Ref<WindData> | QueryLoader', required: true, desc: '互斥数据源模式' },
        { name: 'options.heightIndex / elevation', type: 'Ref<number>', required: false, desc: '高度索引与仰角，单独变化即时生效' },
      ],
      returns: [
        { name: 'layer', type: 'ShallowRef<WindRenderer | undefined>', desc: '风场原语浅引用' },
        { name: 'heightData', type: 'Ref<unknown>', desc: '当前高度层风场切片数据' },
        { name: 'dispose', type: '() => void', desc: '释放原语实例' },
      ],
      demo: 'cesium',
      code: `import { useWindLayer } from '@rayshon/base-hook/platform'

const { layer, heightData } = useWindLayer({ config, data: product.data, heightIndex, elevation })`,
    },
    {
      id: 'useIconLayer',
      name: 'useIconLayer',
      kind: 'Hook',
      entry: '@rayshon/base-hook/platform',
      env: 'cesium',
      summary: '图标图层高层 Hook，自动将原语加入 viewer.scene.primitives，关闭时清空图标，卸载时移除原语。',
      signature: `function useIconLayer<Q = unknown>(options: IconLayerProps<Q>)`,
      params: [
        { name: 'options.viewer', type: 'ShallowRef<Cesium.Viewer | undefined>', required: true, desc: 'Cesium Viewer 实例' },
        { name: 'options.data | (query + load)', type: 'Ref<IconItem[]> | QueryLoader', required: true, desc: '图标点位数据源' },
        { name: 'options.riskLevels', type: 'Record<string, RiskLevelIcon>', required: true, desc: '各风险等级对应的图标 URL 配置' },
        { name: 'options.flash', type: 'Ref<boolean>', required: false, desc: '是否开启告警图标闪烁' },
      ],
      returns: [
        { name: 'layer', type: 'ShallowRef<IconPrimitive | undefined>', desc: '图标原语浅引用' },
        { name: 'dispose', type: '() => void', desc: '释放原语' },
      ],
      demo: 'cesium',
      code: `import { useIconLayer } from '@rayshon/base-hook/platform'

const { layer } = useIconLayer({ viewer, data: alarms, riskLevels, flash })`,
    },
    {
      id: 'useSingleRadarLayer',
      name: 'useSingleRadarLayer',
      kind: 'Hook',
      entry: '@rayshon/base-hook/platform',
      env: 'cesium',
      summary: '单站雷达高层 Hook：数据变更走 switchRadar，PPI/RHI 透明度、仰角与方位角均就地更新不重建原语。',
      signature: `function useSingleRadarLayer<Q = unknown>(options: SingleRadarLayerProps<Q>)`,
      params: [
        { name: 'options.config', type: 'Ref<SingleRadarOptions>', required: true, desc: '含 viewer 的单雷达基础配置' },
        { name: 'options.colorConfig', type: 'Ref<ColorConfig>', required: true, desc: '反射率色标配置' },
        { name: 'options.viewType / elevation / azimuth', type: 'Ref', required: false, desc: '视角模式与扫描角度（就地更新）' },
        { name: 'options.ppiOpacity / rhiOpacity', type: 'Ref<number>', required: false, desc: 'PPI 与 RHI 透明度' },
      ],
      returns: [
        { name: 'layer', type: 'ShallowRef<SingleRadarRenderer | undefined>', desc: '单雷达原语浅引用' },
        { name: 'dispose', type: '() => void', desc: '释放原语' },
      ],
      demo: 'cesium',
      code: `import { useSingleRadarLayer } from '@rayshon/base-hook/platform'

const { layer } = useSingleRadarLayer({ config, colorConfig, data: radarVol, viewType, elevation, azimuth })`,
    },

    // /rayshon-api 入口
    {
      id: 'rayshonApiPrimitives',
      name: 'useLayerPrimitive / useWindApi / useSingleRadarPrimitive / useMark / useIconApi / IconPrimitive',
      kind: 'Class',
      entry: '@rayshon/base-hook/rayshon-api',
      env: 'cesium',
      summary: '底层 Cesium 渲染原语集合：供需要直接控制原语生命周期、手动注册 scene.primitives 或自定义弹窗的宿主调用。',
      signature: `function useLayerPrimitive(options: LayerOptions)
function useWindApi(options: WindOptions)
function useSingleRadarPrimitive(options: UseSingleRadarPrimitiveProps)
function useMark(params: MarkProps)
function useIconApi(params: UseIconApiProps)
class IconPrimitive`,
      params: [
        { name: 'options / params', type: 'LayerOptions | WindOptions | MarkProps | UseIconApiProps', required: true, desc: '对应底层原语的 viewer、data 与渲染配置' },
      ],
      returns: [
        { name: 'layer / iconLayer / markLayer', type: 'ShallowRef | Array', desc: '底层渲染原语实例（禁止深层响应式代理）' },
        { name: 'dispose', type: '() => void', desc: '清除当前渲染实例（彻底停用需停止所属 effectScope）' },
      ],
      notes: [
        'useIconApi 需宿主手动将 iconLayer.value 加入 viewer.scene.primitives；新项目推荐直接使用 /platform 的 useIconLayer。',
        'IconPrimitive 支持自定义 popupRender(info) 返回 HTML，调用方需确保内容可信。',
      ],
      demo: 'cesium',
      code: `import { useLayerPrimitive, useWindApi, useIconApi, IconPrimitive, useMark } from '@rayshon/base-hook/rayshon-api'`,
    },
  ],
}
