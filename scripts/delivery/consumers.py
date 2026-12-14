"""按宿主能力在独立目录中消费候选归档。"""

import json
import shutil
import struct
import sys
import tarfile
from pathlib import Path


CASES = {
    "ui": ("toolbar", "map-switcher", "pick", "draw", "timeline", "color-batch", "selected-layers", "side-menu"),
    "scene": ("base-scene",),
    "native": ("pick", "draw", "cesium-curtain"),
    "hooks": ("base-hook",),
}


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def install(case, directory, source, archives, pnpm, run, label, incompatible_cesium=None):
    directory.mkdir()
    fixtures = source / "tests/consumers"
    shutil.copyfile(fixtures / case / "main.ts", directory / "main.ts")
    # 从此次冻结安装读取构建工具版本，避免样例随注册表的 latest 漂移。
    modules = source / "apps/playground/node_modules"
    external = ["vue", "vite", "typescript"]
    if case != "ui":
        external.append("cesium")
    if case in ("scene", "hooks"):
        external.append("rayshon-cesium-expander")
    dependencies = {
        name: json.loads((modules / name / "package.json").read_bytes())["version"]
        for name in external
    }
    if case in ("scene", "hooks"):
        dependencies.update({"rxjs": "7.8.2", "simplify-js": "1.2.4"})
    if incompatible_cesium:
        dependencies["cesium"] = incompatible_cesium
    for name in CASES[case]:
        dependencies["@rayshon/" + name] = "file:" + archives[name].as_posix()
    write_json(directory / "package.json", {
        "name": "consumer-" + case, "private": True, "type": "module",
        "packageManager": json.loads((source / "package.json").read_bytes())["packageManager"],
        "dependencies": dependencies,
    })
    # UI 模式必须真正缺少地图引擎。独立工作区禁用自动补 peer，严格检查实际提供的版本。
    settings = "packages: []\nautoInstallPeers: false\nstrictPeerDependencies: true\n"
    if case == "ui":
        # toolbar 清单中的传递依赖已改写为具体版本，在仓外用同批归档供应这三个包。
        overrides = {"@rayshon/" + name: dependencies["@rayshon/" + name] for name in ("map-switcher", "pick", "draw")}
        settings += "overrides: " + json.dumps(overrides) + "\n"
    (directory / "pnpm-workspace.yaml").write_text(settings, encoding="utf-8")
    command = [*pnpm, "install", "--no-frozen-lockfile", "--prefer-offline"]
    if incompatible_cesium:
        run(label + "-install", command, directory, expected_error=(
            "ERR_PNPM_PEER_DEP_ISSUES", "unmet peer cesium", incompatible_cesium,
            "1.140.0", "@rayshon/base-scene@",
        ))
        return
    run(label + "-install", command, directory)
    run(label + "-versions", [*pnpm, "list", "--depth", "0", "--json"], directory)
    if case in ("ui", "native"):
        for path in [directory / "node_modules", directory / "node_modules/.pnpm"]:
            assert not list(path.glob("rayshon-cesium-expander*")), path
            if case == "ui":
                assert not list(path.glob("cesium*")), path
    if case == "hooks":
        shutil.copytree(source / "packages/base-hook/tests/consumer", directory / "examples")
    write_json(directory / "tsconfig.json", {
        "compilerOptions": {"strict": True, "noEmit": True, "module": "ESNext",
                            "moduleResolution": "Bundler", "target": "ES2022", "types": ["vite/client"],
                            "skipLibCheck": case != "scene"},
        "include": ["main.ts"],
    })
    (directory / "index.html").write_text(
        '<!doctype html><meta charset="utf-8"><div id="app"></div>'
        '<script>globalThis.CESIUM_BASE_URL="/cesium/"</script>'
        '<script type="module" src="/main.ts"></script>', encoding="utf-8")


def verify(case, directory, source, archives, pnpm, run):
    install(case, directory, source, archives, pnpm, run, case)
    run(case + "-types", [*pnpm, "exec", "tsc", "-p", "tsconfig.json"], directory)
    if case == "hooks":
        run("hooks-subpath-types", [*pnpm, "exec", "tsc", "-p", "examples/tsconfig.json"], directory)
        run("hooks-esm", ["node", "examples/runtime.mjs"], directory)
    run(case + "-build", [*pnpm, "exec", "vite", "build"], directory)
    if case in ("native", "scene"):
        assets = directory / "node_modules/cesium/Build/Cesium"
        for name in ["Assets", "Widgets", "Workers", "ThirdParty"]:
            shutil.copytree(assets / name, directory / "dist/cesium" / name)
    if case == "scene":
        terrain = directory / "dist/terrain"
        terrain.mkdir()
        write_json(terrain / "layer.json", {
            "format": "heightmap-1.0", "version": "1.0.0", "tiles": ["{z}/{x}/{y}.terrain"],
            "maxzoom": 0, "available": [[{"startX": 0, "startY": 0, "endX": 1, "endY": 0}]],
        })
        # Cesium 的 heightmap-1.0 使用 65×65 个小端无符号高度。5000 × 0.2 − 1000 = 0 米。
        # 两块根瓦片覆盖全球；末尾的零字节分别表示无子瓦片和全陆地。
        flat = struct.pack("<H", 5000) * (65 * 65) + bytes(2)
        for x in (0, 1):
            tile = terrain / "0" / str(x) / "0.terrain"
            tile.parent.mkdir(parents=True)
            tile.write_bytes(flat)
    if case in ("ui", "native", "scene"):
        run(case + "-browser", [sys.executable, source / "tests/consumers/browser.py", case, "dist"], directory)


def missing_file_checks(work, source, archives, pnpm, run):
    original = archives["base-scene"]
    # 每个反例拥有独立的归档和依赖目录，避免修改 pnpm 硬链接污染正式候选包。
    for label, member, command, diagnostic in [
        ("missing-css", "package/dist/base-scene.css", ["vite", "build"], "@rayshon/base-scene/style.css"),
        ("missing-types", "package/dist/types.d.ts", ["tsc", "-p", "tsconfig.json"], "TS2578"),
    ]:
        broken = work / (label + ".tgz")
        with tarfile.open(original) as src, tarfile.open(broken, "w:gz") as dst:
            src.getmember(member)
            for entry in src:
                if entry.name != member:
                    dst.addfile(entry, src.extractfile(entry) if entry.isfile() else None)
        directory = work / label
        install("scene", directory, source, {**archives, "base-scene": broken}, pnpm, run, label)
        run(label, [*pnpm, "exec", *command], directory, expected_error=diagnostic)
