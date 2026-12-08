import assert from 'node:assert/strict'
import { test } from 'node:test'
import { useAsyncData } from '@rayshon/base-hook'
import { useTimeline } from '@rayshon/base-hook/dk-hooks'
import { matcher } from '@rayshon/base-hook/loader'

test('基础 hooks 和 loader 可以从原生 ESM 入口独立加载', () => {
  assert.equal(typeof useAsyncData, 'function')
  assert.equal(typeof useTimeline, 'function')
  const observed = new Date('2026-12-07T04:00:00Z')
  assert.equal(matcher(observed, [observed], 'floor', 10)?.getTime(), observed.getTime())
})
