import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// dom 必须先于 Vue 创建，确保组件使用测试文档而非空的浏览器上下文。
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
const { BasemapSwitcher, defaultBasemaps } = await import('../dist/index.js');

test('七种换肤、受控回显、颜色恢复、禁用和自定义选项', async () => {
  // state 模拟宿主状态，故意不自动回写以验证组件没有越权维护选中态。
  const state = reactive({
    modelValue: 'windy',
    disabled: false,
    options: defaultBasemaps,
  });
  // events 保存宿主接收的换肤意图，updates 单独验证 v-model 事件契约。
  const events = [];
  const updates = [];
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(BasemapSwitcher, {
        ...state,
        onChange: (value) => events.push(value),
        'onUpdate:modelValue': (value) => updates.push(value),
      }),
  });
  app.mount(container);
  try {
    assert.equal(container.querySelectorAll('button, input').length, 7);
    assert.equal(container.querySelectorAll('input[type=checkbox]').length, 0);
    assert.equal(events.length, 0);
    for (const option of defaultBasemaps.filter(
      (item) => item.kind !== 'color',
    )) {
      container.querySelector(`button[aria-label="${option.label}"]`).click();
      assert.equal(events.at(-1), option.value);
    }
    await nextTick();
    assert.equal(
      container
        .querySelector('button[aria-label="水系图"]')
        .getAttribute('aria-pressed'),
      'true',
    );
    state.modelValue = '#abc';
    await nextTick();
    const colorInput = container.querySelector('input[type=color]');
    assert.equal(colorInput.value, '#aabbcc');
    assert.ok(colorInput.parentElement.classList.contains('is-active'));
    state.modelValue = 'satellite';
    await nextTick();
    colorInput.click();
    assert.equal(events.at(-1), '#aabbcc');
    colorInput.value = '#112233';
    colorInput.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    assert.equal(events.at(-1), '#112233');
    assert.deepEqual(updates, events);
    const count = events.length;
    state.disabled = true;
    await nextTick();
    for (const control of container.querySelectorAll('button, input')) {
      assert.equal(control.disabled, true);
      control.click();
    }
    assert.equal(events.length, count);
    state.disabled = false;
    state.options = [
      {
        value: 'custom',
        label: '自定义底图',
        thumbnail: 'custom.png',
        disabled: true,
      },
    ];
    await nextTick();
    assert.equal(container.querySelectorAll('button').length, 1);
    container.querySelector('button').click();
    assert.equal(events.length, count);
    state.options = [];
    await nextTick();
    assert.equal(container.querySelectorAll('button, input').length, 0);
  } finally {
    app.unmount();
    container.remove();
  }
});
