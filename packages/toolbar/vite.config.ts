import vue from '@vitejs/plugin-vue'
import { defineLibraryConfig } from '../../vite.library.config.mts'

export default defineLibraryConfig([vue()], {
  entry: 'src/index.ts',
  rollupOptions: {
    external: [
      'vue',
      'cesium',
      'rayshon-cesium-expander',
      '@rayshon/map-switcher',
      '@rayshon/pick',
      '@rayshon/draw',
      '@rayshon/pick/cesium',
      '@rayshon/draw/cesium',
    ],
  },
})
