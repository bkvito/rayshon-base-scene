import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computed, effectScope, onScopeDispose, shallowRef } from 'vue'
import { createServer } from 'vite'

test('独立地图的选择、图例、时次和拾取共用本实例的适配器', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const left = effectScope()
  const right = effectScope()
  try {
    const { useSceneLayers } = await server.ssrLoadModule('/src/useSceneLayers.ts')
    let installs = 0
    let disposals = 0
    function makeConfig(key, defaultChecked) {
      return {
        key, label: key, group: '雷达', defaultEnabled: true, defaultChecked,
        setup(enabled, { currentTime }) {
          installs++
          onScopeDispose(() => { disposals++ })
          return {
            legend: shallowRef({ name: key }),
            error: computed(() => enabled.value ? key : ''),
            pickOptions: computed(() => ({ revision: currentTime.value, resolve: () => key })),
          }
        },
      }
    }
    const configs = [makeConfig('A', true), makeConfig('B', false)]
    const context = () => ({ currentTime: shallowRef(null), viewerRef: shallowRef() })
    const leftContext = context()
    const a = left.run(() => useSceneLayers(configs, leftContext))
    const b = right.run(() => useSceneLayers(configs, context()))
    assert.equal(installs, 4)
    assert.deepEqual(a.legends.value.map(item => item.key), ['A'])
    a.selectedLayers.toggle('B')
    assert.equal(a.pickOptions.value.resolve(), 'A')
    a.selectedLayers.toggle('A')
    assert.equal(a.selectedLayers.items.value.A.checked, false)
    assert.equal(a.pickOptions.value.resolve(), 'B')
    assert.equal(a.error.value, 'B')
    a.legends.value[0].data.value = { name: '更新色标' }
    a.selectedLayers.remove('B')
    assert.deepEqual(a.selectedLayers.available.value.map(item => item.key), ['B'])
    assert.equal(a.pickOptions.value, undefined)
    leftContext.currentTime.value = new Date('2026-10-01T06:00:00Z')
    assert.equal(a.selectedLayers.items.value.B, undefined)
    assert.equal(a.selectedLayers.items.value.A.date, leftContext.currentTime.value)
    a.selectedLayers.add('B')
    assert.equal(a.legends.value[0].data.value.name, '更新色标')
    assert.equal(a.pickOptions.value.revision, leftContext.currentTime.value)
    a.selectedLayers.clear()
    assert.deepEqual(a.legends.value, [])
    assert.equal(b.pickOptions.value.resolve(), 'A')
    assert.equal(b.pickOptions.value.revision, null)
    assert.equal(installs, 4)
    left.stop()
    assert.equal(disposals, 2)
    right.stop()
    assert.equal(disposals, 4)
  } finally {
    left.stop()
    right.stop()
    await server.close()
  }
})
