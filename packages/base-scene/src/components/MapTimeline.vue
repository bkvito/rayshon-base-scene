<script setup lang="ts">
import { Timeline } from '@rayshon/timeline'
import '@rayshon/timeline/style.css'
import type { MapTimelineProps, TimelineChange, TimelineRange } from '../types'

defineProps<MapTimelineProps>()
const emit = defineEmits<{
  'update:modelValue': [value: Date]
  change: [value: TimelineChange]
  refresh: []
  rangeChange: [value: TimelineRange]
}>()
</script>

<template>
  <Timeline
    class="platform-timeline"
    :latest-time="latestTime"
    :model-value="modelValue"
    :forecast="forecast"
    :initial-scope-seconds="initialScopeSeconds"
    :can-advance="canAdvance"
    @update:model-value="emit('update:modelValue', $event)"
    @change="emit('change', $event)"
    @refresh="emit('refresh')"
    @range-change="emit('rangeChange', $event)"
  />
</template>

<style scoped>
.platform-timeline {
  position: absolute; bottom: 0; left: 0; right: 0;
  --timeline-panel-background: var(--map-panel);
  background: var(--map-panel);
}
</style>
