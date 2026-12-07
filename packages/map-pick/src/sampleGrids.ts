import type { PickGrid } from './types';

/** 仅做网格采样，不绑定地图引擎；经纬度由调用方的投影方法提供。 */
export function sampleGrids(
  grids: readonly PickGrid[],
  coordinates: readonly number[],
) {
  // lon/lat 是地理坐标，归一化后得到格网中的行列位置，支持递减轴。
  const [lon, lat] = coordinates;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return [];
  return grids.flatMap((grid) => {
    const dx = grid.endPoint[0] - grid.startPoint[0];
    const dy = grid.endPoint[1] - grid.startPoint[1];
    const scale = grid.scale ?? 1;
    if (
      !dx ||
      !dy ||
      !Number.isFinite(scale) ||
      scale === 0 ||
      !Number.isInteger(grid.width) ||
      grid.width < 1 ||
      !Number.isInteger(grid.height) ||
      grid.height < 1
    )
      return [];
    const u = (lon - grid.startPoint[0]) / dx;
    const v = (lat - grid.startPoint[1]) / dy;
    // 右/下边界排除，防止索引落在 width 或 height；边界内采用所在单元格值。
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return [];
    const column = Math.floor(u * grid.width);
    const row = Math.floor(v * grid.height);
    const raw = grid.data[row * grid.width + column];
    if (!Number.isFinite(raw) || raw === grid.invalid) return [];
    // 文件编码约定 raw = physical * scale + offset，逆变换得到业务物理量。
    const value = (raw - (grid.offset ?? 0)) / scale;
    return Number.isFinite(value) ? [{ type: grid.type, value }] : [];
  });
}
