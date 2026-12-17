<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useStormForecastLayer, useStormIdentifyLayer, useStormTrackLayer } from './layers'
import {
  DEFAULT_FORECAST_OPTIONS,
  normalizeConvectionTime,
  STORM_TYPES,
} from './parser'
import type {
  CesiumConvectionProps,
  ConvectionPanelState,
  StormCategoryCode,
  StormForecastHorizon,
  StormForecastItem,
  StormIdentifyHover,
  StormIdentifyItem,
  StormIdentifySelection,
  StormTracePath,
} from './types'

const props = withDefaults(defineProps<CesiumConvectionProps>(), {
  viewer: null,
  title: '强对流产品',
  currentTime: null,
  loadIdentify: null,
  loadTrace: null,
  loadForecast: null,
  defaultIdentifyEnabled: false,
  defaultStormTypes: () => STORM_TYPES.map((item) => item.value),
  defaultTraceEnabled: false,
  defaultForecastHorizon: '',
  stormTypeOptions: () => STORM_TYPES,
  forecastOptions: () => DEFAULT_FORECAST_OPTIONS,
  twinkleThresholds: () => ({}),
  forecastBorder: true,
  forecastFill: false,
  forecastIconScale: 20,
})

const emit = defineEmits<{
  'state-change': [state: ConvectionPanelState]
  'identify-select': [selection: StormIdentifySelection | null]
  'identify-dblclick': [payload: { index: number; item: StormIdentifyItem }]
  'identify-hover': [hover: StormIdentifyHover | null]
  'identify-data-change': [items: StormIdentifyItem[]]
  'trace-select': [payload: { index: number; path: StormTracePath }]
  'forecast-data-change': [items: StormForecastItem[]]
}>()

const showSettings = ref(false)
const selectedStormTypes = ref<StormCategoryCode[]>([...props.defaultStormTypes])
const identifyEnabled = ref(props.defaultIdentifyEnabled)
const traceEnabled = ref(props.defaultTraceEnabled)
const forecastHorizon = ref<StormForecastHorizon>(props.defaultForecastHorizon)

const isIdentifyActive = computed(
  () => identifyEnabled.value && selectedStormTypes.value.length > 0,
)

let identifyAbort: AbortController | null = null
let traceAbort: AbortController | null = null
let forecastAbort: AbortController | null = null
let identifySeq = 0
let traceSeq = 0
let forecastSeq = 0
let rawIdentifyCache: StormIdentifyItem[] | Record<string, unknown> | null | undefined = null

const identifyLayer = useStormIdentifyLayer({
  icons: props.identifyIcons,
  twinkleThresholds: props.twinkleThresholds,
  stormIdentifyClass: props.stormIdentifyClass,
  onSelect: (selection) => emit('identify-select', selection),
  onDblClick: (payload) => emit('identify-dblclick', payload),
  onHover: (hover) => emit('identify-hover', hover),
})

const trackLayer = useStormTrackLayer({
  icons: props.trackIcons,
  stormTrackClass: props.stormTrackClass,
  onSelect: (payload) => emit('trace-select', payload),
})

const forecastLayer = useStormForecastLayer({
  icons: props.forecastIcons,
  iconScale: props.forecastIconScale,
  isBorder: props.forecastBorder,
  isFill: props.forecastFill,
  stormForecastClass: props.stormForecastClass,
})

function emitState() {
  emit('state-change', {
    identifyEnabled: isIdentifyActive.value,
    selectedStormTypes: [...selectedStormTypes.value],
    traceEnabled: traceEnabled.value,
    forecastHorizon: forecastHorizon.value,
  })
}

async function refreshIdentify() {
  identifyAbort?.abort()
  identifyAbort = null

  if (!isIdentifyActive.value || !props.viewer) {
    identifyLayer.destroy()
    rawIdentifyCache = null
    emit('identify-data-change', [])
    return
  }

  if (!props.loadIdentify) return
  const seq = ++identifySeq
  const controller = new AbortController()
  identifyAbort = controller

  try {
    const time = normalizeConvectionTime(props.currentTime)
    const result = await props.loadIdentify(time, controller.signal)
    if (seq !== identifySeq || controller.signal.aborted) return
    rawIdentifyCache = result
    const rendered = identifyLayer.update(
      props.viewer,
      result,
      selectedStormTypes.value,
      props.twinkleThresholds,
    )
    emit('identify-data-change', rendered)
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    console.error('[@rayshon/cesium-convection] 加载强对流识别数据失败:', error)
  }
}

