import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig, normalizePath } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// Cesium 从公开包定位其浏览器资源，开发环境直接提供，生产构建复制至同一路径。
const cesiumBuild = normalizePath(fileURLToPath(new URL('./Build/Cesium/', import.meta.resolve('cesium/package.json'))))

export default defineConfig({
  plugins: [
    vue(),
    viteStaticCopy({
      targets: ['Assets', 'ThirdParty', 'Widgets', 'Workers'].map(directory => ({
        src: cesiumBuild + directory,
        dest: 'cesium',
        // 只移除安装目录，保留 Cesium 用来查找瓦片、纹理和 Worker 的相对层级。
        rename: (_name, _extension, file) => ({
          stripBase: true,
          name: normalizePath(relative(cesiumBuild, file)),
        }),
      })),
    }),
  ],
  resolve: { dedupe: ['vue', 'cesium', 'three'] },
  optimizeDeps: { include: ['cesium', 'three', 'rayshon-cesium-expander', 'rayshon-binary2json'] },
  server: {
    proxy: {
      '/radar-api': {
        target: 'http://192.168.1.241:6175',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/radar-api/, ''),
      },
    },
  },
})
