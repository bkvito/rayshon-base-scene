"""启动本包 Vite 后运行：python tests/layout.browser.py [URL]。"""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 900, "height": 700})
    page.goto(sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5197/demo.html")
    page.wait_for_load_state("networkidle")
    page.evaluate("""async () => {
      const {createApp, h} = await import(performance.getEntriesByType('resource').find(entry => entry.name.includes('/deps/vue.js?')).name);
      const {ColorLegend} = await import('/src/index.ts');
      for (const [id, cross, count, position] of [
        ['dense-right', true, 64, 'right'], ['dense-left', true, 64, 'left'],
        ['dense-center', true, 64, 'center'], ['sparse', true, 8, 'right'],
        ['vertical', false, 64, 'right']
      ]) {
        const host = document.createElement('div'); host.id = id;
        host.style.cssText = 'width:400px;background:#214578;padding:10px;margin:10px';
        document.body.append(host);
        createApp({render: () => h(ColorLegend, {cross, position, fontColor:'white', data: {
          name:'CR', unit:'(dBZ)', list:Array.from({length:count},(_,i)=>({
            color:`hsl(${i*360/count},100%,50%)`,value:i,skipValue:i%8!==0
          }))
        }})}).mount(host);
      }
    }""")
    page.wait_for_load_state("networkidle")
    for name, expected in [('dense-right',12),('dense-left',12),('dense-center',12),('sparse',14),('vertical',4)]:
        block = page.locator(f'#{name} .color-block').first
        height = block.evaluate('(el) => el.getBoundingClientRect().height')
        print(name, height)
        assert abs(height - expected) < 0.1, (name, height, expected)
    # 横向密集色表的刻度必须完整位于色条外，避免修复高度后仍被旧绝对定位覆盖。
    for name in ['dense-right', 'dense-left']:
        block = page.locator(f'#{name} .color-block').first.bounding_box()
        label = page.locator(f'#{name} .color-value').first.bounding_box()
        if name.endswith('right'):
            assert label['y'] >= block['y'] + block['height']
        else:
            assert label['y'] + label['height'] <= block['y']
    if len(sys.argv) > 2:
        page.locator("#dense-right").screenshot(path=sys.argv[2])
    browser.close()
