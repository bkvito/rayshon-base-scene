<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { Timeline, TimelineEngine } from '@dk-platform/timeline'
import '@dk-platform/timeline/style.css'

// 固定观测时次让手动步进和预报边界在每次验收时使用相同输入。
const latestTime = new Date('2026-12-07T12:00:00+08:00')
const selectedTime = shallowRef(new Date(latestTime))
const timeFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'medium' })
const selectedLabel = computed(() => timeFormat.format(selectedTime.value))
</script>

<template>
  <section class="demo-card" aria-labelledby="timeline-title">
    <div class="demo-heading">
      <div>
        <h2 id="timeline-title">时间轴</h2>
        <code>@dk-platform/timeline</code>
      </div>
      <div class="demo-value">
        <span>当前时次</span>
        <output :datetime="selectedTime.toISOString()">{{ selectedLabel }}</output>
      </div>
    </div>
    <div class="timeline-frame">
      <Timeline
        v-model="selectedTime"
        :latest-time="latestTime"
        :initial-scope-seconds="3600"
        forecast
      />
    </div>
    <p class="demo-note">
      最新观测 {{ timeFormat.format(latestTime) }}
      <template v-if="typeof TimelineEngine === 'function'"> · <code>TimelineEngine</code> 已加载</template>
    </p>
  </section>
</template>

<style scoped>
.timeline-frame {
  min-height: 64px;
  background: #111c2b;
}
</style>
