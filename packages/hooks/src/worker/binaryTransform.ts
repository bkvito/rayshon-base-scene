export type TypedArray =
  | Int8Array
  | Int16Array
  | Int32Array
  | Uint8Array
  | Uint16Array
  | Uint32Array
  | Float32Array
  | Float64Array;

export interface PixelTypeInfo {
  pixelDatatype: string;
  pixelFormat: string;
}

/** 通用二进制体数据元信息契约，不绑定具体业务字段。 */
export interface BinaryMetaData {
  dimension?: number;
  dimension_size?: number[];
  dimension_start?: number[];
  dimension_end?: number[];
  dimension_res?: number[];
  dimension_des?: string[];
  dimension_values?: number[][];
  fill_value?: number;
  is_invalid?: boolean;
  pixel_datatype?: string;
  pixel_format?: string;
  [key: string]: unknown;
}

export interface BinaryDataItem<T extends TypedArray = TypedArray> {
  DATA_CONTENT: T;
  META_DATA: BinaryMetaData;
  ERROR_MES?: unknown;
  FILE_TIME?: unknown;
}

export type BinaryConvertResult =
  | BinaryDataItem
  | BinaryDataItem[]
  | null
  | undefined;

export type BinaryConverter = (
  buffer: ArrayBuffer,
  useGpu?: boolean,
) => BinaryConvertResult;

export interface MaxTextureSize {
  max3D: number;
  max2D: number;
}

const DEFAULT_MAX_TEXTURE_SIZE: MaxTextureSize = {
  max3D: 2048,
  max2D: 4096,
};

const TYPED_ARRAY_PIXEL_MAP: Record<string, PixelTypeInfo> = {
  '[object Int8Array]': {
    pixelDatatype: 'BYTE',
    pixelFormat: 'RED',
  },
  '[object Int16Array]': {
    pixelDatatype: 'SHORT',
    pixelFormat: 'RED_INTEGER',
  },
  '[object Int32Array]': {
    pixelDatatype: 'INT',
    pixelFormat: 'RED_INTEGER',
  },
  '[object Uint8Array]': {
    pixelDatatype: 'UNSIGNED_BYTE',
    pixelFormat: 'RED',
  },
  '[object Uint16Array]': {
    pixelDatatype: 'UNSIGNED_SHORT',
    pixelFormat: 'RED_INTEGER',
  },
  '[object Uint32Array]': {
    pixelDatatype: 'UNSIGNED_INT',
    pixelFormat: 'RED_INTEGER',
  },
  '[object Float32Array]': {
    pixelDatatype: 'FLOAT',
    pixelFormat: 'RED',
  },
  '[object Float64Array]': {
    pixelDatatype: 'FLOAT',
    pixelFormat: 'RED',
  },
};

export function getPixelTypeInfo(
  dataContent: unknown,
): PixelTypeInfo | undefined {
  const tag = Object.prototype.toString.call(dataContent);
  return TYPED_ARRAY_PIXEL_MAP[tag];
}

interface OffscreenCanvasLike {
  getContext(contextId: 'webgl2'): {
    MAX_3D_TEXTURE_SIZE: number;
    MAX_TEXTURE_SIZE: number;
    getParameter(pname: number): unknown;
  } | null;
}

/** 检测当前环境的 WebGL2 2D/3D 最大纹理尺寸；无 WebGL2 或非浏览器环境时回退到安全默认值。 */
export function detectMaxTextureSize(
  fallback: MaxTextureSize = DEFAULT_MAX_TEXTURE_SIZE,
): MaxTextureSize {
  try {
    const scope = globalThis as unknown as {
      OffscreenCanvas?: new (width: number, height: number) => OffscreenCanvasLike;
    };
    if (!scope.OffscreenCanvas) return { ...fallback };
    const canvas = new scope.OffscreenCanvas(1, 1);
    const gl = canvas.getContext('webgl2');
    if (!gl) return { ...fallback };
    const max3D = Number(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE));
    const max2D = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
    return {
      max3D: Number.isFinite(max3D) && max3D > 0 ? max3D : fallback.max3D,
      max2D: Number.isFinite(max2D) && max2D > 0 ? max2D : fallback.max2D,
    };
  } catch {
    return { ...fallback };
  }
}

/** 调用外部二进制解码器（如 rayshon-binary2json）并补齐 WebGL 像素类型元数据。 */
export function transformBinaryData(
  buffer: ArrayBuffer,
  converter: BinaryConverter,
  useGpu = false,
): BinaryConvertResult {
  const result = converter(buffer, useGpu);
  if (!result) return result;
  const list = Array.isArray(result) ? result : [result];
  for (const item of list) {
    if (!item?.META_DATA) continue;
    const typeInfo = getPixelTypeInfo(item.DATA_CONTENT);
    if (typeInfo) {
      item.META_DATA.pixel_datatype = typeInfo.pixelDatatype;
      item.META_DATA.pixel_format = typeInfo.pixelFormat;
    }
  }
  return result;
}

