import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

test('包元数据不携带宿主或本地文件依赖', () => {
  // metadata 是实际打包输入，避免安装参数误把整个宿主加入依赖。
  const metadata = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  assert.deepEqual(metadata.dependencies ?? {}, {});
  assert.deepEqual(Object.keys(metadata.peerDependencies), ['vue']);
  assert.equal(metadata.private, true);
});
// dom 在 Vue 加载前建立，使运行时使用可测试的 DOM。
const dom = new JSDOM('<html><body></body></html>');
for (const key of [
  'window',
  'document',
  'Element',
  'SVGElement',
  'Node',
  'HTMLElement',
])
  globalThis[key] = dom.window[key];
const { createApp, h, reactive, nextTick } = await import('vue');
const {
  ColorLegend,
  LegendPanel,
  formatLegendLabel,
  legendBackground,
  resolveLegends,
} = await import('../dist/index.js');

test('标签保留零值、空文本及分类标签，不内置产品名称', () => {
  assert.equal(formatLegendLabel({ value: 0 }, {}), 0);
  assert.equal(formatLegendLabel({ value: 1, textDescription: '' }, {}), '');
  assert.equal(
    formatLegendLabel({ value: 1, label: '小雨' }, { mode: 'middle' }),
    '小雨',
  );
  assert.equal(formatLegendLabel({}, {}), '');
});
test('渐变处理空表、单色、无颜色边界及方向', () => {
  assert.equal(legendBackground([]), 'transparent');
  assert.equal(legendBackground([{}, { color: 'red' }]), 'red');
  assert.equal(
    legendBackground([{}, { color: 'red' }, { color: 'blue' }], true),
    'linear-gradient(to right, red, blue)',
  );
  assert.equal(
    legendBackground([{ color: 'red' }, { color: 'blue' }]),
    'linear-gradient(to bottom, red, blue)',
  );
});
test('未知色表跳过，共用色表保留不同业务键且不修改输入', () => {
  const colors = Object.freeze({ cr: Object.freeze({ name: 'CR' }) });
  const result = resolveLegends(
    [
      { key: 'a', value: 'cr' },
      { key: 'b', value: 'cr' },
      { key: 'c', value: 'missing' },
    ],
    colors,
  );
  assert.deepEqual(
    result.map((item) => item.group),
    ['a', 'b'],
  );
  assert.equal(colors.cr.group, undefined);
});
test('色块点击和键盘只发事件，深层颜色更新及渐变切换立即生效', async () => {
  const state = reactive({
    gradient: false,
    cross: true,
    data: {
      name: 'CR',
      colorKey: 'cr',
      group: 'radar',
      list: [
        { color: 'red', value: 0 },
        { color: 'blue', value: 10, skipValue: true },
      ],
    },
  });
  const events = [];
  const host = document.createElement('div');
  const app = createApp({
    render: () =>
      h(ColorLegend, {
        data: state.data,
        cross: state.cross,
        gradient: state.gradient,
        showGradient: true,
        onToggle: (value) => events.push(value),
      }),
  });
  app.mount(host);
  try {
    host.querySelector('[role=button]').click();
    assert.deepEqual(events[0], {
      index: 0,
      checked: false,
      group: 'radar',
      colorKey: 'cr',
    });
    assert.equal(state.data.list[0].checked, undefined);
    assert.equal(host.querySelectorAll('.color-value').length, 1);
    state.data.list[0].checked = false;
    await nextTick();
    host.querySelector('[role=button]').dispatchEvent(
      new dom.window.KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
      }),
    );
    assert.equal(events[1].checked, true);
    state.data.list[0].color = 'green';
    state.gradient = true;
    state.cross = false;
    await nextTick();
    assert.match(
      host.querySelector('.canvas').style.background,
      /to bottom, green, blue/,
    );
    state.data.list = [];
    await nextTick();
    assert.equal(host.querySelector('.canvas').style.background, 'transparent');
  } finally {
    app.unmount();
  }
});
test('异步色表加载和受控显隐，关闭不修改色表', async () => {
  const state = reactive({ visible: true, colors: {} });
  const host = document.createElement('div');
  const app = createApp({
    render: () =>
      h(LegendPanel, {
        data: [{ key: 'radar', value: 'cr' }],
        colorData: state.colors,
        visible: state.visible,
        'onUpdate:visible': (visible) => {
          state.visible = visible;
        },
      }),
  });
  app.mount(host);
  try {
    assert.equal(host.querySelectorAll('.color-bar').length, 0);
    state.colors.cr = {
      name: 'CR',
      unit: '(dBZ)',
      list: [{ color: 'red', value: 0 }],
    };
    await nextTick();
    assert.match(host.textContent, /CR/);
    host.querySelector('button').click();
    await nextTick();
    assert.equal(host.querySelector('.legend-surface').style.display, 'none');
    assert.equal(state.colors.cr.list.length, 1);
  } finally {
    app.unmount();
  }
});


