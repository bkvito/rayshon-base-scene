import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const distEntryUrl = new URL('../dist/index.js', import.meta.url)
const distParserUrl = new URL('../dist/parser.js', import.meta.url)
const distStyleUrl = new URL('../dist/style.css', import.meta.url)
const distTypesUrl = new URL('../dist/index.d.ts', import.meta.url)
const distParserTypesUrl = new URL('../dist/parser.d.ts', import.meta.url)
const pkgUrl = new URL('../package.json', import.meta.url)

test('包元数据与构建产物符合基础库交付约定', () => {
  const metadata = JSON.parse(readFileSync(pkgUrl, 'utf8'))
  assert.equal(metadata.name, '@rayshon/cesium-convection')
  assert.equal(metadata.exports['.'].import, './dist/index.js')
  assert.equal(metadata.exports['./parser'].import, './dist/parser.js')
  assert.equal(metadata.exports['./style.css'], './dist/style.css')
  assert.deepEqual(
    Object.keys(metadata.peerDependencies).sort(),
    ['cesium', 'rayshon-cesium-expander', 'vue'],
  )
  assert.equal(existsSync(distEntryUrl), true, '缺少 dist/index.js')
  assert.equal(existsSync(distParserUrl), true, '缺少 dist/parser.js')
  assert.equal(existsSync(distStyleUrl), true, '缺少 dist/style.css')
  assert.equal(existsSync(distTypesUrl), true, '缺少 dist/index.d.ts')
  assert.equal(existsSync(distParserTypesUrl), true, '缺少 dist/parser.d.ts')
  assert.ok(readFileSync(distStyleUrl, 'utf8').includes('rc-convection-card'))
})

test('主入口产物与类型声明完整导出面板组件与图层 Hook', () => {
  const entryCode = readFileSync(distEntryUrl, 'utf8')
  const entryTypes = readFileSync(distTypesUrl, 'utf8')
  for (const symbol of [
    'CesiumConvection',
    'useStormIdentifyLayer',
    'useStormTrackLayer',
    'useStormForecastLayer',
    'parseStormIdentifyData',
    'parseStormTraceData',
    'parseStormForecastData',
  ]) {
    assert.ok(entryCode.includes(symbol), `dist/index.js 缺少导出 ${symbol}`)
    assert.ok(entryTypes.includes(symbol), `dist/index.d.ts 缺少类型导出 ${symbol}`)
  }
})

const {
  buildStormIdentifyDetail,
  classifyStormType,
  filterStormIdentifyByTypes,
  getStormClassifyLabel,
  parseStormForecastData,
  parseStormIdentifyData,
  parseStormTraceData,
  splitTwinkleStorms,
} = await import(distParserUrl.href)

test('classifyStormType 按灾害优先级与组合规则分类', () => {
  assert.equal(classifyStormType({ THUNDERAcc: 0.7, HRAcc: 0.8 }), 'THUNDER')
  assert.equal(classifyStormType({ TVSAcc: 0.92, RGAcc: 0.8 }), 'TVS')
  assert.equal(classifyStormType({ RGAcc: 0.7, HAAcc: 0.8, HRAcc: 0.65 }), 'HRHARG')
  assert.equal(classifyStormType({ RGAcc: 0.7, HAAcc: 0.8 }), 'HARG')
  assert.equal(classifyStormType({ HAAcc: 0.75, HRAcc: 0.6 }), 'HRHA')
  assert.equal(classifyStormType({ HRAcc: 0.65 }), 'HR')
  assert.equal(classifyStormType({ HRAcc: 0.2 }), '')
})

test('parseStormIdentifyData、过滤与闪烁阈值拆分正确工作', () => {
  const raw = {
    40: {
      a: {
        HRAcc: 0.82,
        centroid: [[120.5, 30.0]],
        futureCentroid: [[120.6, 30.1], [120.7, 30.2]],
        area: 18.46,
        meanIntensity: 48.24,
        maxDbzBbox: 58.66,
        maxDbzIndex: [5.4],
        massHgt: 4.12,
        rainfallIntensity: 42.33,
      },
      b: {
        RGAcc: 0.65,
        centroid: [[120.8, 29.9]],
        futureCentroid: [[120.9, 29.95], [121.0, 30.0]],
        area: 12.1,
        meanIntensity: 44.0,
        maxDbzBbox: 51.2,
        maxDbzIndex: [4.2],
        massHgt: 3.5,
      },
      ignored: {
        HRAcc: 0.1,
        centroid: [[120.1, 29.5]],
        futureCentroid: [],
        maxDbzIndex: [],
      },
    },
  }

  const parsed = parseStormIdentifyData(raw)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].classify, 'HR')
  assert.equal(parsed[0].HR, 82)
  assert.equal(parsed[0].area, 18.5)
  assert.equal(getStormClassifyLabel(parsed[0].classify), '强降水')

  const onlyHr = filterStormIdentifyByTypes(parsed, ['HR'])
  assert.equal(onlyHr.length, 1)

  const { defaultData, twinkleData } = splitTwinkleStorms(parsed)
  assert.equal(twinkleData.length, 1)
  assert.equal(defaultData.length, 1)

  const details = buildStormIdentifyDetail(parsed[0])
  assert.equal(details.find((d) => d.key === 'classify')?.value, '强降水')
})

test('parseStormTraceData 与 parseStormForecastData 正确提取追踪轨迹与 1h/2h 预测', () => {
  const traceRaw = {
    s1: {
      classify: 'HR',
      TraceData: {
        t1: { centroid: [120.3, 29.9] },
        t2: { centroid: [120.5, 30.0] },
      },
    },
    s2: {
      classify: 'NM',
      TraceData: {
        t1: { centroid: [120.1, 29.8] },
        t2: { centroid: [120.2, 29.85] },
      },
    },
  }
  const paths = parseStormTraceData(traceRaw)
  assert.equal(paths.length, 1)
  assert.deepEqual(paths[0], [[120.3, 29.9], [120.5, 30.0]])

  const forecastRaw = {
    oneS: {
      f1: { HRAcc: 0.72, outline: [[120.4, 29.9], [120.6, 29.9], [120.6, 30.1]] },
    },
    twoS: {
      f2: { HAAcc: 0.8, outline: [[120.7, 30.0], [120.9, 30.0], [120.9, 30.2]] },
    },
  }
  const oneH = parseStormForecastData(forecastRaw, '00060')
  const twoH = parseStormForecastData(forecastRaw, '00120')
  assert.equal(oneH.length, 1)
  assert.equal(oneH[0].classify, 'HR')
  assert.equal(twoH.length, 1)
  assert.equal(twoH[0].classify, 'HA')
})
