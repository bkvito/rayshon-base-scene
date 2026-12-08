import assert from 'node:assert/strict';
import { effectScope, ref, nextTick } from 'vue';
import {
  useAsyncData,
  useForecastProduct,
  useHeightAxis,
  useUpdateData,
} from '@rayshon/base-hook';
import { matcher, createLoader } from '@rayshon/base-hook/loader';
assert.equal(typeof useHeightAxis, 'function');
assert(
  matcher(new Date(0), ['1970-01-01T00:00:00.000Z'], 'both', 60) instanceof
    Date,
);
const scope = effectScope(),
  key = ref(0);
const state = scope.run(() =>
  useAsyncData([key], async () => 'installed package'),
);
key.value++;
await nextTick();
await nextTick();
assert.equal(state.data.value, 'installed package');
scope.stop();
assert.equal(typeof createLoader, 'function');
console.log('PASS installed ESM root and loader imports and Vue reactivity');

const updateScope = effectScope();
const product = updateScope.run(() =>
  useUpdateData({
    loader: ref(async ({ matches }) => matches.height),
    currentTime: ref(new Date(0)),
    currentHeight: ref(123),
    immediate: true,
  }),
);
await nextTick();
assert.equal(product.data.value, 123);
updateScope.stop();
console.log('PASS installed useUpdateData');

const productScope = effectScope();
const forecast = productScope.run(() =>
  useForecastProduct({
    group: {
      products: ref([{ identify: 'a', menuGroup: 'g' }]),
      groupName: 'g',
      defaultValue: 'a',
      createLoader: () => async (request) => request.currentTime,
    },
    baseTime: ref(new Date(0)),
    forecastTime: ref(30),
    immediate: true,
  }),
);
await nextTick();
assert.equal(forecast.data.value.getTime(), 1800000);
productScope.stop();
console.log('PASS installed product composition');
