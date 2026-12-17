import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const distEntryUrl = new URL('../dist/index.js', import.meta.url)
const distAdapterUrl = new URL('../dist/adapter.js', import.meta.url)
const distStyleUrl = new URL('../dist/style.css', import.meta.url)
const distTypesUrl = new URL('../dist/index.d.ts', import.meta.url)
const distAdapterTypesUrl = new URL('../dist/adapter.d.ts', import.meta.url)
const pkgUrl = new URL('../package.json', import.meta.url)

test('包元数据与构建产物符合基础库交付约定', () => {
  const metadata = JSON.parse(readFileSync(pkgUrl, 'utf8'))
  assert.equal(metadata.name, '@rayshon/cesium-isosurface')
  assert.equal(metadata.exports['.'].import, './dist/index.js')
  assert.equal(metadata.exports['.'].types, './dist/index.d.ts')
  assert.equal(metadata.exports['./adapter'].import, './dist/adapter.js')
  assert.equal(metadata.exports['./adapter'].types, './dist/adapter.d.ts')
  assert.equal(metadata.exports['./style.css'], './dist/style.css')
  assert.deepEqual(Object.keys(metadata.peerDependencies).sort(), ['cesium', 'three', 'vue'])
  assert.equal(existsSync(distEntryUrl), true, '缺少 dist/index.js')
  assert.equal(existsSync(distAdapterUrl), true, '缺少 dist/adapter.js')
  assert.equal(existsSync(distStyleUrl), true, '缺少 dist/style.css')
  assert.equal(existsSync(distTypesUrl), true, '缺少 dist/index.d.ts')
  assert.equal(existsSync(distAdapterTypesUrl), true, '缺少 dist/adapter.d.ts')
  const cssContent = readFileSync(distStyleUrl, 'utf8')
  assert.ok(cssContent.length > 0, 'dist/style.css 应聚合底层面板样式')
})

test('主入口产物与声明完整暴露封装组件与底层组件', () => {
  const entryCode = readFileSync(distEntryUrl, 'utf8')
  const entryTypes = readFileSync(distTypesUrl, 'utf8')
  for (const symbol of [
    'CesiumIsosurface',
    'CesiumPureIsosurface',
    'IsosurfacePanel',
    'PureIsosurfacePanel',
    'createProductUrlResolver',
    'createTimelineController',
  ]) {
    assert.ok(entryCode.includes(symbol), `dist/index.js 缺少导出 ${symbol}`)
    assert.ok(entryTypes.includes(symbol), `dist/index.d.ts 缺少类型导出 ${symbol}`)
  }
})

const {
  createProductUrlResolver,
  createTimelineController,
  formatCompactDateParts,
  getNearestIntervalTime,
  normalizeIsosurfaceTime,
} = await import(distAdapterUrl.href)

test('时间归一化与按步长向下取整正确处理多种输入', () => {
  const input = new Date(2026, 11, 17, 14, 29, 45, 500)
  const aligned6 = getNearestIntervalTime(input, 6)
  assert.equal(aligned6.getHours(), 14)
  assert.equal(aligned6.getMinutes(), 24)
  assert.equal(aligned6.getSeconds(), 0)
  assert.equal(aligned6.getMilliseconds(), 0)

  const aligned10 = getNearestIntervalTime({ toDate: () => input }, 10)
  assert.equal(aligned10.getMinutes(), 20)

  const normalized = normalizeIsosurfaceTime(input)
  assert.equal(normalized.getTime(), input.getTime())
  assert.notEqual(normalized, input)

  const parts = formatCompactDateParts(aligned6)
  assert.equal(parts.YYYYMMDD, '20261217')
  assert.equal(parts.YYYYMMDDHHmm, '202612171424')
})

test('createTimelineController 兼容 TimelineEngine 风格与标准控制器', () => {
  let playing = false
  const engineLike = {
    isPlaying: () => playing,
    play: () => { playing = true },
    pause: () => { playing = false },
  }
  const adapted = createTimelineController(engineLike)
  assert.equal(adapted.isPlaying(), false)
  adapted.resume()
  assert.equal(adapted.isPlaying(), true)
  adapted.pause()
  assert.equal(adapted.isPlaying(), false)

  let customPlaying = true
  const direct = createTimelineController({
    isPlaying: () => customPlaying,
    pause: () => { customPlaying = false },
    resume: () => { customPlaying = true },
  })
  assert.equal(direct.isPlaying(), true)
  direct.pause()
  assert.equal(direct.isPlaying(), false)
})

test('createProductUrlResolver 优先使用命中时次，未命中时按 6 分钟兜底并拼接 baseUrl', () => {
  const activeTimes = [new Date(2026, 11, 17, 14, 18, 0)]
  const resolver = createProductUrlResolver({
    baseUrl: 'https://radar.example.com/data/',
    getActiveTimes: () => activeTimes,
    matchTime: (time, list) => (time.getMinutes() === 20 ? list[0] : null),
    buildPath: (target) => {
      const { YYYYMMDD, YYYYMMDDHHmm } = formatCompactDateParts(target)
      return `/RadarProducts/FuseData/${YYYYMMDD}/${YYYYMMDDHHmm}00_FR.dat`
    },
  })

  const matchedUrl = resolver(new Date(2026, 11, 17, 14, 20, 0))
  assert.equal(
    matchedUrl,
    'https://radar.example.com/data/RadarProducts/FuseData/20261217/20261217141800_FR.dat',
  )

  const fallbackUrl = resolver(new Date(2026, 11, 17, 14, 29, 30))
  assert.equal(
    fallbackUrl,
    'https://radar.example.com/data/RadarProducts/FuseData/20261217/20261217142400_FR.dat',
  )
})
