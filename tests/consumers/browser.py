"""在仓外生产构建上验证 UI 或双地图场景。"""

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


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
                else:
                    page.wait_for_function("""() => {
                      const maps = window.sceneViewers
                      return maps?.length === 2 && maps[0] && maps[0] !== maps[1] &&
                        maps.every(v => v.imageryLayers.length && v.scene.globe.tilesLoaded)
                    }""", timeout=90000)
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
