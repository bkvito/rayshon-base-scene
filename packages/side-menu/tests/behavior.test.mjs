import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// dom 提供真实按钮事件与布局计算接口，必须在 Vue 首次加载前初始化。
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

const { createApp, h, reactive, ref, nextTick } = await import('vue');
const {
  SideMenuDrawer,
  MenuQuickNav,
  MenuSectionList,
  MenuProductGrid,
  useSideMenu,
} = await import('../dist/index.js');

test('useSideMenu 从分区派生快捷导航，锚点联动展开且多实例隔离', async () => {
  const showIntelligent = ref(false);
  const scrolled = [];

  const first = useSideMenu({
    defaultActiveAnchor: 'OBS',
    getSections: () => [
      { key: '1', title: '实况立方体', anchorKey: 'OBS' },
      { key: '2', title: '预报立方体', anchorKey: 'FCST' },
      ...(showIntelligent.value
        ? [{ key: '5', title: '智能识别', anchorKey: 'INTELLIGENT' }]
        : []),
    ],
  });
  const second = useSideMenu({
    getSections: () => [{ key: '1', title: '实况立方体', anchorKey: 'OBS' }],
  });

  assert.deepEqual(
    first.navItems.value.map((item) => item.key),
    ['OBS', 'FCST'],
  );
  showIntelligent.value = true;
  assert.deepEqual(
    first.navItems.value.map((item) => item.key),
    ['OBS', 'FCST', 'INTELLIGENT'],
  );

  first.collapseSection('2');
  assert.equal(first.expandedKeys.value.includes('2'), false);
  await first.selectAnchor('FCST', {
    scrollTo: (key) => scrolled.push(key),
  });
  assert.equal(first.activeAnchor.value, 'FCST');
  assert.equal(first.expandedKeys.value.includes('2'), true);
  assert.deepEqual(scrolled, ['FCST']);

  // 再次点击当前激活锚点可取消激活
  await first.selectAnchor('FCST', {
    scrollTo: (key) => scrolled.push(key),
  });
  assert.equal(first.activeAnchor.value, '');
  assert.deepEqual(scrolled, ['FCST']);

  // 多实例互不污染
  first.toggleOpen(false);
  assert.equal(first.open.value, false);
  assert.equal(second.open.value, true);
});

