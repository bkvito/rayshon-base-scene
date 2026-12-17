import { ref } from 'vue';
import {
  useAsyncData,
  useBindColorBatch,
  useBindLoader,
  useBindProductGroup,
  useBindSelect,
  useForecastProduct,
  useRealtimeProduct,
  useUpdateData,
  type UpdateDataRequest,
} from '@rayshon/base-hook';
import { createLoader } from '@rayshon/base-hook/loader';
import {
  createBinaryWorkerApi,
  createBinaryWorkerClient,
  type BinaryDataItem,
} from '@rayshon/base-hook/worker';
import {
  useSingleRadarLayer,
  type SingleRadarLayerProps,
} from '@rayshon/base-hook/platform';
import {
  useSingleRadarPrimitive,
  type SingleRadarData,
} from '@rayshon/base-hook/rayshon-api';
const state = useAsyncData([ref(1)], async () => ({ name: 'typed' }));
const name: string | undefined = state.data.value?.name;
// @ts-expect-error 数据类型应为对象，不能赋值为数字。
const wrong: number = state.data.value;
const loader = createLoader(
  {
    productName: 'x',
    path: '/x',
    direction: 'both',
    duration: 60,
    viewType: 'map',
  },
  { api: async () => ({ count: 1 }) },
  () => [new Date()],
  false,
);
const value = await loader({ currentTime: new Date(), matches: {} });
const count: number | undefined = value?.count;

const product = useUpdateData({
  loader: ref(
    async (
      request: UpdateDataRequest,
      signal: AbortSignal,
    ) => ({ height: request.matches.height, aborted: signal.aborted }),
  ),
  currentTime: ref(new Date()),
  currentHeight: ref(100),
  immediate: true,
});
const productHeight: number | undefined = product.data.value?.height;
// @ts-expect-error 返回数据不允许当作字符串。
const invalidProduct: string = product.data.value;

const catalog = ref([{ identify: 'echo', menuGroup: 'radar', name: 'Echo' }]);
const realtimeProduct = useRealtimeProduct({
  group: {
    products: catalog,
    groupName: 'radar',
    defaultValue: 'echo',
    createLoader: (item) => async (request) => ({
      name: item.name,
      time: request.currentTime,
    }),
  },
  currentTime: ref(new Date()),
  immediate: true,
});
const productName: string | undefined = realtimeProduct.data.value?.name;
const forecastProduct = useForecastProduct({
  group: {
    products: catalog,
    groupName: 'radar',
    createLoader: () => async (request) => request,
  },
  baseTime: ref(new Date()),
  forecastTime: ref('30'),
});
const forecastDate: Date | undefined = forecastProduct.data.value?.currentTime;

const workerClient = createBinaryWorkerClient({
  createWorker: () =>
    new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
});
const volumeApi = createBinaryWorkerApi(workerClient, {
  transform: (raw: BinaryDataItem | BinaryDataItem[]) => ({
    chunks: Array.isArray(raw) ? raw.length : 1,
  }),
});
const volumeLoader = createLoader(
  {
    productName: 'VOL_3D',
    path: '/data/${id}.bin',
    direction: 'floor',
    duration: 60,
    viewType: 'volume',
  },
  { api: volumeApi },
  () => [new Date()],
  true,
);
const volumeResult = await volumeLoader({
  currentTime: new Date(),
  matches: { id: 'S01' },
});
const chunkCount: number | undefined = volumeResult?.chunks;

const _checkSingleRadarTypes = (
  props: SingleRadarLayerProps<{ id: string }>,
) => {
  const layerState = useSingleRadarLayer(props);
  const loadedData: SingleRadarData | null | undefined = layerState.data.value;
  return { loadedData, useSingleRadarPrimitive };
};
void _checkSingleRadarTypes;
