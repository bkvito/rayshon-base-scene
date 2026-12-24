import { dts } from 'rollup-plugin-dts'

// 只合并业务方会引用的场景契约。Vue 与 Cesium 继续使用宿主提供的类型身份。
export default {
  input: 'src/types.ts',
  external: ['vue', 'cesium'],
  plugins: [dts({ respectExternal: true })],
  output: { file: 'dist/types.d.ts', format: 'es' },
}
