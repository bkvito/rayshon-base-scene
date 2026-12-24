"""从 Git 提交检出、构建、验收并登记同一批 tgz。运行说明见工程化改造清单。"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from consumers import CASES, install, missing_file_checks, verify, write_json
from ledger import deliver, sha256


ROOT = Path(__file__).resolve().parents[2]


class Report:
    def __init__(self, output, commit):
        self.output = output
        self.data = {"commit": commit, "status": "running", "steps": [], "packages": []}
        self.save()

    def save(self):
        write_json(self.output / "report.json", self.data)

    def run(self, label, command, cwd, expected_error=None):
        print(f"[{label}]", flush=True)
        log = self.output / (label + ".log")
        with log.open("wb") as stream:
            result = subprocess.run(command, cwd=cwd, stdout=stream, stderr=subprocess.STDOUT)
        diagnostic = log.read_text(encoding="utf-8", errors="replace")
        passed = result.returncode == 0
        if expected_error:
            messages = (expected_error,) if isinstance(expected_error, str) else expected_error
            passed = result.returncode != 0 and all(message in diagnostic for message in messages)
        self.data["steps"].append({"case": label, "exitCode": result.returncode,
                                   "passed": passed, "log": log.name})
        self.save()
        if not passed:
            raise RuntimeError(f"{label} 验收失败 ({result.returncode})\n{diagnostic[-4500:]}")


def pnpm_command():
    # npm_execpath 是启动根脚本的实际 pnpm，直接调用它以保留失败退出码。
    executable = os.environ.get("npm_execpath") or shutil.which("pnpm")
    if not executable:
        raise RuntimeError("需要安装根 packageManager 指定的 pnpm")
    return ["node", executable] if Path(executable).suffix in (".js", ".cjs", ".mjs") else [executable]


def pack(source, candidates, report, pnpm):
    archives = {}
    for name in sorted({name for packages in CASES.values() for name in packages}):
        package = source / "packages" / name
        metadata = json.loads((package / "package.json").read_bytes())
        filename = metadata["name"].lstrip("@").replace("/", "-") + "-" + metadata["version"] + ".tgz"
        # 冻结构建已经完成，跳过每个包的 prepack 可避免验收前发生第二次构建。
        report.run("pack-" + name, [*pnpm, "--config.ignore-scripts=true", "pack",
                                    "--pack-destination", str(candidates)], package)
        archive = candidates / filename
        with tarfile.open(archive) as contents:
            packed = json.load(contents.extractfile("package/package.json"))
            if (packed["name"], packed["version"]) != (metadata["name"], metadata["version"]):
                raise ValueError(f"归档清单与 Git 源码不同: {name}")
            record = {"name": packed["name"], "version": packed["version"], "file": filename,
                      "commit": report.data["commit"], "sha256": sha256(archive)}
            if name == "map":
                embedded = json.load(contents.extractfile("package/dist/embedded-packages.json"))
                expected = {"color-legend", "draw", "map-switcher", "pick", "selected-layers", "timeline", "toolbar", "viewer"}
                if {entry["name"] for entry in embedded} != {"@rayshon/" + pkg for pkg in expected}:
                    raise ValueError(f"组合包内嵌模块与预期不一致: {embedded}")
                record["embeddedPackages"] = embedded
        archives[name] = archive
        report.data["packages"].append(record)
    report.save()
    return archives


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["check", "deliver"])
    args = parser.parse_args()
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    parent = ROOT / "artifacts"
    parent.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-")
    output = Path(tempfile.mkdtemp(prefix=stamp, dir=parent))
    print(f"Git {commit}\n{output}", flush=True)
    report = Report(output, commit)
    candidates = output / "candidates"
    candidates.mkdir()
    try:
        with tempfile.TemporaryDirectory(prefix="rayshon-consume-") as temporary:
            work = Path(temporary).resolve()
            if work.is_relative_to(ROOT):
                raise ValueError("临时目录必须位于仓外，请设置 TMPDIR 或 TEMP")
            source = work / "source"
            report.run("clone", ["git", "clone", "--quiet", "--no-checkout", str(ROOT), str(source)], work)
            report.run("checkout", ["git", "checkout", "--detach", commit], source)
            pnpm = pnpm_command()
            report.run("frozen-install", [*pnpm, "install", "--frozen-lockfile", "--prefer-offline"], source)
            report.run("workspace", [*pnpm, "exec", "turbo", "run", "build", "typecheck", "test",
                                     "--output-logs=errors-only"], source)
            archives = pack(source, candidates, report, pnpm)
            for case in CASES:
                verify(case, work / case, source, archives, pnpm, report.run)
            missing_file_checks(work, source, archives, pnpm, report.run)
            install("scene", work / "unsupported-cesium", source, archives, pnpm, report.run,
                    "unsupported-cesium", incompatible_cesium="1.139.1")
        if args.action == "deliver":
            deliver(ROOT / "releases", candidates, report.data["packages"])
        report.data["status"] = "passed"
    except Exception as error:
        report.data.update(status="failed", error=str(error))
        raise
    finally:
        report.save()
    print(f"PASS {args.action}: {output / 'report.json'}")


if __name__ == "__main__":
    main()
