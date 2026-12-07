<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import {
  MenuProductGrid, MenuQuickNav, MenuSectionList, SideMenuDrawer, useSideMenu,
  type SideMenuDrawerExpose, type SideMenuProductItem, type SideMenuSection,
} from '@rayshon/vue-side-menu'
import '@rayshon/vue-side-menu/style.css'

const sections: SideMenuSection[] = [
  { key: 'radar', title: '雷达产品' },
  { key: 'station', title: '自动站产品' },
]
const products: Record<string, SideMenuProductItem[]> = {
  radar: [{ key: 'reflectivity', label: '组合反射率' }, { key: 'velocity', label: '径向速度' }],
  station: [{ key: 'temperature', label: '地面气温' }, { key: 'rainfall', label: '小时降水' }],
}
const drawer = useTemplateRef<SideMenuDrawerExpose>('drawer')
const selected = shallowRef<string | string[]>('')
const { open, activeAnchor, expandedKeys, navItems, selectAnchor } = useSideMenu({ getSections: () => sections })
const productName = computed(() => Object.values(products).flat().find(item => item.key === selected.value)?.label)

function navigate(key: string) {
  // 先展开锚点对应的分区，再定位抽屉内容，避免滚动到折叠前的旧位置。
  void selectAnchor(key, {
    openDrawer: true,
    scrollTo: anchor => drawer.value?.scrollToSection(anchor),
  })
}
</script>

<template>
  <section class="demo-card" aria-labelledby="menu-title">
    <div class="demo-heading">
      <div>
        <h2 id="menu-title">产品菜单</h2>
        <code>@rayshon/vue-side-menu</code>
      </div>
      <output aria-live="polite">{{ productName ?? '未选产品' }}</output>
    </div>
    <div class="menu-preview">
      <MenuQuickNav :items="navItems" :active-key="activeAnchor" @select="navigate" />
      <SideMenuDrawer ref="drawer" v-model:open="open" :show-toggle="false">
        <MenuSectionList v-model:expanded-keys="expandedKeys" :sections="sections">
          <template #section-body="{ section }">
            <MenuProductGrid v-model="selected" :items="products[section.key]" />
          </template>
        </MenuSectionList>
      </SideMenuDrawer>
    </div>
  </section>
</template>

<style scoped>
.menu-preview {
  display: flex;
  flex-wrap: wrap;
  align-items: start;
  gap: 16px;
  padding: 0 20px 24px;
  --rsm-width: min(360px, 100%);
  --rsm-height: 164px;
}
</style>
