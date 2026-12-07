import { shallowRef, ref } from 'vue';
import type { Viewer } from 'cesium';
import {
  useLayerPrimitive,
  useWindApi,
  useMark,
  useIconApi,
  type GridData,
  type ColorConfig,
  type WindData,
} from '@rayshon/vue-map-hooks/rayshon-api';
export function connect(viewer: Viewer) {
  const grid = shallowRef<GridData | null>(null);
  const colors = ref<ColorConfig>({
    min: 0,
    max: 1,
    mode: 'linear',
    list: [{ value: 0, color: '#000' }],
  });
  const raster = useLayerPrimitive({
    viewer,
    data: grid,
    enabled: ref(true),
    colorConfig: colors,
  });
  const wind = useWindApi({
    data: shallowRef<WindData | null>(null),
    config: shallowRef({ viewer }),
    enabled: ref(true),
    heightIndex: ref(0),
    elevation: ref(0),
  });
  const mark = useMark({
    id: 'sample',
    viewer,
    model: ref(''),
    dataList: [],
    checkedCallback() {},
  });
  const icon = useIconApi({ viewer, data: ref([]), popup: false });
  return { raster, wind, mark, icon };
}

import {
  useColorMapLayer,
  useWindLayer,
  useIconLayer,
} from '@rayshon/vue-map-hooks/platform';
export function connectPlatform(viewer: Viewer) {
  const query = ref({ product: 'echo', time: new Date(), height: 100 });
  const colors = ref<ColorConfig>({ min: 0, max: 1, mode: 'linear', list: [] });
  const color = useColorMapLayer({
    viewer,
    query,
    colorConfig: colors,
    load: async (value, signal) => {
      const product: string = value.product;
      const abort: boolean = signal.aborted;
      return null;
    },
  });
  const wind = useWindLayer({
    data: shallowRef<WindData | null>(null),
    config: shallowRef({ viewer }),
    heightIndex: ref(0),
    elevation: ref(0),
  });
  const icon = useIconLayer({ viewer, data: ref([]), popup: false });
  return { color, wind, icon };
}
