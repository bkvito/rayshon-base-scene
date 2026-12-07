<script setup lang="ts">
// name 决定内置 SVG 图标，避免消费者额外安装图标字体。
defineProps<{ name: 'eye' | 'hidden' | 'delete' | 'close' }>();
</script>

<template>
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    aria-hidden="true"
  >
    <template v-if="name === 'eye' || name === 'hidden'">
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      <path v-if="name === 'hidden'" d="m3 3 18 18" />
    </template>
    <template v-else-if="name === 'delete'">
      <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
    </template>
    <path v-else d="m5 5 14 14M19 5 5 19" />
  </svg>
</template>
