import vue from '@vitejs/plugin-vue'
import { defineLibraryConfig } from '../../vite.library.config.mts'

export default defineLibraryConfig([vue()], {
  entry: 'src/index.ts',
  rolldownOptions: { external: ['vue', 'cesium', 'rayshon-cesium-expander'] },
})
