<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import {
  useAsyncData,
  useForecastProduct,
  useTaskQueue,
  useUpdateData,
  type UpdateDataLoader,
} from '@rayshon/base-hook'
import { createLoader, matcher } from '@rayshon/base-hook/loader'
import { collectTransferables, splitBinaryData, type BinaryDataItem } from '@rayshon/base-hook/worker'
import { legendBackground, type LegendStop } from '@rayshon/color-legend'
import { sampleGrids, type PickGrid } from '@rayshon/pick'
import { formatLayerTime } from '@rayshon/selected-layers'
import type { ApiDemoType } from './types'

const props = defineProps<{
  demo?: ApiDemoType
  itemId?: string
  itemName: string
}>()

// 1. useAsyncData 真实沙箱：演示连点切换站点时的 AbortSignal 取消与防乱序写回
const stationId = ref('Z9010')
const asyncDelay = ref(450)
const asyncLogs = ref<string[]>(['点击不同站点按钮，快速连点可观察旧请求被 AbortSignal 中止'])
let asyncSeq = 0
const { data: asyncData, loading: asyncLoading } = useAsyncData(
  [stationId],
  (signal) =>
    new Promise<string>((resolve, reject) => {
      const seq = ++asyncSeq
      const st = stationId.value
      asyncLogs.value = [`[#${seq}] 发起请求 station=${st} (${asyncDelay.value}ms)...`, ...asyncLogs.value].slice(0, 5)
      const timer = setTimeout(() => {
        asyncLogs.value = [`[#${seq}] 成功写回 data (${st})`, ...asyncLogs.value].slice(0, 5)
        resolve(`${st} · 组合反射率 (${new Date().toLocaleTimeString()})`)
      }, asyncDelay.value)
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer)
          asyncLogs.value = [`[#${seq}] 已中止旧请求 (${st})`, ...asyncLogs.value].slice(0, 5)
          reject(new DOMException('Aborted', 'AbortError'))
        },
        { once: true },
      )
    }),
  () => Boolean(stationId.value),
  { immediate: true },
)

// 2. useTaskQueue 真实沙箱
const pipelineInput = ref('  radar_cref  ')
const { data: pipelineOutput, loading: pipelineLoading } = useTaskQueue(pipelineInput, [
  (val) => val.trim(),
  async (val) => {
    await new Promise((r) => setTimeout(r, 150))
    return val.toUpperCase()
  },
  (val) => `PRODUCT::${val}`,
])

// 3. useUpdateData 真实沙箱
const updateHeight = ref(1000)
const updateTime = shallowRef(new Date('2026-12-17T12:00:00+08:00'))
const updateLoader = shallowRef<UpdateDataLoader<string>>(async (req) => {
  return `url=/product?time=${req.currentTime.toISOString()}&height=${req.matches.height ?? ''}`
})
const { data: updateData, loading: updateLoading } = useUpdateData({
  loader: updateLoader,
  currentTime: updateTime,
  currentHeight: updateHeight,
  immediate: true,
})

// 4. useForecastProduct 真实沙箱
const forecastOffset = ref(120)
const baseTime = shallowRef(new Date('2026-12-17T08:00:00+08:00'))
const forecastProducts = shallowRef([
  { identify: 'rain', menuGroup: 'nwp', name: '降水预报' },
  { identify: 'temp', menuGroup: 'nwp', name: '地面气温' },
])
const forecastState = useForecastProduct({
  group: {
    products: forecastProducts,
    groupName: 'nwp',
    defaultValue: 'rain',
    createLoader: (item) => async (req) =>
      `${item.name} -> ${req.currentTime.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} (+${req.matches.time}min)`,
  },
  baseTime,
  forecastTime: forecastOffset,
  immediate: true,
})

