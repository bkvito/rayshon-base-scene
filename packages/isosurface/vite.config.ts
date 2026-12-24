import vue from '@vitejs/plugin-vue'
import { defineLibraryConfig } from '../../vite.library.config.mts'

export default defineLibraryConfig([vue()], {
  entry: {
    index: 'src/index.ts',
    adapter: 'src/adapter.ts',
  },
  rollupOptions: {
    external: ['vue', 'cesium', 'three', 'rayshon-high-performance-gis'],
  },
})
