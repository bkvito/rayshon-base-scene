import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  // 独立样式不经过宿主的 rem 转换，确保其他项目中的默认尺寸一致。
  css: { postcss: { plugins: [] } },
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'index.js' },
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
  },
});
