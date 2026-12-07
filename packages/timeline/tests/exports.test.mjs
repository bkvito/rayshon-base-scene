import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { Timeline, TimelineEngine } from '@dk-platform/timeline'

test('时间轴可以通过正式包名加载组件、引擎和样式', async () => {
  assert.equal(typeof Timeline.setup, 'function')
  assert.equal(typeof TimelineEngine.prototype.destroy, 'function')
  assert.ok((await stat(fileURLToPath(import.meta.resolve('@dk-platform/timeline/style.css')))).size > 0)
  assert.ok((await stat(new URL('../dist/index.d.ts', import.meta.url))).size > 0)
})