async function refreshTrace() {
  traceAbort?.abort()
  traceAbort = null

  if (!traceEnabled.value || !props.viewer) {
    trackLayer.destroy()
    return
  }

  if (!props.loadTrace) return
  const seq = ++traceSeq
  const controller = new AbortController()
  traceAbort = controller

  try {
    const time = normalizeConvectionTime(props.currentTime)
    const result = await props.loadTrace(time, controller.signal)
    if (seq !== traceSeq || controller.signal.aborted) return
    trackLayer.update(props.viewer, result)
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    console.error('[@rayshon/cesium-convection] 加载强对流追踪数据失败:', error)
  }
}

async function refreshForecast() {
  forecastAbort?.abort()
  forecastAbort = null

  if (!forecastHorizon.value || !props.viewer) {
    forecastLayer.destroy()
    emit('forecast-data-change', [])
    return
  }

  if (!props.loadForecast) return
  const seq = ++forecastSeq
  const controller = new AbortController()
  forecastAbort = controller

  try {
    const time = normalizeConvectionTime(props.currentTime)
    const result = await props.loadForecast(time, forecastHorizon.value, controller.signal)
    if (seq !== forecastSeq || controller.signal.aborted) return
    const rendered = forecastLayer.update(props.viewer, result, forecastHorizon.value, {
      isBorder: props.forecastBorder,
      isFill: props.forecastFill,
      iconScale: props.forecastIconScale,
    })
    emit('forecast-data-change', rendered)
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    console.error('[@rayshon/cesium-convection] 加载强对流预测数据失败:', error)
  }
}

function toggleIdentify() {
  if (isIdentifyActive.value) {
    identifyEnabled.value = false
  } else {
    if (selectedStormTypes.value.length === 0) {
      selectedStormTypes.value = props.stormTypeOptions.map((item) => item.value)
    }
    identifyEnabled.value = true
  }
  emitState()
}

function toggleStormType(code: StormCategoryCode) {
  const exists = selectedStormTypes.value.includes(code)
  if (exists) {
    selectedStormTypes.value = selectedStormTypes.value.filter((item) => item !== code)
  } else {
    selectedStormTypes.value = [...selectedStormTypes.value, code]
  }

  if (selectedStormTypes.value.length === 0) {
    identifyEnabled.value = false
  } else if (!identifyEnabled.value) {
    identifyEnabled.value = true
  }

  if (isIdentifyActive.value && props.viewer && rawIdentifyCache != null) {
    const rendered = identifyLayer.update(
      props.viewer,
      rawIdentifyCache,
      selectedStormTypes.value,
      props.twinkleThresholds,
    )
    emit('identify-data-change', rendered)
  } else {
    refreshIdentify()
  }
  emitState()
}

function toggleTrace() {
  traceEnabled.value = !traceEnabled.value
  emitState()
}

function toggleForecast(horizon: Exclude<StormForecastHorizon, ''>) {
  forecastHorizon.value = forecastHorizon.value === horizon ? '' : horizon
  emitState()
}

function destroyAll() {
  identifyAbort?.abort()
  traceAbort?.abort()
  forecastAbort?.abort()
  identifyLayer.destroy()
  trackLayer.destroy()
  forecastLayer.destroy()
}

watch(
  [() => props.viewer, () => props.currentTime, identifyEnabled],
  () => {
    refreshIdentify()
  },
  { immediate: true },
)

watch(
  [() => props.viewer, () => props.currentTime, traceEnabled],
  () => {
    refreshTrace()
  },
  { immediate: true },
)

watch(
  [() => props.viewer, () => props.currentTime, forecastHorizon],
  () => {
    refreshForecast()
  },
  { immediate: true },
)

watch(
  () => props.forecastBorder,
  (show) => forecastLayer.toggleBorder(show),
)

watch(
  () => props.forecastFill,
  (show) => forecastLayer.toggleFill(show),
)

onBeforeUnmount(destroyAll)

defineExpose({
  refresh: () => Promise.all([refreshIdentify(), refreshTrace(), refreshForecast()]),
  selectIdentifyByIndex: (index: number) => identifyLayer.selectByIndex(index),
  clearIdentifySelection: () => identifyLayer.selectByIndex(-1),
  destroyAll,
})
</script>

