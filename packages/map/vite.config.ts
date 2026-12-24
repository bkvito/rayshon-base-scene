import vue from '@vitejs/plugin-vue'
import { defineLibraryConfig } from '../../vite.library.config.mts'
import { embeddedPackages } from './scripts/embedded-packages.ts'

export default defineLibraryConfig([vue(), embeddedPackages()], {
  entry: 'src/index.ts',
  rolldownOptions: { external: ['vue', 'cesium', 'rayshon-cesium-expander'] },
})
