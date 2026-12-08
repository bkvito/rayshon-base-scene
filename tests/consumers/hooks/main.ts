import { useColorMapLayer } from '@rayshon/base-hook/platform'
import { useLayerPrimitive } from '@rayshon/base-hook/rayshon-api'

// 暴露真实渲染入口给生产构建，使打包器保留并解析其运行时依赖。
Object.assign(window, { useColorMapLayer, useLayerPrimitive })
