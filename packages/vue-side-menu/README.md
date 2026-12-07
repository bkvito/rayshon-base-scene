# @rayshon/vue-side-menu

Vue 3 侧边产品菜单模块。提供抽屉外壳、左侧快捷锚点导航、折叠分区卡片列表、产品按钮网格、无状态适配 hook 与 TypeScript 类型。
当前仅在 `packages` 本地维护，`private: true` 阻止误发布；没有执行 npm publish。

## 边界

- `SideMenuDrawer`：抽屉外壳、头部 Logo/标题、滚动容器、收起/展开按钮、左右悬浮插槽（`#rail-top` / `#rail-bottom` / `#floating`），并暴露 `scrollToSection(key)`、`scrollToTop()`、`getScrollContainer()`。
- `MenuQuickNav`：纯数据驱动的左侧快捷锚点导航，发出 `select(key, item)` 与 `update:activeKey(key)`。
- `MenuSectionList`：零第三方 UI 库依赖的一级折叠分区 + 二级分组卡片列表（折叠态使用 `v-show` 保留子组件挂载），支持 `#section-header`、`#section-body`、`#group-header`、`#group-extra`、`#group-body` 插槽。
- `MenuProductGrid`：2 列（可配）产品按钮网格，支持单选/多选、禁用态和角标（如 `new`）。
- `useSideMenu`：无状态菜单编排 hook，派生 `navItems` 并协调抽屉展开、分区折叠与锚点滚动；不创建全局 store。
- 运行时只依赖 `vue >= 3.5`，不依赖 Pinia、Ant Design Vue、PrimeVue、Cesium、全局字体或 `@/` 别名。
- 业务产品加载、地图图层生命周期、宽屏特殊偏移、已选图层/切屏按钮等由宿主通过插槽与外层样式包装处理。

## 本地构建和打包

```sh
cd packages/vue-side-menu
npm install
npm run build
npm test
npm pack
```

独立预览：在包目录运行 `node node_modules/vite/bin/vite.js`，打开 `/demo.html`。

`npm pack` 生成 `rayshon-vue-side-menu-0.1.0-alpha.0.tgz`，不会上传注册表。
其他项目安装该本地 tgz 后使用：

```sh
npm install /path/to/rayshon-vue-side-menu-0.1.0-alpha.0.tgz
```

## 最小接入示例

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  SideMenuDrawer,
  MenuQuickNav,
  MenuSectionList,
  MenuProductGrid,
  useSideMenu,
} from '@rayshon/vue-side-menu';
import type { SideMenuDrawerExpose, SideMenuSection } from '@rayshon/vue-side-menu';
import '@rayshon/vue-side-menu/style.css';

const drawerRef = ref<SideMenuDrawerExpose | null>(null);
const selectedKey = ref('CR');
const sections: SideMenuSection[] = [
  {
    key: '1',
    title: '实况立方体',
    anchorKey: 'OBS',
    groups: [{ key: 'grid', title: '细网格产品' }],
  },
];

const { open, activeAnchor, expandedKeys, navItems, selectAnchor } = useSideMenu({
  defaultActiveAnchor: 'OBS',
  getSections: () => sections,
});
</script>

<template>
  <SideMenuDrawer ref="drawerRef" v-model:open="open" title="产品菜单">
    <template #rail-top>
      <MenuQuickNav
        :items="navItems"
        :active-key="activeAnchor"
        @select="(key) => selectAnchor(key, { scrollTo: (k) => drawerRef?.scrollToSection(k) })"
      />
    </template>
    <MenuSectionList v-model:expanded-keys="expandedKeys" :sections="sections">
      <template #group-body>
        <MenuProductGrid
          v-model="selectedKey"
          :items="[{ key: 'CR', label: '回波强度' }, { key: 'VIS', label: '能见度1', badge: 'new' }]"
        />
      </template>
    </MenuSectionList>
  </SideMenuDrawer>
</template>
```

## CSS 自定义变量

- `--rsm-width`（默认 `300px`）、`--rsm-height`（默认 `100%`）、`--rsm-header-height`（默认 `66px`）
- `--rsm-bg`、`--rsm-border-color`、`--rsm-color`、`--rsm-radius`、`--rsm-transition`
- `--rsm-folded-offset`（默认 `calc(100% + 8px)`；若宿主已通过 `.hidden-menu { right: -308px }` 控制位移，设为 `0px` 即可避免双倍偏移）
- `--rsm-rail-gap`、`--rsm-rail-folded-gap`、`--rsm-rail-top-offset`、`--rsm-rail-bottom-offset`
- `--rsm-section-header-height`、`--rsm-section-header-bg`
- `--rsm-btn-bg`、`--rsm-btn-border`、`--rsm-btn-active-bg`、`--rsm-btn-active-border`、`--rsm-badge-bg`

## 本仓库集成

`src/components/platform/Meteorology` 作为业务适配层直接引用包源码（`../../../../packages/vue-side-menu/src`），保留原 `.menu` / `.hidden-menu` / `.quick-btns` / `#selectedBtn` 样式钩子以兼容宽屏布局与底部表格联动。
