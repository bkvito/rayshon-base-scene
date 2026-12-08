import type { SelectedLayerItem } from './types';

/** 时间范围优先；缺失或无效时刻统一显示占位文本，避免 Invalid Date 泄漏到界面。 */
export function formatLayerTime(item: SelectedLayerItem): string {
  if (item.timeRange) return item.timeRange;
  if (item.date == null || item.date === '') return '--:--';
  // date 是宿主提供的时刻；只做展示格式化，不更改时间线或原始数据。
  const date = new Date(item.date);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
