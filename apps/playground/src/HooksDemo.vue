<script setup lang="ts">
import { shallowRef } from 'vue'
import { useAsyncData } from '@rayshon/vue-map-hooks'
import { createLoader, matcher } from '@rayshon/vue-map-hooks/loader'

// 两个固定观测时次覆盖向前匹配；内存 API 回显生成的路径，验证宿主加载契约。
const observationTimes = [new Date('2026-12-07T11:50:00+08:00'), new Date('2026-12-07T12:00:00+08:00')]
const requested = shallowRef(observationTimes[1])
const load = createLoader({
  productName: 'radar',
  path: '/radar/${YYYYMMDDHHmm}.json',
  direction: 'floor',
  duration: 600,
  viewType: 'demo',
}, { api: async ({ url }) => url }, () => observationTimes, false)
const { data } = useAsyncData([requested], () => load({
  currentTime: requested.value,
  matches: {},
}), undefined, { immediate: true })

function stepBack() {
  // matcher 按秒判断边界，先过滤当前与未来的时次，再在十分钟窗口内匹配。
  const earlierTimes = observationTimes.filter(time => time < requested.value)
  const previous = matcher(requested.value, earlierTimes, 'floor', 600)
  if (previous) requested.value = previous
}
</script>

<template>
  <section class="demo-card" aria-labelledby="hooks-title">
    <div class="demo-heading">
      <div>
        <h2 id="hooks-title">观测时次匹配</h2>
        <code>@rayshon/vue-map-hooks</code>
      </div>
      <button type="button" @click="stepBack">匹配上一条观测</button>
    </div>
    <p class="demo-note"><output>{{ data }}</output></p>
  </section>
</template>
