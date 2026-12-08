import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig, normalizePath, type Plugin } from 'vite'

function embeddedPackages(): Plugin {
  // 包目录前缀用于从实际输出块还原工作区来源，覆盖 toolbar 间接引入的 pick 和 draw。
  const packages = normalizePath(fileURLToPath(new URL('../', import.meta.url)))
  return {
    name: 'record-embedded-packages',
    generateBundle(_options, bundle) {
      const folders = new Set<string>()
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue
        for (const id of Object.keys(output.modules)) {
          const path = normalizePath(id)
          if (!path.startsWith(packages)) continue
          const folder = path.slice(packages.length).split('/')[0]
          if (folder && folder !== 'base-scene') folders.add(folder)
        }
      }
      const entries = [...folders].sort().map(folder => {
        const { name, version } = JSON.parse(readFileSync(packages + folder + '/package.json', 'utf8'))
        return { name, version }
      })
      this.emitFile({ type: 'asset', fileName: 'embedded-packages.json', source: JSON.stringify(entries, null, 2) + '\n' })
    },
  }
}

export default defineConfig({
  plugins: [vue(), embeddedPackages()],
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index', cssFileName: 'base-scene' },
    rolldownOptions: {
      // Vue 与地图引擎使用宿主实例。相邻的本地组件及其样式随本包一起交付。
      external: ['vue', 'cesium', 'rayshon-cesium-expander'],
    },
  },
})
