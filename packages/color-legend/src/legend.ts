import type { LegendData, LegendSelection, LegendStop } from './types';

/** 显式文本优先，空字符串代表刻意隐藏，不能用真值判断回退。 */
export function formatLegendLabel(
  stop: LegendStop,
  data: LegendData,
): string | number {
  return (
    stop.textDescription ??
    (data.mode === 'middle' ? stop.label : stop.value) ??
    ''
  );
}

/** CSS 自行等距插值，保持旧色表顺序；不依据数值重排或改变颜色含义。 */
export function legendBackground(
  stops: readonly LegendStop[],
  cross = false,
): string {
  // colors 排除无颜色的边界项，避免产生开头逗号或无效渐变。
  const colors = stops
    .map((stop) => stop.color)
    .filter((color): color is string => !!color);
  if (!colors.length) return 'transparent';
  if (colors.length === 1) return colors[0];
  return `linear-gradient(to ${cross ? 'right' : 'bottom'}, ${colors.join(', ')})`;
}

/** 选择项与色表分离；异步尚未加载的色表先跳过，数据到达后由 computed 重算。 */
export function resolveLegends(
  selections: readonly LegendSelection[],
  colors: Record<string, LegendData>,
) {
  return selections.flatMap((selection) => {
    const data = selection.value ? colors[selection.value] : undefined;
    return data
      ? [
          {
            ...data,
            group: selection.key,
            colorKey: selection.value!,
            showGradient: selection.showGradient ?? data.showGradient,
          },
        ]
      : [];
  });
}
