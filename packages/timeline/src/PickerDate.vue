<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'

// value 是已提交时间；draft 是面板草稿，取消关闭时不改变时间轴。
const props = defineProps<{ value: Date; latestTime: Date }>()
const emit = defineEmits<{ change: [value: Date]; openChange: [value: boolean] }>()
const opened = ref(false)
const draft = ref(dayjs(props.value))
const year = ref(draft.value.year())
const month = ref(draft.value.month())
const years = computed(() => Array.from({ length: Math.max(1, props.latestTime.getFullYear() - 1999) }, (_, index) => props.latestTime.getFullYear() - index))
const weeks = ['一', '二', '三', '四', '五', '六', '日']
const calendar = computed(() => {
  // 周一作为首列，将周日的 0 转换成第七列；42 格覆盖所有月份的六周排列。
  const first = dayjs(new Date(year.value, month.value, 1))
  const offset = (first.day() + 6) % 7
  return Array.from({ length: 42 }, (_, index) => first.add(index - offset, 'day'))
})
watch([year, month], () => {
  // 月末切换时夹紧日期，避免从 31 日切换到二月后溢出到三月。
  const first = dayjs(new Date(year.value, month.value, 1))
  draft.value = first.date(Math.min(draft.value.date(), first.daysInMonth())).hour(draft.value.hour()).minute(draft.value.minute()).second(draft.value.second())
})
function setOpen(value: boolean) {
  if (value) {
    draft.value = dayjs(props.value)
    year.value = draft.value.year()
    month.value = draft.value.month()
  }
  opened.value = value
  emit('openChange', value)
}
function disabled(value: dayjs.Dayjs, unit: 'day' | 'hour' | 'minute') {
  return value.startOf(unit).isAfter(dayjs(props.latestTime))
}
function submit() {
  emit('change', new Date(Math.min(draft.value.valueOf(), props.latestTime.getTime())))
  setOpen(false)
}
</script>

<template>
  <div
    class="picker-date"
    @keydown.esc.stop="setOpen(false)"
  >
    <button
      class="date-trigger"
      aria-label="选择时间"
      :aria-expanded="opened"
      @click="setOpen(!opened)"
    >
      <i class="timeline-calendar" />{{ dayjs(value).format('YYYY-MM-DD HH:mm:ss') }}
    </button>
    <template v-if="opened">
      <div
        class="picker-dismiss"
        @click="setOpen(false)"
      />
      <section
        class="date-picker-panel"
        role="dialog"
        aria-label="日期时间选择"
      >
        <button
          class="close"
          aria-label="关闭日期选择"
          @click="setOpen(false)"
        >
          ×
        </button>
        <div class="date-hour">
          <div class="card">
            <div class="year-month">
              <select
                v-model="year"
                aria-label="年份"
              >
                <option
                  v-for="item in years"
                  :key="item"
                  :value="item"
                >
                  {{ item }}年
                </option>
              </select>
              <select
                v-model="month"
                aria-label="月份"
              >
                <option
                  v-for="item in 12"
                  :key="item"
                  :value="item - 1"
                  :disabled="year === latestTime.getFullYear() && item - 1 > latestTime.getMonth()"
                >
                  {{ item }}月
                </option>
              </select>
            </div>
            <div class="tips">
              选择日期
            </div>
            <div class="days">
              <span
                v-for="week in weeks"
                :key="week"
              >{{ week }}</span>
              <button
                v-for="item in calendar"
                :key="item.valueOf()"
                :disabled="item.month() !== month || disabled(item, 'day')"
                :class="{ active: item.isSame(draft, 'day') }"
                :aria-label="item.format('YYYY-MM-DD')"
                @click="draft = draft.date(item.date())"
              >
                {{ item.date() }}
              </button>
            </div>
          </div>
          <div class="card">
            <div class="draft-label">
              {{ draft.format('YYYY/MM/DD HH:mm') }}
            </div>
            <div class="tips">
              选择小时
            </div>
            <div class="hours">
              <button
                v-for="hour in 24"
                :key="hour"
                :disabled="disabled(draft.hour(hour - 1), 'hour')"
                :class="{ active: draft.hour() === hour - 1 }"
                :aria-label="`${hour - 1}时`"
                @click="draft = draft.hour(hour - 1)"
              >
                {{ hour - 1 }}
              </button>
            </div>
          </div>
        </div>
        <div class="card minutes-card">
          <div class="tips">
            选择分钟
          </div>
          <div class="minutes">
            <button
              v-for="minute in 60"
              :key="minute"
              :disabled="disabled(draft.minute(minute - 1), 'minute')"
              :class="{ active: draft.minute() === minute - 1 }"
              :aria-label="`${minute - 1}分`"
              :title="`${minute - 1}分`"
              @click="draft = draft.minute(minute - 1)"
            >
              <span>{{ (minute - 1) % 5 === 0 ? minute - 1 : '' }}</span>
            </button>
          </div>
        </div>
        <div class="submit">
          <button @click="submit">
            确定
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.picker-date { position: relative; flex: none; }
.date-trigger { display: flex; align-items: center; gap: 2px; width: 175px; height: 30px; border: 0; border-radius: 16px; background: rgba(9,29,56,.65); color: white; font: 14px Arial,sans-serif; padding: 0 10px; white-space: nowrap; cursor: pointer; }
.picker-dismiss { position: fixed; inset: 0; z-index: 99; }
.date-picker-panel { position: absolute; bottom: 40px; left: 0; z-index: 100; width: 506px; padding: 8px; background: var(--timeline-panel-background, rgba(8,30,69,.95)); border: 1px solid #1e6fff; border-radius: 6px; color: white; font-size: 12px; }
.date-picker-panel button, .date-picker-panel select { color: white; background: transparent; border: 1px solid transparent; cursor: pointer; font: inherit; border-radius: 4px; }
.date-picker-panel button:disabled { opacity: .3; cursor: default; }
.date-picker-panel button:not(:disabled):hover, .date-picker-panel button.active { border-color: white; background: #1e6fff40; }
.date-hour { display: flex; gap: 8px; }
.card { background: rgba(5,19,43,.85); border-radius: 6px; flex: 1; min-width: 0; }
.year-month { display: flex; justify-content: center; gap: 8px; height: 40px; align-items: center; }
.year-month select { background: #0b295e; border-color: #ffffff50; }
.tips { padding: 4px 8px; text-align: left; }
.days { display: grid; grid-template-columns: repeat(7,1fr); padding: 4px; text-align: center; }
.days span, .days button { height: 27px; line-height: 25px; }
.hours { display: grid; grid-template-columns: repeat(6,1fr); }
.hours button { height: 47px; border-top: 1px solid #ffffff30; }
.draft-label { height: 40px; line-height: 40px; text-align: center; }
.minutes-card { margin-top: 8px; padding-bottom: 8px; }
.minutes { display: grid; grid-template-columns: repeat(60,1fr); padding: 0 4px; }
.minutes button { height: 34px; padding: 0; border-radius: 0; position: relative; border-bottom: 2px solid #aaa; }
.minutes button span { position: absolute; bottom: -16px; left: 0; font-size: 10px; color: #fed100; }
.submit { padding-top: 25px; text-align: right; }
.submit button { border: 1px solid #ffffff50; padding: 4px 12px; }
.close { position: absolute; top: -25px; right: 0; font-size: 20px !important; }
</style>
