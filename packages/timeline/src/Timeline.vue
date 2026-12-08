<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import dayjs from 'dayjs'
import PickerDate from './PickerDate.vue'
import { TimelineEngine } from './TimelineEngine'

defineOptions({ name: 'PlatformTimeline' })

// forecast 决定是否追加未来一小时；首页预报场景开启，纯观测场景可显式关闭。
const props = defineProps<{
  latestTime?: Date
  modelValue?: Date
  forecast?: boolean
  canAdvance?: () => boolean
  initialScopeSeconds?: number
}>()
const emit = defineEmits<{
  'update:modelValue': [value: Date]
  change: [value: { currentTime: Date; baseTime: Date; isFuture: boolean }]
  refresh: []
  rangeChange: [value: { startTime: number; stopTime: number }]
}>()
// host 是引擎唯一挂载节点；engine 不放进深层响应式对象，避免代理私有字段。
const host = useTemplateRef<HTMLDivElement>('host')
let engine: TimelineEngine | undefined
// initialTime 为本实例的初始时次；独立状态避免多个时间轴互相影响。
const initialTime = props.modelValue ?? props.latestTime ?? new Date()
const selected = ref(initialTime)
const latest = ref(props.latestTime ?? new Date())
const playing = ref(false)
const refreshing = ref(true)
// speed 保存原控件的间隔倍率，数值越小播放越快，分别对应慢、中、快三档。
const speed = ref(1)
const step = ref(60)
const steps = [10, 60, 120, 300, 360, 600, 1800, 3600]
const scopes = [1800, 3600, 5400, 7200, 9000, 10800]
// 初始范围用秒传入，只接受下拉框已有档位，保证显示值与引擎使用的范围一致。
const initialScope = props.initialScopeSeconds ?? 10800
const scope = ref(scopes.includes(initialScope) ? initialScope : 10800)
// 上界在预报模式追加一小时（秒转毫秒），保证按钮、外部赋值与引擎使用同一边界。
const maximumTime = computed(() => latest.value.getTime() + (props.forecast ? 3600_000 : 0))
const disabledForward = computed(() => selected.value.getTime() >= maximumTime.value)
const showSpeed = ref(false)
const speedOptions = [{ value: 8, icon: 'slow', label: '慢速' }, { value: 4, icon: 'medium', label: '中速' }, { value: 1, icon: 'fast', label: '快速' }]
const speedIcon = computed(() => speedOptions.find(item => item.value === speed.value)?.icon ?? 'fast')
function label(seconds: number) {
  // 配置统一使用秒，显示时按小时或分钟换算，十秒步长单独保留秒单位。
  return seconds >= 3600 ? `${seconds / 3600}h` : seconds >= 60 ? `${seconds / 60}min` : `${seconds}s`
}
function pickDate(value: Date) {
  if (!Number.isFinite(value.getTime())) return
  engine?.stop()
  engine?.setSelectedTime(Math.min(value.getTime(), maximumTime.value) / 1000)
}
function move(direction: number) {
  if (direction < 0) engine?.back()
  else engine?.forward()
}
function togglePlay() {
  engine?.play()
}
function syncLatest() {
  // 刷新仅请求宿主加载最新时次；缺少产品数据时保持初始化时间，不把墙钟冒充观测时间。
  latest.value = props.latestTime ?? latest.value
  void engine?.updateTimeBySocket(latest.value)
  emit('refresh')
}
watch(() => props.forecast, value => engine?.setSimpleTimeline(value))
watch(speed, value => engine?.changeMultiple(value))
watch(step, value => engine?.setStep(value))
watch(scope, value => engine?.setScope(value))
watch(refreshing, value => {
  engine?.toggleRefresh(value)
  if (value) {
    engine?.stop()
    syncLatest()
  }
})
watch(() => props.latestTime, value => {
  if (value) {
    latest.value = value
    void engine?.updateTimeBySocket(value)
  }
})
watch(() => props.modelValue, value => {
  if (value && value.getTime() !== selected.value.getTime()) {
    engine?.setSelectedTime(Math.min(value.getTime(), maximumTime.value) / 1000)
  }
})
let refreshTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  if (!host.value) return
  engine = new TimelineEngine(host.value, { scope: scope.value, step: step.value, refresh: refreshing.value, minMultiplier: 50, canAdvance: () => props.canAdvance?.() ?? true })
  engine.changePlayHandler = value => { playing.value = value }
  engine.onChange = value => {
    selected.value = value.currentTime
    // 保留原版规则：回看超过三小时才退出自动刷新。
    if (dayjs(latest.value).diff(value.currentTime, 'hour') > 3) refreshing.value = false
    emit('update:modelValue', value.currentTime)
    emit('change', value)
  }
  engine.onRangeChangeHandler = value => { emit('rangeChange', value) }
  engine.setSimpleTimeline(props.forecast)
  engine.setLatestTime(latest.value.getTime() / 1000)
  engine.setSelectedTime(Math.min(initialTime.getTime(), maximumTime.value) / 1000)
  refreshTimer = setInterval(() => { if (refreshing.value) syncLatest() }, 30000)
})
onBeforeUnmount(() => {
  clearInterval(refreshTimer)
  engine?.destroy()
})
</script>

