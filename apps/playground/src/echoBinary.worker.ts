import converter from 'rayshon-binary2json'
import { attachBinaryWorker, type BinaryConverter } from '@rayshon/base-hook/worker'

const binaryConverter = ((converter as any)?.default ?? converter) as BinaryConverter

attachBinaryWorker(self as any, {
  converter: binaryConverter,
})
