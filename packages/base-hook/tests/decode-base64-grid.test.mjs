import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  decodeBase64TypedArray,
  parseTwoDimSliceResponse,
} from '@rayshon/base-hook/loader'

function encodeTypedArray(typedArray) {
  const bytes = new Uint8Array(
    typedArray.buffer,
    typedArray.byteOffset,
    typedArray.byteLength,
  )
  return deflateSync(bytes).toString('base64')
}

test('decodeBase64TypedArray 支持多段压缩分块与 Float32 转换', async () => {
  const chunk1 = encodeTypedArray(new Int16Array([10, 20, -30]))
  const chunk2 = encodeTypedArray(new Int16Array([40, 50]))

  const floatResult = await decodeBase64TypedArray([chunk1, chunk2], 'int16', {
    inflate: (bytes) => new Uint8Array(inflateSync(bytes)),
    toFloat32: true,
  })
  assert.equal(floatResult.pixelDatatype, 'FLOAT')
  assert.equal(floatResult.pixelFormat, 'RED')
  assert.ok(floatResult.data instanceof Float32Array)
  assert.deepEqual(Array.from(floatResult.data), [10, 20, -30, 40, 50])

  // 默认使用原生 DecompressionStream 且保留原类型
  const rawResult = await decodeBase64TypedArray(chunk1, 'int16', {
    toFloat32: false,
  })
  assert.equal(rawResult.pixelDatatype, 'SHORT')
  assert.equal(rawResult.pixelFormat, 'RED_INTEGER')
  assert.ok(rawResult.data instanceof Int16Array)
  assert.deepEqual(Array.from(rawResult.data), [10, 20, -30])
})

test('parseTwoDimSliceResponse 正确计算边界步进补偿并过滤无效形状', async () => {
  const invalid = await parseTwoDimSliceResponse({
    imageData: '',
    lonMin: 120,
    latMin: 28,
    lonMax: 121,
    latMax: 29,
    dataShape: [1, 10],
    invalidNum: -999,
    valueType: 'int16',
    valueOffset: 0,
    valueScale: 10,
  })
  assert.equal(invalid, null)

  const gridValues = new Int16Array([100, 200, 300, 400, 500, 600])
  const grid = await parseTwoDimSliceResponse(
    {
      imageData: encodeTypedArray(gridValues),
      lonMin: 120,
      latMin: 28,
      lonMax: 122,
      latMax: 29,
      dataShape: [3, 2],
      invalidNum: -999,
      valueType: 'int16',
      valueOffset: 0,
      valueScale: 10,
    },
    { inflate: (bytes) => new Uint8Array(inflateSync(bytes)) },
  )

  assert(grid)
  assert.equal(grid.width, 3)
  assert.equal(grid.height, 2)
  assert.equal(grid.scale, 10)
  assert.equal(grid.offset, 0)
  assert.equal(grid.invalid, -999)
  // lonStep = (122 - 120) / (3 - 1) = 1; latStep = (29 - 28) / (2 - 1) = 1
  assert.deepEqual(grid.positions, [120, 28, 123, 30])
  assert.deepEqual(Array.from(grid.data), [100, 200, 300, 400, 500, 600])

  // 同时兼容后端原生 snake_case 响应字段
  const snakeGrid = await parseTwoDimSliceResponse({
    image_data: [encodeTypedArray(new Int8Array([10, 20, 30, 40]))],
    lon_min: 119,
    lat_min: 30,
    lon_max: 120,
    lat_max: 31,
    data_shape: [2, 2],
    invalid_num: -125,
    value_type: 'int8',
    value_offset: 0,
    value_scale: 1,
  })
  assert(snakeGrid)
  assert.equal(snakeGrid.width, 2)
  assert.equal(snakeGrid.height, 2)
  assert.equal(snakeGrid.invalid, -125)
  assert.deepEqual(snakeGrid.positions, [119, 30, 121, 32])
  assert.deepEqual(Array.from(snakeGrid.data), [10, 20, 30, 40])
})
