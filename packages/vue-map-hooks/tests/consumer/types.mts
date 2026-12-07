import { ref } from 'vue';
import { useAsyncData } from '@rayshon/vue-map-hooks/dk-hooks';
import { createLoader } from '@rayshon/vue-map-hooks/loader';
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

import { useUpdateData } from '@rayshon/vue-map-hooks/dk-hooks';
const product = useUpdateData({
  loader: ref(
    async (
      request: import('@rayshon/vue-map-hooks/dk-hooks').UpdateDataRequest,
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

import {
  useRealtimeProduct,
  useForecastProduct,
  useBindProductGroup,
  useBindLoader,
  useBindSelect,
  useBindColorBatch,
} from '@rayshon/vue-map-hooks/dk-hooks';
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
