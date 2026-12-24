// ColorBar 和 ColorGroup 是色标主体入口；复用同一实现，无需全局注册。
export { default as ColorBar } from './ColorLegend.vue';
export { default as ColorGroup } from './LegendGroup.vue';
export { default as ColorLegend } from './ColorLegend.vue';
export { default as LegendGroup } from './LegendGroup.vue';
// 可选附加面板包含显隐按钮，直接使用色标不需要该组件。
export { default as LegendPanel } from './LegendPanel.vue';
export { formatLegendLabel, legendBackground, resolveLegends } from './legend';
export type {
  LegendStop,
  LegendData,
  LegendSelection,
  LegendToggle,
  LegendPosition,
  LegendFormatter,
} from './types';
