import { computed, effectScope, shallowRef, watch } from 'vue'
import { Cartesian3, Cartographic, Math as CesiumMath } from 'cesium'
import { sampleGrids } from '@rayshon/pick'
import { createCesiumPickOptions } from '@rayshon/pick/cesium'
import { useColorMapLayer } from '@rayshon/base-hook/platform'
import type { GridData } from '@rayshon/base-hook/rayshon-api'
import type { LegendData, MapLayerConfig, MapPickOptions } from '@rayshon/base-scene'

// 三个色阶按下界着色，格点按行保存。数值和时次变化均在本地生成，便于离线验证整条图层链路。
const stops = [
  { value: 0, color: '#408aeb' },
  { value: 20, color: '#35d0a2' },
  { value: 40, color: '#ed6b68' },
]
const samples = [5, 15, 25, 15, 15, 35, 45, 25, 25, 45, 55, 35, 15, 25, 35, 15]

export const reflectivityLayer: MapLayerConfig = {
  key: 'demo-reflectivity', label: '组合反射率', group: '雷达', defaultEnabled: true,
  setup(enabled, { viewerRef, currentTime }) {
    const legend = shallowRef<LegendData>({ name: '组合反射率', unit: 'dBZ', mode: 'interval', list: stops })
    const colorConfig = shallowRef({ min: 0, max: 60, mode: 'interval', unit: 'dBZ', list: stops })
    const grid = computed<GridData>(() => {
      // 分钟数对五取余，让示例在五帧强度之间循环。将隐藏色阶的格点标为无效，使绘制和拾取使用同一份过滤结果。
      const offset = (currentTime.value?.getMinutes() ?? 0) % 5
      const data = samples.map(sample => {
        const value = sample + offset
        const band = stops.findIndex((_, index) => index === stops.length - 1 || value < stops[index + 1].value)
        return legend.value.list?.[band]?.checked === false ? -999 : value
      })
      return { positions: [116, 27, 125, 34], width: 4, height: 4, scale: 1, offset: 0, invalid: -999, data }
    })
    watch(viewerRef, (viewer, _, onCleanup) => {
      if (!viewer) return
      // 原语归当前 Viewer 的作用域；地图卸载或更换时同步销毁，避免旧场景占用显存。
      const scope = effectScope()
      onCleanup(() => scope.stop())
      scope.run(() => {
        useColorMapLayer({ viewer, data: grid, colorConfig, enabled })
        watch([grid, enabled], () => viewer.scene.requestRender(), { flush: 'post' })
      })
    }, { immediate: true, flush: 'sync' })
    const pickOptions = computed<MapPickOptions | undefined>(() => {
      if (!viewerRef.value) return undefined
      const base = createCesiumPickOptions(viewerRef.value)
      const raster = grid.value
      const [west, south, east, north] = raster.positions
      return {
        ...base, revision: raster,
        async resolve(context) {
          const result = await base.resolve(context)
          if (!result || context.signal.aborted) return result
          const world = base.captureAnchor?.(context.position)
          if (!(world instanceof Cartesian3)) return result
          // 将地心坐标还原为经纬度，再按栅格西南到东北的范围采样，保持与绘制相同的行列顺序。
          const point = Cartographic.fromCartesian(world)
          const [sample] = sampleGrids([{ ...raster, type: 'reflectivity', startPoint: [west, south], endPoint: [east, north] }],
            [CesiumMath.toDegrees(point.longitude), CesiumMath.toDegrees(point.latitude)])
          return { ...result, rows: [...result.rows, { label: '组合反射率', value: sample?.value ?? '暂无数据', unit: sample ? ' dBZ' : '' }] }
        },
      }
    })
    return { legend, pickOptions }
  },
}