<template>
  <footer
    class="timeline"
    aria-label="时间轴"
  >
    <div class="timeline-control">
      <PickerDate
        :value="selected"
        :latest-time="latest"
        @change="pickDate"
        @open-change="engine?.stop()"
      />
      <div
        class="speed-list"
        @keydown.esc="showSpeed = false"
      >
        <div
          v-if="showSpeed"
          class="speed-dismiss"
          @click="showSpeed = false"
        />
        <div
          v-if="showSpeed"
          class="speed-options"
          role="group"
          aria-label="播放速度选项"
        >
          <button
            v-for="item in speedOptions"
            :key="item.value"
            :title="item.label"
            :aria-label="item.label"
            :aria-pressed="speed === item.value"
            :class="{ active: speed === item.value }"
            @click="speed = item.value; showSpeed = false"
          >
            <i :class="['timeline-icon', item.icon]" />
          </button>
        </div>
        <button
          class="control-item"
          aria-label="播放速度"
          :aria-expanded="showSpeed"
          :title="speedOptions.find(item => item.value === speed)?.label"
          @click="showSpeed = !showSpeed"
        >
          <i :class="['timeline-icon', speedIcon]" />
        </button>
      </div>
      <button
        class="control-item"
        title="后退"
        aria-label="上一时次"
        @click="move(-1)"
      >
        <i class="timeline-icon back" />
      </button>
      <button
        class="control-item"
        :title="playing ? '暂停' : '播放'"
        :aria-label="playing ? '暂停' : '播放'"
        @click="togglePlay"
      >
        <i :class="['timeline-icon', playing ? 'pause' : 'play']" />
      </button>
      <button
        class="control-item"
        title="前进"
        aria-label="下一时次"
        :disabled="disabledForward"
        @click="move(1)"
      >
        <i class="timeline-icon forward" />
      </button>
      <button
        class="control-item"
        title="自动刷新"
        aria-label="自动刷新"
        :aria-pressed="refreshing"
        @click="refreshing = !refreshing"
      >
        <i :class="['timeline-icon', refreshing ? 'refresh' : 'refresh-off']" />
      </button>
      <select
        v-model="step"
        class="select-default step-select"
        aria-label="时间步长"
      >
        <option
          v-for="value in steps"
          :key="value"
          :value="value"
        >
          {{ label(value) }}
        </option>
      </select>
    </div>
    <div
      ref="host"
      class="timeline-axis"
      role="slider"
      tabindex="0"
      aria-label="时间游标"
      :aria-valuenow="selected.getTime()"
      :aria-valuemax="maximumTime"
      :aria-valuetext="dayjs(selected).format('YYYY-MM-DD HH:mm:ss')"
      @keydown.left.prevent="move(-1)"
      @keydown.right.prevent="move(1)"
    />
    <div class="scope">
      <select
        v-model="scope"
        class="select-default"
        aria-label="时间范围"
      >
        <option
          v-for="value in scopes"
          :key="value"
          :value="value"
        >
          {{ label(value) }}
        </option>
      </select>
    </div>
  </footer>
</template>

<style src="./icons.css"></style>

<style scoped>
.timeline { position: relative; width: 100%; z-index: 10; display: flex; align-items: center; padding: 4px 0; background: rgba(8,30,69,.35); border-top: 1px solid #ffffff1f; border-bottom: 1px solid #ffffff1f; color: white; }
.timeline-control { display: flex; align-items: center; flex: none; }
.control-item { display: flex; align-items: center; justify-content: center; flex: none; width: 30px; height: 30px; padding: 0; margin-left: 6px; background: rgba(9,29,56,.65); color: white; border: 1px solid rgba(230,239,255,.2); border-radius: 50%; cursor: pointer; }
.control-item:hover { background: white; color: #081e45; }
.control-item:disabled { color: #666; cursor: default; }
.speed-list { margin-left: 8px; position: relative; }
.speed-list > .control-item { margin-left: 0; }
.speed-dismiss { position: fixed; inset: 0; z-index: 90; }
.speed-options { position: absolute; bottom: 34px; right: -34px; z-index: 91; display: flex; align-items: center; justify-content: space-around; width: 96px; height: 32px; border: 1px solid #ffffff4d; border-radius: 4px; background: var(--timeline-panel-background, rgba(8,30,69,.65)); backdrop-filter: blur(6px); }
.speed-options button { border: none; color: white; background: transparent; cursor: pointer; padding: 4px; }
.speed-options button.active { color: #fed100; }
.select-default { width: 80px; height: 30px; padding: 0 12px; text-align: center; color: white; background: rgba(9,29,56,.65); border: 1px solid rgba(230,239,255,.2); border-radius: 20px; font: 14px Arial,sans-serif; color-scheme: dark; cursor: pointer; }
.select-default option { background: #091d38; }
.step-select { margin-left: 6px; }
.timeline-axis { flex: 1; min-width: 0; margin: 0 8px; }
.scope { min-width: 88px; display: flex; align-items: center; }
.timeline-axis:focus-visible { outline: 2px solid #80cfff; }
</style>
