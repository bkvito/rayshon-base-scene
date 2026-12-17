export type ApiKind = 'Component' | 'Hook' | 'Util' | 'Class'
export type ApiEnv = 'pure' | 'cesium'
export type ApiDemoType =
  | 'async'
  | 'task-queue'
  | 'forecast'
  | 'update-data'
  | 'loader'
  | 'worker'
  | 'legend'
  | 'sample'
  | 'format-time'
  | 'jump-comp'
  | 'cesium'
  | 'none'

export interface ApiParamDoc {
  name: string
  type: string
  required?: boolean
  defaultValue?: string
  desc: string
}

export interface ApiReturnDoc {
  name: string
  type: string
  desc: string
}

export interface ApiEventDoc {
  name: string
  payload: string
  desc: string
}

export interface ApiSlotDoc {
  name: string
  payload: string
  desc: string
}

export interface ApiItemDoc {
  id: string
  name: string
  kind: ApiKind
  entry: string
  env: ApiEnv
  styleImport?: string
  summary: string
  signature: string
  props?: ApiParamDoc[]
  events?: ApiEventDoc[]
  slots?: ApiSlotDoc[]
  params?: ApiParamDoc[]
  returns?: ApiReturnDoc[]
  types?: string
  notes?: string[]
  demo?: ApiDemoType
  code: string
}

export interface ApiSubpathDoc {
  subpath: string
  desc: string
}

export interface ApiPackageDoc {
  id: string
  name: string
  version: string
  deps: string
  summary: string
  exportsList: ApiSubpathDoc[]
  items: ApiItemDoc[]
}
