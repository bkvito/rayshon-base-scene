import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const distDir = new URL('../dist/', import.meta.url)

test('builds @rayshon/viewer bundle, declarations, and css assets', () => {
  assert.equal(existsSync(new URL('index.js', distDir)), true, 'dist/index.js should exist')
  assert.equal(existsSync(new URL('index.d.ts', distDir)), true, 'dist/index.d.ts should exist')
  assert.equal(existsSync(new URL('RayshonViewer.vue.d.ts', distDir)), true, 'dist/RayshonViewer.vue.d.ts should exist')
  assert.equal(existsSync(new URL('useRayshonViewer.d.ts', distDir)), true, 'dist/useRayshonViewer.d.ts should exist')
  assert.equal(existsSync(new URL('viewer.css', distDir)), true, 'dist/viewer.css should exist')

  const indexDts = readFileSync(new URL('index.d.ts', distDir), 'utf8')
  assert.match(indexDts, /useRayshonViewer/)
  assert.match(indexDts, /RayshonViewer/)
  assert.match(indexDts, /DEFAULT_VIEWER_PLUGINS/)
})
