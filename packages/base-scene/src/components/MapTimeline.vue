<script setup lang="ts">
import { Timeline } from '@dk-platform/timeline'
import '@dk-platform/timeline/style.css'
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
.platform-timeline { position: absolute; bottom: 0; left: 0; right: 0; background: var(--map-panel); }

.platform-timeline :deep(.date-picker-panel),
.platform-timeline :deep(.speed-options) {
  background: var(--map-panel);
}
</style>