// 5. createLoader / matcher 真实沙箱
const activeTimes = [
  new Date('2026-12-17T12:00:00+08:00'),
  new Date('2026-12-17T12:06:00+08:00'),
  new Date('2026-12-17T12:12:00+08:00'),
  new Date('2026-12-17T12:18:00+08:00'),
  new Date('2026-12-17T12:24:00+08:00'),
]
const targetMin = ref(14)
const matchDir = ref<'floor' | 'ceil' | 'both'>('floor')
const matchDuration = ref(600)
const targetDate = computed(() => new Date(`2026-12-17T12:${String(targetMin.value).padStart(2, '0')}:00+08:00`))
const matchedDate = computed(() => matcher(targetDate.value, activeTimes, matchDir.value, matchDuration.value))
const demoLoader = computed(() =>
  createLoader(
    {
      productName: 'radar',
      path: '/radar/${YYYYMMDDHHmm}.bin',
      direction: matchDir.value,
      duration: matchDuration.value,
      viewType: 'ppi',
    },
    { api: async ({ url }) => url },
    () => activeTimes,
    false,
  ),
)
const { data: loaderPath } = useAsyncData(
  [targetDate, matchDir, matchDuration],
  () => demoLoader.value({ currentTime: targetDate.value, matches: {} }),
  undefined,
  { immediate: true },
)

// 6. splitBinaryData / collectTransferables 真实沙箱
const workerNz = ref(8)
const workerMaxTex = ref(64)
const workerChunksInfo = computed(() => {
  const nx = 32
  const ny = 32
  const nz = workerNz.value
  const item: BinaryDataItem<Float32Array> = {
    DATA_CONTENT: new Float32Array(nx * ny * nz),
    META_DATA: {
      dimension_size: [nx, ny, nz],
      dimension_start: [110, 30, 0],
      dimension_step: [0.1, 0.1, 1],
      fill_value: -999,
    },
  }
  const res = splitBinaryData(item, { max3D: workerMaxTex.value, max2D: workerMaxTex.value })
  const list = Array.isArray(res) ? res : [res]
  const buffers = collectTransferables(res)
  return { count: list.length, buffers: buffers.length, shape: `${nx}×${ny}×${nz}` }
})

// 7. legendBackground 真实沙箱
const legendCross = ref(true)
const demoStops: LegendStop[] = [
  { value: 5, color: '#42c2fa' },
  { value: 15, color: '#28d3a1' },
  { value: 25, color: '#87d44b' },
  { value: 35, color: '#f4d654' },
  { value: 45, color: '#f39b42' },
  { value: 55, color: '#e85b68' },
]
const legendBgStyle = computed(() => legendBackground(demoStops, legendCross.value))

// 8. sampleGrids 真实沙箱
const sampleLon = ref(116.4)
const sampleLat = ref(39.9)
const demoGrid: PickGrid = {
  type: '雷达反射率 (dBZ)',
  startPoint: [110, 32],
  endPoint: [122, 44],
  width: 6,
  height: 6,
  data: Array.from({ length: 36 }, (_, idx) => 10 + ((idx * 7) % 45)),
}
const sampledRows = computed(() => sampleGrids([demoGrid], [sampleLon.value, sampleLat.value]))

// 9. formatLayerTime 真实沙箱
const timeInput = ref('2026-12-17T15:30:00+08:00')
const formattedTime = computed(() => formatLayerTime({ label: '示例图层', date: timeInput.value }))
</script>

