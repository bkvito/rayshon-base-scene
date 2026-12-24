import type { GridData } from '../layers/renderers/useLayerPrimitive';

export type BinaryValueType =
  | 'int8'
  | 'uint8'
  | 'int16'
  | 'uint16'
  | 'float32'
  | 'float64';

export type TypedGridArray =
  | Int8Array
  | Uint8Array
  | Int16Array
  | Uint16Array
  | Float32Array
  | Float64Array;

export interface DecodedBase64Grid {
  data: TypedGridArray;
  pixelDatatype: string;
  pixelFormat: string;
}

export interface DecodeBase64Options {
  /**
   * zlib/deflate 解压函数（例如宿主直接传入 pako.inflate）。
   * 未传入时默认使用标准 Web Streams API 的 DecompressionStream('deflate')。
   */
  inflate?: (bytes: Uint8Array) => Uint8Array | Promise<Uint8Array>;
  /** 是否统一转换为 Float32Array（供 LayerPrimitive FLOAT RED 纹理上传），默认 true。 */
  toFloat32?: boolean;
}

export interface TwoDimSliceCamelPayload {
  imageData: string | string[];
  lonMin: number;
  latMin: number;
  lonMax: number;
  latMax: number;
  dataShape: [number, number];
  invalidNum: number;
  valueType: BinaryValueType;
  valueOffset: number;
  valueScale: number;
}

export interface TwoDimSliceSnakePayload {
  image_data: string | string[];
  lon_min: number;
  lat_min: number;
  lon_max: number;
  lat_max: number;
  data_shape: [number, number];
  invalid_num: number;
  value_type: BinaryValueType;
  value_offset: number;
  value_scale: number;
}

/** 兼容前端拦截器转换后的 camelCase 与后端原生 snake_case 两种响应格式。 */
export type TwoDimSlicePayload =
  | TwoDimSliceCamelPayload
  | TwoDimSliceSnakePayload;

interface TypedArrayConstructor {
  new (length: number): TypedGridArray;
  new (
    buffer: ArrayBufferLike,
    byteOffset?: number,
    length?: number,
  ): TypedGridArray;
}

const BINARY_TYPE_MAP: Record<
  BinaryValueType,
  {
    TypedArray: TypedArrayConstructor;
    pixelDatatype: string;
    pixelFormat: string;
  }
> = {
  int8: {
    TypedArray: Int8Array,
    pixelDatatype: 'BYTE',
    pixelFormat: 'RED',
  },
  uint8: {
    TypedArray: Uint8Array,
    pixelDatatype: 'UNSIGNED_BYTE',
    pixelFormat: 'RED',
  },
  int16: {
    TypedArray: Int16Array,
    pixelDatatype: 'SHORT',
    pixelFormat: 'RED_INTEGER',
  },
  uint16: {
    TypedArray: Uint16Array,
    pixelDatatype: 'UNSIGNED_SHORT',
    pixelFormat: 'RED_INTEGER',
  },
  float32: {
    TypedArray: Float32Array,
    pixelDatatype: 'FLOAT',
    pixelFormat: 'RED',
  },
  float64: {
    TypedArray: Float64Array,
    pixelDatatype: 'FLOAT',
    pixelFormat: 'RED',
  },
};

