import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index', cssFileName: 'base-scene' },
    rolldownOptions: {
      // Vue 与地图引擎使用宿主实例。相邻的本地组件及其样式随本包一起交付。
      external: ['vue', 'cesium', 'rayshon-cesium-expander'],
    },
  },
})