<template>
  <div v-if="demo && demo !== 'none'" class="api-sandbox">
    <div class="api-sandbox-head">
      <span class="api-sandbox-title">
        <span class="dot"></span>
        在线交互试跑 (Live Demo)
      </span>
      <span class="api-sandbox-env">{{ demo === 'cesium' ? 'Cesium 渲染环境' : '真实包运行时驱动' }}</span>
    </div>

    <!-- useAsyncData -->
    <div v-if="demo === 'async'" class="sandbox-body">
      <div class="sandbox-row">
        <span class="muted">切换站点（连点测试 AbortSignal）：</span>
        <div class="btn-group">
          <button
            v-for="st in ['Z9010', 'Z9210', 'Z9571']"
            :key="st"
            type="button"
            class="mini-btn"
            :class="{ active: stationId === st }"
            @click="stationId = st"
          >
            {{ st }}
          </button>
        </div>
        <label class="muted inline-ctrl">
          延迟 {{ asyncDelay }}ms
          <input v-model.number="asyncDelay" type="range" min="150" max="1200" step="150" />
        </label>
      </div>
      <div class="sandbox-kv">
        <div><span class="muted">loading：</span><strong :class="asyncLoading ? 'warn' : 'ok'">{{ asyncLoading }}</strong></div>
        <div><span class="muted">data：</span><code class="accent">{{ asyncData }}</code></div>
      </div>
      <ul class="sandbox-logs">
        <li v-for="(log, idx) in asyncLogs" :key="idx">{{ log }}</li>
      </ul>
    </div>

    <!-- useTaskQueue -->
    <div v-else-if="demo === 'task-queue'" class="sandbox-body">
      <div class="sandbox-row">
        <label class="muted inline-ctrl">
          输入字符串
          <input v-model="pipelineInput" type="text" class="mini-input" />
        </label>
        <span class="muted">loading: <strong>{{ pipelineLoading }}</strong></span>
        <code class="accent">输出：{{ pipelineOutput }}</code>
      </div>
    </div>

    <!-- useUpdateData -->
    <div v-else-if="demo === 'update-data'" class="sandbox-body">
      <div class="sandbox-row">
        <span class="muted">高度层：</span>
        <div class="btn-group">
          <button
            v-for="h in [500, 1000, 3000]"
            :key="h"
            type="button"
            class="mini-btn"
            :class="{ active: updateHeight === h }"
            @click="updateHeight = h"
          >
            {{ h }}m
          </button>
        </div>
        <span class="muted">loading: <strong>{{ updateLoading }}</strong></span>
      </div>
      <div class="sandbox-out"><code class="accent">{{ updateData }}</code></div>
    </div>

    <!-- useForecastProduct -->
    <div v-else-if="demo === 'forecast'" class="sandbox-body">
      <div class="sandbox-row">
        <div class="btn-group">
          <button
            v-for="p in forecastProducts"
            :key="p.identify"
            type="button"
            class="mini-btn"
            :class="{ active: forecastState.model.value === p.identify }"
            @click="forecastState.model.value = p.identify"
          >
            {{ p.name }}
          </button>
        </div>
        <label class="muted inline-ctrl">
          预报时效 +{{ forecastOffset }}min
          <input v-model.number="forecastOffset" type="range" min="0" max="360" step="30" />
        </label>
      </div>
      <div class="sandbox-out"><code class="accent">{{ forecastState.data.value }}</code></div>
    </div>

    <!-- createLoader / matcher -->
    <div v-else-if="demo === 'loader'" class="sandbox-body">
      <div class="sandbox-row">
        <label class="muted inline-ctrl">
          目标时间 12:{{ String(targetMin).padStart(2, '0') }}
          <input v-model.number="targetMin" type="range" min="0" max="30" />
        </label>
        <div class="btn-group">
          <button
            v-for="d in (['floor', 'ceil', 'both'] as const)"
            :key="d"
            type="button"
            class="mini-btn"
            :class="{ active: matchDir === d }"
            @click="matchDir = d"
          >
            {{ d }}
          </button>
        </div>
      </div>
      <div class="sandbox-kv">
        <div>
          <span class="muted">matcher()：</span>
          <code class="accent">{{ matchedDate ? matchedDate.toLocaleTimeString('zh-CN') : 'undefined' }}</code>
        </div>
        <div>
          <span class="muted">createLoader()：</span>
          <code class="accent">{{ loaderPath ?? 'null (超出容差)' }}</code>
        </div>
      </div>
    </div>

    <!-- splitBinaryData -->
    <div v-else-if="demo === 'worker'" class="sandbox-body">
      <div class="sandbox-row">
        <label class="muted inline-ctrl">
          Z 层数 {{ workerNz }}
          <input v-model.number="workerNz" type="range" min="1" max="24" />
        </label>
        <label class="muted inline-ctrl">
          maxTextureSize
          <select v-model.number="workerMaxTex" class="mini-input">
            <option :value="32">32</option>
            <option :value="64">64</option>
            <option :value="128">128</option>
          </select>
        </label>
      </div>
      <div class="sandbox-kv">
        <div><span class="muted">体维度：</span><code>{{ workerChunksInfo.shape }}</code></div>
        <div><span class="muted">分块数：</span><strong class="accent">{{ workerChunksInfo.count }} 块</strong></div>
        <div><span class="muted">Transferable：</span><strong class="ok">{{ workerChunksInfo.buffers }} 个</strong></div>
      </div>
    </div>

    <!-- legendBackground -->
    <div v-else-if="demo === 'legend'" class="sandbox-body">
      <div class="sandbox-row">
        <button type="button" class="mini-btn" @click="legendCross = !legendCross">
          方向：{{ legendCross ? '横向 (to right)' : '纵向 (to bottom)' }}
        </button>
      </div>
      <div class="legend-preview" :style="{ background: legendBgStyle }"></div>
      <div class="sandbox-out"><code>{{ legendBgStyle }}</code></div>
    </div>

    <!-- sampleGrids -->
    <div v-else-if="demo === 'sample'" class="sandbox-body">
      <div class="sandbox-row">
        <label class="muted inline-ctrl">
          经度 {{ sampleLon.toFixed(1) }}°
          <input v-model.number="sampleLon" type="range" min="110" max="121.8" step="0.2" />
        </label>
        <label class="muted inline-ctrl">
          纬度 {{ sampleLat.toFixed(1) }}°
          <input v-model.number="sampleLat" type="range" min="32" max="43.8" step="0.2" />
        </label>
        <code class="accent">
          {{ sampledRows[0] ? `${sampledRows[0].type}: ${sampledRows[0].value}` : '超出网格范围' }}
        </code>
      </div>
    </div>

    <!-- formatLayerTime -->
    <div v-else-if="demo === 'format-time'" class="sandbox-body">
      <div class="sandbox-row">
        <label class="muted inline-ctrl">
          ISO 时间
          <input v-model="timeInput" type="text" class="mini-input" />
        </label>
        <code class="accent">formatLayerTime() → {{ formattedTime }}</code>
      </div>
    </div>

    <!-- 跳转引导 -->
    <div v-else-if="demo === 'jump-comp'" class="sandbox-jump">
      <span class="muted">「组件」页已提供 {{ itemName }} 的完整可视化交互示例。</span>
      <a href="#/" class="jump-link">前往组件页体验 ↗</a>
    </div>

    <div v-else-if="demo === 'cesium'" class="sandbox-jump">
      <span class="muted">此导出依赖 Cesium WebGL 上下文，可在「场景示例」页实时联调。</span>
      <a :href="itemId ? `#/scene/${itemId}` : '#/scene'" class="jump-link">前往场景示例 ↗</a>
    </div>
  </div>
