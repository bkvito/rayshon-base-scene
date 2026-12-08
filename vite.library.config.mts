type ExternalModules = { external: string[] }

// entry 是单个入口或“导出名 → 源文件”的映射。两个打包器各用自己的字段声明宿主提供的模块。
type LibraryOptions = { entry: string | Record<string, string> } & (
  | { rollupOptions: ExternalModules }
  | { rolldownOptions: ExternalModules }
)

export function defineLibraryConfig<Plugin>(plugins: Plugin[], { entry, ...bundler }: LibraryOptions) {
  return {
    // 插件实例由子包提供，让 Vue 编译器与该包安装的 Vite 主版本匹配。
    plugins,
    // 库样式直接交付给其他项目，构建时固定使用空的 PostCSS 插件列表，避免引入宿主的 rem 转换。
    css: { postcss: { plugins: [] } },
    build: {
      // 使用各版本内置的 JS 和 CSS 压缩器。Vite 5 使用 esbuild，Vite 8 使用 Oxc 和 Lightning CSS。
      minify: true,
      cssMinify: true,
      // 发布的库默认不生成源码映射，需要调试库产物时在此统一开启。
      sourcemap: false,
      outDir: 'dist',
      lib: {
        entry,
        formats: ['es' as const],
        // entryName 对应公开入口名，使主入口与 Cesium 子入口分别生成 index.js、cesium.js。
        fileName: (_format: string, entryName: string) => `${entryName}.js`,
      },
      ...bundler,
    },
  }
}
