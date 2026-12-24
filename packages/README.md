# Packages 依赖关系与选型说明

本目录包含 `@rayshon/*` 系列 14 个独立能力包。

## 核心依赖关系

```mermaid
flowchart BT
    E["cesium + rayshon-cesium-expander"]
    V["@rayshon/viewer\n无 UI 地图底座"]
    UI["toolbar / timeline / color-legend / ...\n地图工具与 UI 控件"]
    M["@rayshon/map\n带完整 UI 的地图容器（RayshonMap）"]
    H["@rayshon/hooks\n数据加载 / Worker / 气象图层 Hook"]
    P["convection / isosurface / curtain\n气象三维产品与卷帘对比"]
    APP["业务应用（宿主）"]

    E --> V
    E --> H
    E --> P
    V --> M
    UI --> M
    M --> APP
    V -. "或单独使用" .-> APP
    H --> APP
    P --> APP
```

> **关键边界**：
> - `@rayshon/viewer` → `@rayshon/map` 是**纵向包含关系**（裸画布底座 → 聚合工具栏、底图切换、图例、时间轴的完整地图容器 `RayshonMap`）。
> - `@rayshon/hooks` 与 `@rayshon/map` **互不依赖**，属于横向正交的数据/图层逻辑层；宿主无论使用 `@rayshon/map` 还是 `@rayshon/viewer`，都可以将 `viewer` 实例传给 `@rayshon/hooks` 挂载业务图层。

## 快速选型

| 使用场景 | 推荐安装 |
| :--- | :--- |
| 开箱即用的完整地图界面（含底图、工具栏、时间轴、图例） | `@rayshon/map`（导出 `<RayshonMap>`） |
| 只要纯净无 UI 的 Cesium Viewer 底座，自行拼装界面 | `@rayshon/viewer`（导出 `<RayshonViewer>` / `useRayshonViewer`） |
| 挂载雷达回波、风场、图标、视口 LOD 与 Worker 解码 | `@rayshon/hooks`（搭配 `@rayshon/map` 或 `@rayshon/viewer`） |
| 仅在原生 Cesium / 纯 Vue 项目中按需复用单个控件 | 单独安装对应的工具包或 UI 包 |

## 包清单

### 底座与容器
| 目录 | 包名 | 说明 |
| :--- | :--- | :--- |
| `viewer` | `@rayshon/viewer` | 无业务 UI 的独立 Cesium Viewer Hook 与底座组件 |
| `map` | `@rayshon/map` | 集成 Viewer、底图切换、工具栏、图例、时间轴的 `<RayshonMap>` 容器组件 |
| `hooks` | `@rayshon/hooks` | 无 UI 的数据加载、Worker 解码、视口 LOD 与气象图层组合式 Hooks |

### 地图交互工具（依赖 Cesium）
| 目录 | 包名 | 说明 |
| :--- | :--- | :--- |
| `map-switcher` | `@rayshon/map-switcher` | 底图与地形切换控制器及面板组件 |
| `pick` | `@rayshon/pick` | 地图点击/悬停拾取与信息浮窗 |
| `draw` | `@rayshon/draw` | 地图点/线/面/测距标绘工具 |
| `curtain` | `@rayshon/curtain` | Cesium 左右卷帘对比组件 |
| `toolbar` | `@rayshon/toolbar` | 聚合底图、拾取、标绘、复位、全屏的地图工具栏 |

### 通用 UI 组件（不依赖 Cesium）
| 目录 | 包名 | 说明 |
| :--- | :--- | :--- |
| `timeline` | `@rayshon/timeline` | 独立 Vue 3 时间轴组件 |
| `color-legend` | `@rayshon/color-legend` | 色标与图例面板组件 |
| `selected-layers` | `@rayshon/selected-layers` | 已选图层管理面板组件 |
| `side-menu` | `@rayshon/side-menu` | 侧边产品菜单抽屉组件 |

### 气象专项产品（依赖 Cesium）
| 目录 | 包名 | 说明 |
| :--- | :--- | :--- |
| `convection` | `@rayshon/convection` | 强对流识别、追踪与未来 1h/2h 预测组件及解析器 |
| `isosurface` | `@rayshon/isosurface` | 三维等值面与体渲染面板组件及数据适配器 |
