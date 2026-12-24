import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, nextTick, ref } from 'vue'
import { computeLodLayer, useViewportScope } from '@rayshon/base-hook'

const DEG_TO_RAD = Math.PI / 180

function createMockViewer(initialRectDeg, initialHeight = 2e5, pitch = -Math.PI / 2) {
  let rectDeg = initialRectDeg
  let height = initialHeight
  let currentPitch = pitch
  const listeners = new Set()

  const viewer = {
    isDestroyed: () => false,
    scene: {
      mode: 3,
      globe: { ellipsoid: {} },
      canvas: { clientWidth: 1000, clientHeight: 800 },
    },
    camera: {
      percentageChanged: 0.5,
      get pitch() {
        return currentPitch
      },
      get positionCartographic() {
        return { height }
      },
      computeViewRectangle() {
        return {
          west: rectDeg[0] * DEG_TO_RAD,
          south: rectDeg[1] * DEG_TO_RAD,
          east: rectDeg[2] * DEG_TO_RAD,
          north: rectDeg[3] * DEG_TO_RAD,
        }
      },
      changed: {
        addEventListener(fn) {
          listeners.add(fn)
        },
        removeEventListener(fn) {
          listeners.delete(fn)
        },
      },
    },
    setView(nextRect, nextHeight = height, nextPitch = currentPitch) {
      rectDeg = nextRect
      height = nextHeight
      currentPitch = nextPitch
      for (const fn of listeners) fn()
    },
    listenerCount() {
      return listeners.size
    },
  }
  return viewer
}

test('computeLodLayer 按相机视距正确映射 LOD 层级', () => {
  // distance = 9e5 > 8e5 (index 0) => 11 - 0 - 1 = 10
  assert.equal(computeLodLayer(9e5, -Math.PI / 2), 10)
  // distance = 2.5e5 > 2e5 (index 4) => 11 - 4 - 1 = 6
  assert.equal(computeLodLayer(2.5e5, -Math.PI / 2), 6)
  // distance = 1e4 > 0 (index 10) => 0
  assert.equal(computeLodLayer(1e4, -Math.PI / 2), 0)
  // pitch = 0 => distance = Infinity => highest threshold => 10
  assert.equal(computeLodLayer(1e4, 0), 10)
})

test('useViewportScope 计算外扩视口、节流更新并在关闭/销毁时解绑', async () => {
  const viewer = createMockViewer([120, 28, 122, 30], 2.5e5, -Math.PI / 2)
  const enabled = ref(true)
  const scopeRunner = effectScope()

  const { scope } = scopeRunner.run(() =>
    useViewportScope({
      viewer,
      enabled,
      throttleMs: 30,
      rectangleOffset: 0.2,
      percentageChanged: 0.05,
    }),
  )

  assert.equal(viewer.camera.percentageChanged, 0.05)
  assert.equal(viewer.listenerCount(), 1)
  assert(scope.value)
  // 跨度 2 度，外扩 20% 即每边扩 0.4 度
  assert.ok(Math.abs(scope.value.range[0] - 119.6) < 1e-6)
  assert.ok(Math.abs(scope.value.range[1] - 27.6) < 1e-6)
  assert.ok(Math.abs(scope.value.range[2] - 122.4) < 1e-6)
  assert.ok(Math.abs(scope.value.range[3] - 30.4) < 1e-6)
  assert.equal(scope.value.lodLayer, 6)

  // 连续触发相机移动，节流结束后落到最新视口
  viewer.setView([121, 29, 123, 31], 9e5)
  viewer.setView([118, 26, 120, 28], 1e4)
  await new Promise((r) => setTimeout(r, 60))
  assert.ok(Math.abs(scope.value.range[0] - 117.6) < 1e-6)
  assert.equal(scope.value.lodLayer, 0)

  // enabled 关闭后解绑监听
  enabled.value = false
  await nextTick()
  assert.equal(viewer.listenerCount(), 0)

  // 重新开启后重新绑定
  enabled.value = true
  await nextTick()
  assert.equal(viewer.listenerCount(), 1)

  // effectScope 销毁后彻底清理
  scopeRunner.stop()
  assert.equal(viewer.listenerCount(), 0)
})

test('useViewportScope 外扩视口时自动钳制在合法经纬度范围 [-180, -90, 180, 90] 内', () => {
  const viewer = createMockViewer([-170, -80, 175, 85], 4.5e6, -Math.PI / 2)
  const scopeRunner = effectScope()

  const { scope } = scopeRunner.run(() =>
    useViewportScope({
      viewer,
      rectangleOffset: 0.3,
    }),
  )

  assert(scope.value)
  assert.deepEqual(scope.value.range, [-180, -90, 180, 90])

  scopeRunner.stop()
})