test('SideMenuDrawer、MenuQuickNav、MenuSectionList 联动展开、收起、插槽与滚动定位', async () => {
  const sections = [
    {
      key: '1',
      title: '实况立方体',
      anchorKey: 'OBS',
      groups: [{ key: 'grid', title: '细网格产品' }],
    },
    {
      key: '2',
      title: '预报立方体',
      anchorKey: 'FCST',
      groups: [{ key: 'fcst01', title: '0-1小时超短临预报' }],
    },
  ];
  const state = reactive({
    open: true,
    activeAnchor: 'OBS',
    expandedKeys: ['1', '2'],
  });
  const events = [];
  const drawerRef = ref(null);
  const host = document.createElement('div');
  document.body.append(host);

  const app = createApp({
    render: () =>
      h(
        SideMenuDrawer,
        {
          ref: drawerRef,
          open: state.open,
          title: '华盛雷达',
          'onUpdate:open': (val) => {
            state.open = val;
          },
          onToggle: (val) => events.push(['toggle', val]),
        },
        {
          'rail-top': () =>
            h(MenuQuickNav, {
              items: [
                { key: 'OBS', label: '实况立方体' },
                { key: 'FCST', label: '预报立方体' },
                { key: 'DISABLED', label: '禁用项', disabled: true },
              ],
              activeKey: state.activeAnchor,
              'onUpdate:activeKey': (key) => {
                state.activeAnchor = key;
              },
              onSelect: (key) => events.push(['nav', key]),
            }),
          default: () =>
            h(
              MenuSectionList,
              {
                sections,
                expandedKeys: state.expandedKeys,
                'onUpdate:expandedKeys': (keys) => {
                  state.expandedKeys = keys;
                },
                onToggleSection: (key, expanded) =>
                  events.push(['section', key, expanded]),
              },
              {
                'group-extra': ({ group }) =>
                  group.key === 'grid'
                    ? h('span', { class: 'test-extra' }, '设置')
                    : null,
                'group-body': ({ group }) =>
                  h('div', { class: `body-${group.key}` }, group.title),
              },
            ),
        },
      ),
  });
  app.mount(host);

  try {
    assert.equal(host.querySelector('.test-extra')?.textContent, '设置');
    assert.equal(host.querySelector('.body-grid')?.textContent, '细网格产品');

    // 点击禁用导航项不触发事件
    host.querySelectorAll('.rsm-quick-nav__btn')[2].click();
    assert.equal(events.length, 0);

    // 点击预报立方体导航项
    host.querySelectorAll('.rsm-quick-nav__btn')[1].click();
    await nextTick();
    assert.equal(state.activeAnchor, 'FCST');
    assert.deepEqual(events.shift(), ['nav', 'FCST']);

    // 折叠第一个分区时使用 v-show 隐藏而非销毁 DOM
    host.querySelectorAll('.rsm-section__header')[0].click();
    await nextTick();
    assert.deepEqual(state.expandedKeys, ['2']);
    assert.deepEqual(events.shift(), ['section', '1', false]);
    const firstContent = host.querySelectorAll('.rsm-section__content')[0];
    assert.equal(firstContent.style.display, 'none');
    assert.ok(host.querySelector('.body-grid'));

    // 滚动定位到 FCST 分区
    const scrollWrap = drawerRef.value.getScrollContainer();
    const targetSection = host.querySelector('[data-menu-section="FCST"]');
    scrollWrap.getBoundingClientRect = () => ({ top: 100 });
    targetSection.getBoundingClientRect = () => ({ top: 420 });
    const found = drawerRef.value.scrollToSection('FCST');
    assert.equal(found, true);
    assert.equal(scrollWrap.scrollTop, 320);
    assert.equal(drawerRef.value.scrollToSection('MISSING'), false);

    // 抽屉收起按钮
    host.querySelector('.rsm-toggle').click();
    await nextTick();
    assert.equal(state.open, false);
    assert.equal(
      host.firstElementChild.classList.contains('rsm-drawer--folded'),
      true,
    );
    assert.deepEqual(events.shift(), ['toggle', false]);
  } finally {
    app.unmount();
    host.remove();
  }
});

test('MenuProductGrid 支持单选取消、多选、禁用项与角标展示', async () => {
  const items = [
    { key: 'CR', label: '回波强度' },
    { key: 'VIS', label: '能见度1', badge: 'new' },
    { key: 'DIV', label: '散度', disabled: true },
  ];
  const singleState = reactive({ value: '' });
  const multiState = reactive({ value: ['CR'] });
  const selects = [];
  const host = document.createElement('div');
  document.body.append(host);

  const app = createApp({
    render: () =>
      h('div', [
        h(MenuProductGrid, {
          items,
          modelValue: singleState.value,
          'onUpdate:modelValue': (val) => {
            singleState.value = val;
          },
          onSelect: (key, _item, selected) => selects.push([key, selected]),
        }),
        h(MenuProductGrid, {
          items,
          multiple: true,
          modelValue: multiState.value,
          'onUpdate:modelValue': (val) => {
            multiState.value = val;
          },
        }),
      ]),
  });
  app.mount(host);

  try {
    const grids = host.querySelectorAll('.rsm-product-grid');
    const singleBtns = grids[0].querySelectorAll('button');
    const multiBtns = grids[1].querySelectorAll('button');

    assert.equal(
      singleBtns[1].querySelector('.rsm-product-btn__badge')?.textContent,
      'new',
    );

    // 单选选中与再次点击取消
    singleBtns[0].click();
    await nextTick();
    assert.equal(singleState.value, 'CR');
    assert.deepEqual(selects.shift(), ['CR', true]);

    singleBtns[0].click();
    await nextTick();
    assert.equal(singleState.value, '');
    assert.deepEqual(selects.shift(), ['CR', false]);

    // 禁用按钮忽略点击
    singleBtns[2].click();
    await nextTick();
    assert.equal(singleState.value, '');
    assert.equal(selects.length, 0);

    // 多选切换
    multiBtns[1].click();
    await nextTick();
    assert.deepEqual(multiState.value, ['CR', 'VIS']);
    multiBtns[0].click();
    await nextTick();
    assert.deepEqual(multiState.value, ['VIS']);
  } finally {
    app.unmount();
    host.remove();
  }
});
