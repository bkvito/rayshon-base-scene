import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// dom 提供真实按钮事件所需的浏览器接口，必须在 Vue 首次加载前初始化。
const dom = new JSDOM('<!doctype html><html><body></body></html>');
for (const key of [
  'window',
  'document',
  'Element',
  'SVGElement',
  'Node',
  'HTMLElement',
]) {
  globalThis[key] = dom.window[key];
}
const { createApp, h, reactive, nextTick } = await import('vue');
const { SelectedLayersPanel, useSelectedLayers, formatLayerTime } =
  await import('../dist/index.js');

test('时间范围、无效日期、零时间戳和本地时刻', () => {
  assert.equal(formatLayerTime({ date: 'invalid' }), '--:--');
  assert.equal(formatLayerTime({}), '--:--');
  assert.equal(
    formatLayerTime({ date: 'invalid', timeRange: '12:00–13:00' }),
    '12:00–13:00',
  );
  assert.equal(
    formatLayerTime({ date: new Date(2026, 10, 10, 13, 5) }),
    '13:05',
  );
  assert.notEqual(formatLayerTime({ date: 0 }), '--:--');
});

test('状态替换仍响应；开关、删除、清空由宿主执行，清空包含隐藏项', () => {
  const state = reactive({
    items: { a: { checked: true }, hidden: { display: false } },
  });
  const actions = useSelectedLayers({
    getItems: () => state.items,
    update: (key, patch) => Object.assign(state.items[key], patch),
    remove: (key) => {
      delete state.items[key];
    },
  });
  actions.toggle('a');
  assert.equal(state.items.a.checked, false);
  actions.toggle('missing');
  actions.remove('missing');
  state.items = { b: { checked: true }, hidden: { display: false } };
  assert.equal(actions.items.value.b.checked, true);
  actions.remove('b');
  assert.deepEqual(Object.keys(state.items), ['hidden']);
  actions.clear();
  assert.deepEqual(state.items, {});
});

test('不同适配器实例互不污染', () => {
  const first = reactive({ a: { checked: true } });
  const second = reactive({ a: { checked: true } });
  const bind = (items) =>
    useSelectedLayers({
      getItems: () => items,
      update: (key, patch) => Object.assign(items[key], patch),
      remove: (key) => {
        delete items[key];
      },
    });
  bind(first).clear();
  assert.equal(bind(second).items.value.a.checked, true);
});

test('打包组件真实点击发出事件、隐藏过滤、受控更新、关闭不清空及空态', async () => {
  const items = reactive({
    radar: {
      label: '组合回波',
      group: '天气雷达',
      checked: true,
      timeRange: '12:00–13:00',
    },
    hidden: { label: '隐藏项', display: false },
  });
  const state = reactive({ visible: true });
  const events = [];
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(SelectedLayersPanel, {
        items,
        visible: state.visible,
        onToggle: (key) => events.push(['toggle', key]),
        onRemove: (key) => events.push(['remove', key]),
        onClear: () => events.push(['clear']),
        onClose: () => events.push(['close']),
        'onUpdate:visible': (value) => {
          state.visible = value;
        },
      }),
  });
  app.mount(host);
  try {
    assert.equal(host.querySelectorAll('li').length, 1);
    assert.match(host.textContent, /12:00–13:00/);
    host.querySelector('[aria-label="隐藏组合回波"]').click();
    assert.equal(items.radar.checked, true);
    assert.deepEqual(events.shift(), ['toggle', 'radar']);
    items.radar.checked = false;
    await nextTick();
    assert.equal(
      host
        .querySelector('[aria-label="显示组合回波"]')
        .getAttribute('aria-pressed'),
      'false',
    );
    host.querySelector('[aria-label="删除组合回波"]').click();
    assert.deepEqual(events.shift(), ['remove', 'radar']);
    host.querySelector('[aria-label="清空图层"]').click();
    assert.deepEqual(events.shift(), ['clear']);
    host.querySelector('[aria-label="关闭面板"]').click();
    await nextTick();
    assert.equal(host.firstElementChild.style.display, 'none');
    assert.equal(Object.keys(items).length, 2);
    assert.deepEqual(events.shift(), ['close']);
    delete items.radar;
    state.visible = true;
    await nextTick();
    assert.match(host.textContent, /当前无选择的产品/);
  } finally {
    app.unmount();
    host.remove();
  }
});
