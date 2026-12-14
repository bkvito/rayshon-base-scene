"""在仓外生产构建上验证 UI 或双地图场景。"""

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


def check_panels(host, scene):
    # 用用户可操作的按钮定位面板，使 CSS 类名调整后仍测试相同的公开行为。
    theme = "rgb(24, 45, 69)"
    def button(name):
        return host.get_by_role("button", name=name, exact=True)

    button("地图").click()
    basemap = host.get_by_role("group", name="地图换肤").locator("..")
    expect(basemap).to_have_css("background-color", theme if scene else "rgba(8, 30, 69, 0.95)")
    expect(basemap).to_have_css("bottom", "140px" if scene else "50px")
    if scene:
        expect(basemap).to_have_css("max-width", "100%")
        assert basemap.bounding_box()["width"] >= 525
    else:
        expect(basemap).to_have_css("width", "525px")
    button("地图").click()
    button("测距").click()
    ranging = button("绘制").locator("..")
    expect(ranging).to_have_css("background-color", theme if scene else "rgba(8, 30, 69, 0.85)")
    expect(ranging).to_have_css("bottom", "140px" if scene else "50px")
    button("测距").click()
    button("画笔").click()
    expect(host.get_by_role("group", name="绘制工具")).to_have_css(
        "background-color", theme if scene else "rgba(8, 30, 69, 0.95)")
    host.get_by_role("button", name="退出", exact=True).click()
    button("选择时间").click()
    expect(host.get_by_role("dialog", name="日期时间选择")).to_have_css(
        "background-color", theme if scene else "rgba(8, 30, 69, 0.95)")
    button("关闭日期选择").click()
    button("播放速度").click()
    speed = host.get_by_role("group", name="播放速度选项")
    expect(speed).to_have_css("background-color", theme if scene else "rgba(8, 30, 69, 0.65)")
    speed.get_by_role("button").first.click()
    header = button("关闭面板").locator("..")
    if scene:
        expect(header).to_have_css("background-image", "none")
        expect(header).to_have_css("background-color", "rgba(0, 0, 0, 0)")
    else:
        assert "linear-gradient" in header.evaluate("el => getComputedStyle(el).backgroundImage")


def check_curtain(page, box):
    slider = page.get_by_role("slider", name="卷帘位置")
    expect(slider).to_have_attribute("aria-valuenow", "50")

    def expect_tile(color):
        # 画布宽度的六成处起初在右侧，拖动后落在左侧。渲染帧结束时取样，避免读到 WebGL 清屏后的像素。
        page.wait_for_function("""color => new Promise(resolve => {
          const { scene, canvas } = nativeViewer
          const detach = scene.postRender.addEventListener(() => {
            detach()
            const sample = document.createElement('canvas').getContext('2d')
            sample.drawImage(canvas, Math.floor(canvas.width * 0.6), Math.floor(canvas.height / 2),
                             1, 1, 0, 0, 1, 1)
            const [red, green, blue] = sample.getImageData(0, 0, 1, 1).data
            // 保留着色后亮度的浮动空间，用主色分量判断当前像素属于哪层。
            resolve(color === 'blue' ? blue > 2 * Math.max(red, green) : red > 2 * Math.max(blue, green))
          })
          scene.requestRender()
        })""", arg=color)

    expect_tile("blue")
    y = box["y"] + box["height"] / 2
    page.mouse.move(box["x"] + box["width"] / 2, y)
    page.mouse.down()
    page.mouse.move(box["x"] + box["width"] * 0.75, y, steps=5)
    page.mouse.up()
    expect(slider).to_have_attribute("aria-valuenow", "75")
    expect_tile("red")
    slider.press("ArrowLeft")
    expect(slider).to_have_attribute("aria-valuenow", "74")
    # 此时取样点在左侧。把左屏切到右屏同一影像，验证旧的双图层传参也支持新版选择栏。
    left = page.get_by_role("combobox", name="左屏产品")
    right = page.get_by_role("combobox", name="右屏产品")
    expect(left).to_have_value("left")
    expect(right).to_have_value("right")
    left.select_option("right")
    expect(right).to_have_value("right")
    expect_tile("blue")
    assert page.evaluate("""() => !nativeViewer.imageryLayers.get(0).show &&
        nativeViewer.imageryLayers.get(1).splitDirection === 0""")
    page.get_by_role("button", name="关闭卷帘").click()
    expect(slider).to_have_count(0)
    assert page.evaluate("""() => nativeViewer.scene.splitPosition === 0.25 &&
        nativeViewer.imageryLayers.length === 2 &&
        [0, 1].every(i => nativeViewer.imageryLayers.get(i).show &&
                          nativeViewer.imageryLayers.get(i).splitDirection === 0)""")
    print("卷帘验收通过：拖动、键盘微调和同图对比生效，关闭后恢复图层显隐、方向和分割位置。")


