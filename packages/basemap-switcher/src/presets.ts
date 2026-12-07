import type { BasemapOption } from './types';
import color from './assets/tile_color.png';
import satellite from './assets/tile_satellite.png';
import street from './assets/tile_street.png';
import highDefinition from './assets/tile_streetPlus.png';
import terrain from './assets/tile_terrain.png';
import water from './assets/tile_windy.png';

/** 默认七种皮肤，与平台已有换肤标识一致，避免引入业务转换。 */
export const defaultBasemaps: readonly BasemapOption[] = [
  { value: 'color', label: '单色底图', thumbnail: color, kind: 'color' },
  { value: 'satellite', label: '卫星图', thumbnail: satellite },
  { value: 'street', label: '街道图', thumbnail: street },
  { value: 'street2', label: '街道图2', thumbnail: street },
  { value: 'vit', label: '高清图', thumbnail: highDefinition },
  { value: 'mountains', label: '地形地图', thumbnail: terrain },
  { value: 'windy', label: '水系图', thumbnail: water },
];