function decodeBase64ToBytes(base64: string): Uint8Array {
  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  const BufferCtor = (globalThis as any).Buffer;
  if (BufferCtor?.from) {
    const buf = BufferCtor.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  throw new Error('Current runtime does not support Base64 decoding');
}

async function defaultInflate(bytes: Uint8Array): Promise<Uint8Array> {
  const DecompressionStreamCtor = (globalThis as any).DecompressionStream;
  if (typeof DecompressionStreamCtor !== 'function') {
    throw new Error(
      'DecompressionStream is unavailable; please provide options.inflate (e.g. pako.inflate)',
    );
  }
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStreamCtor('deflate'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * 将后端返回的 Base64 + zlib/deflate 压缩格点数组解码为 TypedArray。
 * 支持单字符串或分块字符串数组。
 */
export async function decodeBase64TypedArray(
  data: string | string[],
  valueType: BinaryValueType,
  options: DecodeBase64Options = {},
): Promise<DecodedBase64Grid> {
  const chunksInput = Array.isArray(data)
    ? data
    : typeof data === 'string'
      ? [data]
      : [];
  const toFloat32 = options.toFloat32 ?? true;
  const inflate = options.inflate ?? defaultInflate;
  const typeMeta = BINARY_TYPE_MAP[valueType] ?? BINARY_TYPE_MAP.int8;

  const decodedChunks: TypedGridArray[] = [];
  const offsets: number[] = [];
  let totalLength = 0;

  for (let i = 0; i < chunksInput.length; i += 1) {
    const compressed = decodeBase64ToBytes(chunksInput[i]);
    const rawBytes = await inflate(compressed);
    const alignedBuffer = rawBytes.buffer.slice(
      rawBytes.byteOffset,
      rawBytes.byteOffset + rawBytes.byteLength,
    );
    const typed = new typeMeta.TypedArray(alignedBuffer);
    const normalized = toFloat32 ? new Float32Array(typed) : typed;
    offsets.push(totalLength);
    totalLength += normalized.length;
    decodedChunks.push(normalized);
  }

  const merged = toFloat32
    ? new Float32Array(totalLength)
    : new typeMeta.TypedArray(totalLength);

  for (let i = 0; i < decodedChunks.length; i += 1) {
    merged.set(decodedChunks[i] as any, offsets[i]);
  }

  return {
    data: merged,
    pixelDatatype: toFloat32 ? 'FLOAT' : typeMeta.pixelDatatype,
    pixelFormat: toFloat32 ? 'RED' : typeMeta.pixelFormat,
  };
}

/**
 * 将 /radar_products/two_dim_data 响应体转换为 LayerPrimitive 可直接消费的标准 GridData。
 * 同时兼容 camelCase 与后端原生 snake_case 字段；当 dataShape 不合法（宽或高 <= 1）或 payload 为空时返回 null。
 */
export async function parseTwoDimSliceResponse(
  payload: TwoDimSlicePayload | null | undefined,
  options: DecodeBase64Options = {},
): Promise<GridData | null> {
  if (!payload) return null;
  const raw = payload as Record<string, any>;
  const dataShape = raw.dataShape ?? raw.data_shape;
  if (!Array.isArray(dataShape) || dataShape[0] <= 1 || dataShape[1] <= 1) {
    return null;
  }

  const imageData: string | string[] = raw.imageData ?? raw.image_data;
  const lonMin: number = raw.lonMin ?? raw.lon_min;
  const latMin: number = raw.latMin ?? raw.lat_min;
  const lonMax: number = raw.lonMax ?? raw.lon_max;
  const latMax: number = raw.latMax ?? raw.lat_max;
  const invalidNum: number = raw.invalidNum ?? raw.invalid_num;
  const valueType: BinaryValueType = raw.valueType ?? raw.value_type;
  const valueOffset: number = raw.valueOffset ?? raw.value_offset ?? 0;
  const valueScale: number = raw.valueScale ?? raw.value_scale ?? 1;

  const decoded = await decodeBase64TypedArray(imageData, valueType, {
    ...options,
    toFloat32: options.toFloat32 ?? true,
  });

  const lonStep = (lonMax - lonMin) / (dataShape[0] - 1);
  const latStep = (latMax - latMin) / (dataShape[1] - 1);

  return {
    data: decoded.data,
    positions: [lonMin, latMin, lonMax + lonStep, latMax + latStep],
    width: dataShape[0],
    height: dataShape[1],
    scale: valueScale,
    offset: valueOffset,
    invalid: invalidNum,
  };
}
