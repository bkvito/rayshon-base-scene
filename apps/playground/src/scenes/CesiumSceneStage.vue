<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { Cartesian3, Color, TileMapServiceImageryProvider, Viewer } from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

const props = withDefaults(
  defineProps<{
    longitude?: number
    latitude?: number
    height?: number
    requestRenderMode?: boolean
    useImagery?: boolean
    baseColor?: string
  }>(),
  {
    longitude: 120.5,
    latitude: 30.3,
    height: 900_000,
    requestRenderMode: true,
    useImagery: true,
    baseColor: '#1b3544',
  },
)

const emit = defineEmits<{
  ready: [viewer: Viewer]
  error: [error: unknown]
}>()

const container = useTemplateRef<HTMLDivElement>('stage')
const viewer = shallowRef<Viewer>()
const errorMessage = shallowRef('')

function flyToView(lon = props.longitude, lat = props.latitude, alt = props.height) {
  const map = viewer.value
  if (!map || map.isDestroyed()) return
  map.camera.setView({
    destination: Cartesian3.fromDegrees(lon, lat, alt),
  })
  map.scene.requestRender()
}

defineExpose({ viewer, flyToView })

onMounted(async () => {
  if (!container.value) return
  try {
    const map = new Viewer(container.value, {
      baseLayer: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      fullscreenButton: false,
      navigationHelpButton: false,
      infoBox: false,
      selectionIndicator: false,
      animation: false,
      timeline: false,
      requestRenderMode: props.requestRenderMode,
    })
    map.scene.globe.baseColor = Color.fromCssColorString(props.baseColor)
    if (props.useImagery) {
      try {
        const provider = await TileMapServiceImageryProvider.fromUrl(
          `${import.meta.env.BASE_URL}cesium/Assets/Textures/NaturalEarthII/`,
        )
        if (!map.isDestroyed()) {
          map.imageryLayers.addImageryProvider(provider)
        }
      } catch {
        // 离线或资源不可用时保留纯色椭球底图
      }
    }
    if (map.isDestroyed()) return
    map.camera.setView({
      destination: Cartesian3.fromDegrees(props.longitude, props.latitude, props.height),
    })
    viewer.value = map
    emit('ready', map)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err)
    emit('error', err)
  }
})

onUnmounted(() => {
  if (viewer.value && !viewer.value.isDestroyed()) {
    viewer.value.destroy()
  }
  viewer.value = undefined
})
</script>

<template>
  <div class="cesium-stage-wrap">
    <div ref="stage" class="cesium-stage-canvas" aria-label="Cesium 交互地图"></div>
    <slot v-if="viewer" :viewer="viewer" :fly-to-view="flyToView" />
    <div v-if="errorMessage" class="cesium-stage-error" role="alert">
      Cesium 初始化失败：{{ errorMessage }}
    </div>
  </div>
</template>

<style scoped>
.cesium-stage-wrap {
  position: relative;
  height: clamp(460px, 64vh, 740px);
  background: #101923;
  overflow: hidden;
}

.cesium-stage-canvas {
  width: 100%;
  height: 100%;
}

.cesium-stage-error {
  position: absolute;
  inset: 16px;
  display: grid;
  place-items: center;
  background: rgba(16, 23, 32, 0.9);
  border: 1px solid #f87171;
  border-radius: 8px;
  color: #fca5a5;
  padding: 16px;
  font-size: 13px;
}
</style>
