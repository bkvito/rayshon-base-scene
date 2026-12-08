import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  // 独立样式不经过宿主的 rem 转换，确保其他项目中的默认尺寸一致。
  css: { postcss: { plugins: [] } },
  build: {
    lib: { entry: { index: 'src/index.ts', cesium: 'src/cesium.ts' }, formats: ['es'], fileName: (_format, name) => `${name}.js` },
    rollupOptions: { external: ['vue', 'cesium'] },
  },
});
