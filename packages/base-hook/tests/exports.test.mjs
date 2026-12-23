import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  useAsyncData,
  useTimeline,
  useViewportScope,
  computeLodLayer,
  computeViewRange,
} from '@rayshon/base-hook'
import {
  matcher,
  decodeBase64TypedArray,
  parseTwoDimSliceResponse,
} from '@rayshon/base-hook/loader'

test('基础 hooks 和 loader 可以从原生 ESM 入口独立加载', () => {
  assert.equal(typeof useAsyncData, 'function')
  assert.equal(typeof useTimeline, 'function')
  assert.equal(typeof useViewportScope, 'function')
  assert.equal(typeof computeLodLayer, 'function')
  assert.equal(typeof computeViewRange, 'function')
  assert.equal(typeof decodeBase64TypedArray, 'function')
  assert.equal(typeof parseTwoDimSliceResponse, 'function')
  const observed = new Date('2026-12-07T04:00:00Z')
  assert.equal(matcher(observed, [observed], 'floor', 10)?.getTime(), observed.getTime())
})