<template>
  <section class="rc-convection-card" :aria-label="props.title">
    <header class="rc-convection-header">
      <div class="rc-convection-title">
        <svg class="rc-convection-radar-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 3a9 9 0 0 0-6.36 15.36l1.42-1.42A7 7 0 1 1 19 12h2a9 9 0 0 0-9-9zm0 4a5 5 0 0 0-3.54 8.54l1.42-1.42A3 3 0 1 1 15 12h2a5 5 0 0 0-5-5zm-1 5a1 1 0 1 0 2 0 1 1 0 0 0-2 0zm1 3-3 6h6l-3-6z"
          />
        </svg>
        <span>{{ props.title }}</span>
      </div>

      <button
        type="button"
        class="rc-convection-set-btn"
        :class="{ active: showSettings }"
        aria-label="强对流识别分类筛选"
        :aria-expanded="showSettings"
        @click="showSettings = !showSettings"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M4 7h10a2.5 2.5 0 1 0 0-2H4v2zm16-2h-2v2h2V5zM4 13h2v-2H4v2zm16-2H10a2.5 2.5 0 1 0 0 2h10v-2zM4 19h10a2.5 2.5 0 1 0 0-2H4v2zm16-2h-2v2h2v-2z"
          />
        </svg>
      </button>

      <div v-if="showSettings" class="rc-convection-popover" role="group" aria-label="识别分类">
        <label
          v-for="item in props.stormTypeOptions"
          :key="item.value"
          class="rc-convection-checkbox"
        >
          <input
            type="checkbox"
            :checked="selectedStormTypes.includes(item.value)"
            @change="toggleStormType(item.value)"
          />
          <span>{{ item.label }}</span>
        </label>
      </div>
    </header>

    <div class="rc-convection-grid">
      <button
        type="button"
        class="rc-convection-btn"
        :class="{ active: isIdentifyActive }"
        :aria-pressed="isIdentifyActive"
        @click="toggleIdentify"
      >
        强对流识别
      </button>
      <button
        type="button"
        class="rc-convection-btn"
        :class="{ active: traceEnabled }"
        :aria-pressed="traceEnabled"
        @click="toggleTrace"
      >
        强对流追踪
      </button>
      <button
        v-for="item in props.forecastOptions"
        :key="item.value"
        type="button"
        class="rc-convection-btn"
        :class="{ active: forecastHorizon === item.value }"
        :aria-pressed="forecastHorizon === item.value"
        @click="toggleForecast(item.value)"
      >
        {{ item.label }}
      </button>
    </div>
  </section>
</template>

<style>
.rc-convection-card {
  position: relative;
  width: 280px;
  padding: 12px 14px 14px;
  border-radius: 10px;
  border: 1px solid rgba(128, 178, 255, 0.25);
  background: rgba(24, 52, 92, 0.86);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: #e6f2ff;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  user-select: none;
}

.rc-convection-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.rc-convection-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #8fd2ff;
  font-size: 14px;
  font-weight: 600;
}

.rc-convection-radar-icon {
  width: 16px;
  height: 16px;
  color: #6bc1ff;
  flex-shrink: 0;
}

.rc-convection-set-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #ffffff;
  cursor: pointer;
  transition: color 0.18s ease, background 0.18s ease;
}

.rc-convection-set-btn svg {
  width: 18px;
  height: 18px;
}

.rc-convection-set-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.rc-convection-set-btn.active {
  color: #fed100;
}

.rc-convection-popover {
  position: absolute;
  top: -8px;
  right: 0;
  transform: translateY(-100%);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid rgba(204, 222, 255, 0.45);
  border-radius: 6px;
  background: #05132b;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
  white-space: nowrap;
}

.rc-convection-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #8da8d8;
  cursor: pointer;
}

.rc-convection-checkbox input {
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: #1e6fff;
  cursor: pointer;
}

.rc-convection-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.rc-convection-btn {
  height: 32px;
  padding: 0 10px;
  border: 1px solid rgba(173, 206, 255, 0.32);
  border-radius: 5px;
  background: rgba(34, 62, 102, 0.65);
  color: #e6f2ff;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rc-convection-btn:hover {
  border-color: rgba(114, 188, 255, 0.72);
  background: rgba(42, 86, 146, 0.8);
}

.rc-convection-btn.active {
  border-color: #36b5ff;
  background: linear-gradient(90deg, #0d72ff 0%, #1ba1ff 100%);
  color: #ffffff;
  box-shadow: 0 0 10px rgba(27, 161, 255, 0.35);
}
</style>