test('单条图例通过 v-model 更新，冻结输入和其他实例保持不变', async () => {
  // original 是只读输入，用于验证包不通过嵌套对象偷偷修改外部状态。
  const original = Object.freeze({ list: Object.freeze([Object.freeze({ color: 'red', value: 0 })]) });
  const state = reactive({ data: original });
  const host = document.createElement('div');
  const app = createApp({ render: () => h(ColorLegend, {
    data: state.data,
    'onUpdate:data': value => { state.data = value; },
  }) });
  app.mount(host);
  try {
    host.querySelector('[role=button]').click();
    await nextTick();
    assert.equal(state.data.list[0].checked, false);
    assert.equal(host.querySelector('[role=button]').getAttribute('aria-pressed'), 'false');
    host.querySelector('[role=button]').click();
    await nextTick();
    assert.equal(state.data.list[0].checked, true);
    assert.equal(original.list[0].checked, undefined);
  } finally { app.unmount(); }
});

test('面板透传状态更新和格式化，共享色表同步且不污染业务键，只读禁用交互', async () => {
  const state = reactive({ colors: { FR: { list: [{color: 'blue', value: 0}] } }, interactive: true });
  const changes = [];
  const host = document.createElement('div');
  const app = createApp({ render: () => h(LegendPanel, {
    data: [{key: 'a', value: 'FR'}, {key: 'b', value: 'FR'}],
    colorData: state.colors, interactive: state.interactive,
    formatLabel: stop => `数值:${stop.value}`,
    'onUpdate:colorData': value => { state.colors = value; },
    onToggle: value => changes.push(value),
  }) });
  app.mount(host);
  try {
    assert.match(host.textContent, /数值:0/);
    host.querySelector('[role=button]').click();
    await nextTick();
    assert.equal(changes.length, 1);
    assert.equal(changes[0].group, 'a');
    assert.equal(state.colors.FR.group, undefined);
    assert.equal(state.colors.FR.colorKey, undefined);
    assert.equal(state.colors.FR.list[0].checked, false);
    assert.equal(host.querySelectorAll('[aria-pressed=false]').length, 2);
    state.interactive = false;
    await nextTick();
    host.querySelector('.color-item').click();
    assert.equal(changes.length, 1);
    assert.equal(host.querySelectorAll('[role=button]').length, 0);
  } finally { app.unmount(); }
});

test('兼容名称是同一组件且不提供全局安装或宿主依赖', async () => {
  const exports = await import('../dist/index.js');
  assert.equal(exports.ColorBar, exports.ColorLegend);
  assert.equal(exports.ColorGroup, exports.LegendGroup);
  assert.equal(exports.ColorBar.install, undefined);
  assert.equal(exports.ColorGroup.install, undefined);
  const bundle = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(bundle, /useColourStore|vue-router|colorBatchChange|v-drag|data-drag|@\/store/);
});