/** 将超出 3D 纹理上限的体数据按 X/Y 维切分为多个子块，不足部分以 fill_value 填充。 */
export function split3DByXYCount<T extends TypedArray>(
  data: BinaryDataItem<T>,
  max3DSize: number,
): BinaryDataItem<T>[] {
  const { DATA_CONTENT, META_DATA, ERROR_MES, FILE_TIME } = data;
  const dimensionSize = META_DATA.dimension_size;
  const dimensionStart = META_DATA.dimension_start;
  const dimensionEnd = META_DATA.dimension_end;
  if (
    !dimensionSize ||
    dimensionSize.length < 3 ||
    !dimensionStart ||
    dimensionStart.length < 3 ||
    !dimensionEnd ||
    dimensionEnd.length < 3
  ) {
    return [data];
  }
  const [nz, ny, nx] = dimensionSize;
  const splitX = Math.max(1, Math.ceil(nx / max3DSize));
  const splitY = Math.max(1, Math.ceil(ny / max3DSize));

  const xStep = (dimensionEnd[2] - dimensionStart[2]) / nx;
  const yStep = (dimensionEnd[1] - dimensionStart[1]) / ny;

  const tileX = Math.ceil(nx / splitX);
  const tileY = Math.ceil(ny / splitY);
  const fillValue = META_DATA.fill_value ?? 0;

  const DataArrayCtor = DATA_CONTENT.constructor as new (length: number) => T;
  const tiles: BinaryDataItem<T>[] = [];

  for (let ty = 0; ty < splitY; ty += 1) {
    for (let tx = 0; tx < splitX; tx += 1) {
      const startX = tx * tileX;
      const startY = ty * tileY;
      const endX = (tx + 1) * tileX;
      const endY = (ty + 1) * tileY;

      const buffer = new DataArrayCtor(tileX * tileY * nz);
      buffer.fill(fillValue);

      for (let z = 0; z < nz; z += 1) {
        const baseZ = z * nx * ny;
        for (let y = 0; y < tileY; y += 1) {
          const globalY = startY + y;
          if (globalY >= ny) break;
          const globalX = startX;
          if (globalX >= nx) break;
          const validWidth = Math.min(tileX, nx - startX);
          const srcOffset = baseZ + globalY * nx + globalX;
          const dstOffset = z * tileX * tileY + y * tileX;
          const subarray = DATA_CONTENT.subarray(
            srcOffset,
            srcOffset + validWidth,
          );
          buffer.set(subarray, dstOffset);
        }
      }

      tiles.push({
        DATA_CONTENT: buffer,
        META_DATA: {
          ...META_DATA,
          dimension_size: [nz, tileY, tileX],
          dimension_start: [
            dimensionStart[0],
            dimensionStart[1] + startY * yStep,
            dimensionStart[2] + startX * xStep,
          ],
          dimension_end: [
            dimensionEnd[0],
            dimensionStart[1] + endY * yStep,
            dimensionStart[2] + endX * xStep,
          ],
        },
        ERROR_MES,
        FILE_TIME,
      });
    }
  }
  return tiles;
}

export function reshapeColumnMajor<T>(arr: T[][] | T[]): T[] {
  if (!Array.isArray(arr) || arr.length === 0) return [];
  const first = arr[0];
  if (!Array.isArray(first)) return arr as T[];
  const rows = arr as T[][];
  const row = rows.length;
  const col = first.length;
  if (col <= 1) return rows.flat();
  const result = new Array<T>(row * col);
  let index = 0;
  for (let c = 0; c < col; c += 1) {
    for (let r = 0; r < row; r += 1) {
      result[index++] = rows[r][c];
    }
  }
  return result;
}

function splitSingleItem(
  data: BinaryDataItem,
  maxSizes: MaxTextureSize,
): BinaryDataItem | BinaryDataItem[] {
  const dimension = data?.META_DATA?.dimension;
  const sizes = data?.META_DATA?.dimension_size;
  if (!dimension || !sizes) return data;
  const limit = dimension === 3 ? maxSizes.max3D : maxSizes.max2D;
  if (sizes.some((size) => size > limit)) {
    if (dimension === 3) {
      return split3DByXYCount(data, maxSizes.max3D);
    }
  }
  return data;
}

/** 对单个或数组二进制解析结果执行 3D 纹理超限分块处理。 */
export function splitBinaryData(
  data: BinaryDataItem | BinaryDataItem[],
  maxSizes: MaxTextureSize = DEFAULT_MAX_TEXTURE_SIZE,
): BinaryDataItem | BinaryDataItem[] {
  if (Array.isArray(data)) {
    return data.flatMap((item) => {
      const splitItem = splitSingleItem(item, maxSizes);
      return Array.isArray(splitItem)
        ? reshapeColumnMajor(splitItem)
        : [splitItem];
    });
  }
  return splitSingleItem(data, maxSizes);
}

/** 识别后端返回的无效 1D 占位数据。 */
export function isInvalidBinaryResult(data: unknown): boolean {
  if (!data) return true;
  if (Array.isArray(data)) return data.length === 0;
  const item = data as BinaryDataItem;
  return Boolean(item.META_DATA?.is_invalid && item.META_DATA.dimension === 1);
}

/** 收集二进制结果中可零拷贝转移的底层 ArrayBuffer（自动去重，避免重复 transfer 抛错）。 */
export function collectTransferables(data: unknown): Transferable[] {
  if (!data) return [];
  const seen = new Set<ArrayBuffer>();
  const list = Array.isArray(data) ? data : [data];
  for (const item of list) {
    const content = (item as BinaryDataItem | null | undefined)?.DATA_CONTENT;
    if (content && ArrayBuffer.isView(content)) {
      const buf = content.buffer;
      if (buf instanceof ArrayBuffer && !seen.has(buf)) {
        seen.add(buf);
      }
    }
  }
  return Array.from(seen);
}
