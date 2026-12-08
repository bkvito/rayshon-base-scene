import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick, shallowRef } from 'vue'
import { useBasemapBinding } from '@rayshon/map-switcher'

test('晚传、替换与卸载时每个场景只创建和销毁自己的底图控制器', async () => {
  const config = { tiles: {} }
  const created = [], destroyed = [], selected = []
  function scene() {
    const scope = effectScope()
    const viewer = shallowRef()
    const binding = scope.run(() => useBasemapBinding({
      viewer: () => viewer.value, config: () => config, value: shallowRef('first'),
      terrainEnabled: shallowRef(false), onError: assert.fail,
    }, ({ viewer: owner }) => {
      created.push(owner)
      return {
        async switchTo(value) { selected.push([owner, value]); return true },
        async destroy() { destroyed.push(owner) },
      }
    }))
    return { scope, viewer, binding }
  }
  const left = scene(), right = scene()
  const viewer = id => ({ id, isDestroyed: () => false })
  const a = viewer('A'), b = viewer('B'), c = viewer('C')
  assert.equal(created.length, 0)
  left.viewer.value = a
  right.viewer.value = b
  await nextTick()
  assert.deepEqual(created, [a, b])
  assert.equal(await left.binding.select('second'), true)
  await nextTick()
  assert.deepEqual(selected, [[a, 'first'], [b, 'first'], [a, 'second']])
  left.viewer.value = c
  await nextTick()
  assert.deepEqual(created, [a, b, c])
  assert.deepEqual(destroyed, [a])
  left.scope.stop()
  assert.deepEqual(destroyed, [a, c])
  assert.equal(right.binding.ready, true)
  right.scope.stop()
  assert.deepEqual(destroyed, [a, c, b])
})