def check_native(page):
    canvas = page.locator("#native-map canvas").first
    expect(canvas).to_be_visible()
    box = canvas.bounding_box()
    check_curtain(page, box)
    # 从画布中心向右拖动一小段，两个端点均落在可见椭球内，避免将未命中地球误判为绘制失败。
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    expect(page.get_by_role("status").filter(has_text="经度")).to_be_visible()
    page.get_by_role("button", name="矩形", exact=True).click()
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 50, y + 35, steps=5)
    page.mouse.up()
    page.wait_for_function("() => nativeViewer.entities.values.length === 2")
    page.get_by_role("button", name="卸载原生工具").click()
    page.wait_for_function("""() => nativeViewer.entities.values.length === 1 &&
        !!nativeViewer.entities.getById('host-overlay') && nativeViewer.scene.screenSpaceCameraController.enableInputs""")
    page.mouse.move(x, y)
    expect(page.get_by_role("status").filter(has_text="经度")).to_have_count(0)
    print("Native Cesium: picked coordinates, drew an entity, removed tools, retained host overlay.")


def check_scene_toolbar(page):
    host = page.locator('[data-map="0"]')
    toggle = page.get_by_role("button", name="切换第一张工具栏")
    expect(host.get_by_role("group", name="地图工具栏")).to_have_count(0)
    page.wait_for_function("() => hasTestTerrain() && sceneViewers[0].imageryLayers.length === 1")
    page.evaluate("""() => {
      window.firstBase = sceneViewers[0].imageryLayers.get(0)
      window.firstTerrain = sceneViewers[0].terrainProvider
    }""")
    for _ in range(2):
        toggle.click()
        expect(host.get_by_role("group", name="地图工具栏")).to_be_visible()
        toggle.click()
        expect(host.get_by_role("group", name="地图工具栏")).to_have_count(0)
    assert page.evaluate("""() => sceneViewers[0].imageryLayers.get(0) === firstBase &&
                                 sceneViewers[0].terrainProvider === firstTerrain""")
    toggle.click()
    check_panels(host, scene=True)
    host.get_by_role("button", name="地图", exact=True).click()
    terrain = host.get_by_role("button", name="三维地形")
    terrain.click()
    page.wait_for_function("() => !hasTestTerrain()")
    terrain.click()
    page.wait_for_function("() => hasTestTerrain() && sceneViewers[0].scene.globe.tilesLoaded")
    host.locator('input[type="color"]').click()
    page.keyboard.press("Escape")
    page.wait_for_function("() => sceneViewers[0].imageryLayers.length === 0")
    page.get_by_role("button", name="替换第一张工具栏").click()
    expect(host.get_by_role("group", name="地图工具栏")).to_have_count(0)
    host.get_by_role("button", name="自定义工具栏切换本地底图").click()
    page.wait_for_function("() => sceneViewers[0].imageryLayers.length === 1 && hasTestTerrain()")


def smoke(case, directory):
    resources = set()

    class Handler(SimpleHTTPRequestHandler):
        def log_request(self, code="-", size="-"):
            # Worker 的子请求可能绕开页面监听，静态服务器可观察实际成功的资源请求。
            if code == 200:
                resources.add(self.path.split("?")[0])

        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=directory)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                # CI 和无独显主机统一走 Chromium 软件 WebGL2，仍执行实际 Cesium 着色器和渲染帧。
                browser = playwright.chromium.launch(args=[
                    "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                ])
                page = browser.new_page(viewport={"width": 1200, "height": 700})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.on("console", lambda message: print(message.text[:900]) if message.type == "error" else None)
                page.goto(f"http://127.0.0.1:{server.server_port}/", wait_until="networkidle", timeout=90000)
                if case == "ui":
                    page.get_by_role("button", name="还原", exact=True).click()
                    expect(page.locator("output")).to_have_text("restoreView")
                    check_panels(page, scene=False)
                elif case == "native":
                    check_native(page)
                else:
                    page.wait_for_function("""() => {
                      const maps = window.sceneViewers
                      return maps?.length === 2 && maps[0] && maps[0] !== maps[1] &&
                        maps.every(v => v.imageryLayers.length && v.scene.globe.tilesLoaded)
                    }""", timeout=90000)
                    check_scene_toolbar(page)
                    assert "/terrain/layer.json" in resources and any(url.endswith(".terrain") for url in resources), resources
                    page.get_by_role("button", name="卸载第一张地图").click()
                    page.wait_for_function("() => sceneViewers[0].isDestroyed() && !sceneViewers[1].isDestroyed()")
                    # 在第二张地图请求一次相机移动，并在下一帧读取高度，验证卸载后的交互和渲染。
                    moved = page.evaluate("""() => new Promise(resolve => {
                      const viewer = sceneViewers[1]
                      const height = viewer.camera.positionCartographic.height
                      const detach = viewer.scene.postRender.addEventListener(() => {
                        detach()
                        resolve(viewer.camera.positionCartographic.height < height)
                      })
                      viewer.camera.zoomIn(500000)
                      viewer.scene.requestRender()
                    })""")
                    assert moved, "第二张地图未完成相机移动"
                    tiles = [url for url in resources if "/NaturalEarthII/" in url and url.endswith(".jpg")]
                    workers = [url for url in resources if "/Workers/" in url and url.endswith(".js")]
                    assert len(tiles) > 1 and workers, f"静态资源不足: {tiles}, {workers}"
                    print(f"Distinct viewers, first destroyed, second rendered. Tiles={len(tiles)}, workers={len(workers)}")
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    smoke(sys.argv[1], Path(sys.argv[2]))
