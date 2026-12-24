import type { ImageryLayer } from 'cesium';

export interface CurtainProductOption {
  /** 稳定且非空的标识，用于在产品列表刷新后保留选择。 */
  value: string;
  /** 下拉框中展示的产品名称。 */
  label: string;
}

export interface CurtainProduct extends CurtainProductOption {
  /** 对应可选分组的 value，例如雷达波段。 */
  group?: string;
  /** 已加入地图的影像。业务网格省略此项，由宿主在 select 事件中加载。 */
  layer?: ImageryLayer;
}

export type CurtainSide = 'left' | 'right';

// 独立接入雷达数据时使用和平台一致的波段编码；S+X 是 SX 在界面上的显示名称。
export const radarGroups: readonly CurtainProductOption[] = [
  { value: 'X', label: 'X' },
  { value: 'S', label: 'S' },
  { value: 'SX', label: 'S+X' },
];

// 这里描述可选产品，真实的网格由宿主根据 select 事件中的产品编码加载。
export const radarProducts: readonly CurtainProduct[] = radarGroups.flatMap(({ value: group }) => [
  { group, value: group + '_CR', label: '组合回波' },
  { group, value: group + '_ET', label: '回波顶高' },
]);
