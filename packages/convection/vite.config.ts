import vue from '@vitejs/plugin-vue'
import { defineLibraryConfig } from '../../vite.library.config.mts'

export default defineLibraryConfig([vue()], {
  entry: {
    index: 'src/index.ts',
    parser: 'src/parser.ts',
  },
  rollupOptions: {
    external: ['vue', 'cesium', 'rayshon-cesium-expander'],
  },
})