</template>

<style scoped>
.api-sandbox {
  background: #17232e;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 20px;
}

.api-sandbox-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.api-sandbox-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #4ade80;
}

.api-sandbox-env {
  font-size: 12px;
  color: var(--muted);
}

.sandbox-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
}

.sandbox-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.btn-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mini-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  font-family: ui-monospace, monospace;
  cursor: pointer;
}

.mini-btn.active {
  background: var(--accent);
  color: #101720;
  border-color: var(--accent);
  font-weight: 600;
}

.mini-input {
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #101720;
  color: #e9f1f5;
  font-size: 12px;
  font-family: ui-monospace, monospace;
}

.inline-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.sandbox-kv {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #101720;
  border: 1px solid var(--border);
}

.sandbox-out {
  padding: 10px 12px;
  border-radius: 8px;
  background: #101720;
  border: 1px solid var(--border);
  word-break: break-all;
}

.sandbox-logs {
  margin: 0;
  padding: 8px 12px;
  list-style: none;
  border-radius: 8px;
  background: #101720;
  border: 1px solid var(--border);
  font-family: ui-monospace, monospace;
  color: var(--muted);
  display: grid;
  gap: 4px;
}

.legend-preview {
  height: 20px;
  border-radius: 6px;
  border: 1px solid var(--border);
}

.sandbox-jump {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #101720;
  border: 1px solid var(--border);
  font-size: 12px;
}

.jump-link {
  padding: 5px 12px;
  border-radius: 6px;
  background: var(--accent);
  color: #101720;
  font-weight: 600;
  text-decoration: none;
}

.muted { color: var(--muted); }
.accent { color: var(--accent); font-family: ui-monospace, monospace; }
.ok { color: #4ade80; font-family: ui-monospace, monospace; }
.warn { color: #fbbf24; font-family: ui-monospace, monospace; }
</style>
