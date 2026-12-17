import { baseHookDoc } from './baseHookDocs'
import { otherPackagesDocs } from './otherPackagesDocs'
import type { ApiPackageDoc } from './types'

export const API_PACKAGES: ApiPackageDoc[] = [baseHookDoc, ...otherPackagesDocs]
