declare module 'rayshon-cesium-expander' {
  export const BoxArea: unknown
  export const newTrigger: unknown
  const expander: Record<string, unknown>
  export default expander
}

declare module 'rayshon-binary2json' {
  import type { BinaryConverter } from '@rayshon/hooks/worker'
  const converter: BinaryConverter & { default?: BinaryConverter }
  export default converter
}
