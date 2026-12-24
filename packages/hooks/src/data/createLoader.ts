import dayjs from 'dayjs';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
export type StaticDataSourceApiProps = {
  controllerMap?: Map<string, AbortController | null>;
};
export type StaticDataSourceApi<T = unknown> = (params: {
  url: string;
  controller?: AbortController;
  useGpu: boolean;
}) => Promise<T>;
dayjs.extend(isSameOrBefore);
dayjs.extend(isSameOrAfter);

/**
 * 最新数据匹配器
 * @author WangLiZhi
 * @param date 目标时间
 * @param activeTimes 有效时间列表
 * @param direction 搜索方式
 * @param duration 搜索范围
 * @returns 匹配时间
 */
export function matcher(
  date: Date,
  activeTimes: Date[] | string[],
  direction: string,
  duration: number,
): Date | undefined {
  let matchTime: Date | undefined;
  if (!activeTimes) {
    return matchTime;
  }
  // 1.计算时间搜索范围
  let start: dayjs.Dayjs;
  let end: dayjs.Dayjs;
  if (direction === 'both') {
    start = dayjs(date).subtract(duration / 2, 'second');
    end = dayjs(date).add(duration / 2, 'second');
  } else if (direction === 'ceil') {
    start = dayjs(date);
    end = dayjs(date).add(duration, 'second');
  } else if (direction === 'floor') {
    start = dayjs(date).subtract(duration, 'second');
    end = dayjs(date);
  } else {
    start = dayjs(date).subtract(duration, 'second');
    end = dayjs(date);
  }

  // 1.按照搜索范围查找与目标时间最近的产品时间
  let diff = 0;
  for (let i = 0; i < activeTimes.length; i++) {
    const time = activeTimes[i];
    if (
      dayjs(time).isSameOrBefore(end, 'second') &&
      dayjs(time).isSameOrAfter(start, 'second')
    ) {
      const result = Math.abs(dayjs(date).diff(time));
      if (matchTime === undefined || result <= diff) {
        diff = result;
        matchTime = new Date(time);
      }
    }
  }
  return matchTime;
}

/**
 * 产品路径解析器
 * 解析器通过函数参数替换路径中参数占位符
 * @author WangLiZhi
 * @param targetPath
 * @returns
 */
export function createPathParser(
  targetPath: string,
  matches: Record<string, string | number | Date | undefined>,
  date: Date,
) {
  let path = targetPath || '';
  // 根据参数字段匹配替换路径中的值
  Object.keys(matches).forEach((key: string) => {
    const value = matches[key];
    if (!(value instanceof Date)) {
      const reg = new RegExp(`\\$\\{${key}\\}`, 'g');
      path = path.replaceAll(reg, () => String(value ?? ''));
    }
  });
  // 匹配替换路径中的时间格式
  path = path.replace(/\$\{(\w+)\}/g, function (_, packet) {
    return dayjs(date).format(packet);
  });
  return path;
}

export interface ProductTimeOptions {
  productName: string;
  currentTime: Date;
  direction: 'both' | 'ceil' | 'floor';
  duration: number;
}
export interface ProductConfig extends Omit<ProductTimeOptions, 'currentTime'> {
  path: string;
  viewType: string;
}
export interface LoadOptions {
  currentTime: Date;
  matches: Record<string, string | number | Date | undefined>;
}
export function getProductTime(
  { productName, currentTime, direction, duration }: ProductTimeOptions,
  getActiveTimes: (name: string) => Date[] | string[],
) {
  const activeTimes = getActiveTimes(productName) || [];
  if (activeTimes.length === 0) {
    console.error('activeTimes：无产品时间列表');
    return null;
  }
  const matchTime = matcher(currentTime, activeTimes, direction, duration);
  if (!matchTime) {
    console.error('matchTime：未匹配到产品时间');
    return null;
  }

  return matchTime;
}

/**
 * @description 获取产品路径
 * @param {productName, path, direction, duration} param0
 * @param {Function} getActiveTimes
 * @returns
 */
export function getProductPath(
  currentTime: Date,
  { productName, path, direction, duration }: Omit<ProductConfig, 'viewType'>,
  matches = {},
  getActiveTimes: (name: string) => Date[] | string[],
) {
  const matchTime = getProductTime(
    { productName, currentTime, direction, duration },
    getActiveTimes,
  );
  if (!matchTime) {
    return null;
  }
  return createPathParser(path, matches, matchTime);
}

/**
 * 产品数据加载器,支持任何存储在服务器端的数据，如：czml、json、png、二进制数据等，支持GPU加速二进制数据加载
 * @param {productName, path, direction, duration} productConfig 产品配置参数
 * @param {Function}  getActiveTimes
 * @param {Record<string, string | number | Date | undefined>} matches
 * @returns
 */
export function createLoader<T>(
  { productName, path, direction, duration, viewType }: ProductConfig,
  {
    api,
    controllerMap,
  }: {
    api: StaticDataSourceApi<T>;
    controllerMap?: StaticDataSourceApiProps['controllerMap'];
  },
  getActiveTimes: (name: string) => Date[] | string[],
  useGpu: boolean,
) {
  return async ({ currentTime, matches }: LoadOptions): Promise<T | null> => {
    const _path = getProductPath(
      currentTime,
      { productName, path, direction, duration },
      matches,
      getActiveTimes,
    );
    if (!_path) {
      return null;
    }

    if (controllerMap) {
      const controller = controllerMap.get(viewType);
      if (controller) {
        controller.abort();
      }
      controllerMap.set(viewType, new AbortController());
    }
    const url = `${_path}`;
    const requestController = controllerMap?.get(viewType);
    try {
      return await api({
        url,
        controller: requestController ?? undefined,
        useGpu,
      });
    } finally {
      if (controllerMap?.get(viewType) === requestController)
        controllerMap?.set(viewType, null);
    }
  };
}
