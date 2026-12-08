<script setup lang="ts">
import { computed, ref } from 'vue';
import type { SideMenuGroup, SideMenuSection } from './types';

const props = withDefaults(
  defineProps<{
    sections: SideMenuSection[];
    expandedKeys?: string[];
    headerBackgroundImage?: string;
    groupBackgroundImage?: string;
    collapsible?: boolean;
  }>(),
  {
    headerBackgroundImage: '',
    groupBackgroundImage: '',
    collapsible: true,
  },
);

const emit = defineEmits<{
  'update:expandedKeys': [keys: string[]];
  'toggle-section': [key: string, expanded: boolean];
}>();

const uncontrolledKeys = ref<string[]>(props.sections.map((s) => s.key));

const currentExpandedKeys = computed<string[]>(() =>
  props.expandedKeys !== undefined
    ? props.expandedKeys
    : uncontrolledKeys.value,
);

function isExpanded(key: string): boolean {
  return currentExpandedKeys.value.includes(key);
}

function handleToggleSection(key: string) {
  if (!props.collapsible) return;
  const expanded = isExpanded(key);
  const nextKeys = expanded
    ? currentExpandedKeys.value.filter((item) => item !== key)
    : [...currentExpandedKeys.value, key];

  if (props.expandedKeys === undefined) {
    uncontrolledKeys.value = nextKeys;
  }
  emit('update:expandedKeys', nextKeys);
  emit('toggle-section', key, !expanded);
}

function getSectionHeaderStyle() {
  if (!props.headerBackgroundImage) return undefined;
  return {
    backgroundImage: `url(${props.headerBackgroundImage})`,
  };
}

function getGroupHeaderStyle(group: SideMenuGroup) {
  const image = group.backgroundImage || props.groupBackgroundImage;
  if (!image) return undefined;
  return {
    backgroundImage: `url(${image})`,
  };
}
</script>

<template>
  <div class="rsm-section-list">
    <section
      v-for="section in sections"
      :key="section.key"
      :data-menu-section="section.anchorKey || section.key"
      class="rsm-section"
      :class="[
        section.anchorKey,
        {
          'is-expanded': isExpanded(section.key),
        },
      ]"
    >
      <button
        type="button"
        class="rsm-section__header"
        :class="{
          'rsm-section__header--has-bg': Boolean(headerBackgroundImage),
        }"
        :style="getSectionHeaderStyle()"
        :aria-expanded="isExpanded(section.key)"
        @click="handleToggleSection(section.key)"
      >
        <slot
          name="section-header"
          :section="section"
          :expanded="isExpanded(section.key)"
        >
          <span
            v-if="!headerBackgroundImage"
            class="rsm-section__diamond"
            aria-hidden="true"
            >◆</span
          >
          <span class="rsm-section__title">{{ section.title }}</span>
        </slot>
        <span
          v-if="collapsible"
          class="rsm-section__chevron"
          :class="{ 'is-rotated': !isExpanded(section.key) }"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <polyline points="3.5 5.5 8 10 12.5 5.5" />
          </svg>
        </span>
      </button>

      <div v-show="isExpanded(section.key)" class="rsm-section__content">
        <slot name="section-body" :section="section">
          <div
            v-for="group in section.groups || []"
            :key="group.key"
            class="rsm-group"
          >
            <div
              v-if="
                group.title || $slots['group-header'] || $slots['group-extra']
              "
              class="rsm-group__header"
              :class="{
                'rsm-group__header--has-bg': Boolean(
                  group.backgroundImage || groupBackgroundImage,
                ),
              }"
              :style="getGroupHeaderStyle(group)"
            >
              <div class="rsm-group__title">
                <slot name="group-header" :section="section" :group="group">
                  <span
                    v-if="!(group.backgroundImage || groupBackgroundImage)"
                    class="rsm-group__prefix"
                    aria-hidden="true"
                    >&gt;&gt;</span
                  >
                  <span>{{ group.title }}</span>
                </slot>
              </div>
              <div v-if="$slots['group-extra']" class="rsm-group__extra">
                <slot name="group-extra" :section="section" :group="group" />
              </div>
            </div>
            <div class="rsm-group__body">
              <slot name="group-body" :section="section" :group="group" />
            </div>
          </div>
        </slot>
      </div>
    </section>
  </div>
</template>

<style scoped>
@keyframes rsm-flicker {
  0% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
  100% {
    opacity: 1;
  }
}

.rsm-section-list {
  display: flex;
  flex-direction: column;
  width: 100%;
  box-sizing: border-box;
  color: var(--rsm-color, #ffffff);
}

.rsm-section {
  width: 100%;
  box-sizing: border-box;
}

.rsm-section.rsm-flicker .rsm-section__header,
.rsm-section.flicker .rsm-section__header {
  animation: rsm-flicker 1.5s forwards;
}

.rsm-section__header {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  height: var(--rsm-section-header-height, 34px);
  padding: 0 38px 0 12px;
  border: 0;
  border-bottom: 1px solid rgba(110, 200, 255, 0.35);
  background: var(
    --rsm-section-header-bg,
    linear-gradient(
      90deg,
      rgba(20, 108, 224, 0.72) 0%,
      rgba(12, 46, 114, 0.35) 100%
    )
  );
  background-repeat: no-repeat;
  background-size: 100% 100%;
  color: var(--rsm-color, #ffffff);
  font-family: inherit;
  font-size: 20px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.rsm-section__header--has-bg {
  padding-left: 30px;
  border-bottom: 0;
  background-color: transparent;
}

.rsm-section__header:focus-visible {
  outline: 2px solid #00ffff;
  outline-offset: -2px;
}

.rsm-section__diamond {
  margin-right: 8px;
  font-size: 12px;
  color: #7ee3ff;
}

.rsm-section__title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rsm-section__chevron {
  position: absolute;
  right: 16px;
  top: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transform: translateY(-50%);
  transition: transform 0.2s ease;
}

.rsm-section__chevron.is-rotated {
  transform: translateY(-50%) rotate(-90deg);
}

.rsm-section__content {
  padding: 4px 0 8px;
}

.rsm-group__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
  padding: 4px 12px;
  background-repeat: no-repeat;
  background-size: 100% 100%;
}

.rsm-group__header--has-bg {
  padding-left: 25px;
  padding-top: 0;
  padding-bottom: 0;
}

.rsm-group__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
  font-weight: 500;
  color: var(--rsm-color, #ffffff);
}

.rsm-group__prefix {
  color: #36c5ff;
  font-size: 13px;
  font-weight: 700;
}

.rsm-group__extra {
  display: flex;
  align-items: center;
  font-size: 14px;
  font-weight: 400;
  min-height: 20px;
}

.rsm-group__body {
  width: 100%;
  box-sizing: border-box;
}
</style>
