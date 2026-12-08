"""记录已经验收的本地交付，使用包名和版本作为不可覆盖的键。"""

import hashlib
import json
import os
import shutil
import tempfile
from contextlib import contextmanager
from pathlib import Path

from consumers import write_json


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


@contextmanager
def ledger_lock(directory):
    # 使用系统文件锁串行提交多个包，进程意外退出时系统也会释放锁。
    with (directory / "delivery.lock").open("a+b") as lock:
        lock.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield


def deliver(directory, archives, records):
    directory.mkdir(parents=True, exist_ok=True)
    manifest = directory / "manifest.json"
    with ledger_lock(directory):
        published = json.loads(manifest.read_bytes()) if manifest.exists() else {}
        for record in records:
            key = record["name"] + "@" + record["version"]
            if sha256(archives / record["file"]) != record["sha256"]:
                raise ValueError(f"候选归档在验收后发生变化: {key}")
            if key in published and published[key]["sha256"] != record["sha256"]:
                raise ValueError(f"已交付版本冲突: {key}，请升级版本后重新验收")
            published.setdefault(key, record)

        # 所有版本均通过检查后再落盘。先保存内容，最后原子替换清单，读者只会看到完整的一批。
        with tempfile.TemporaryDirectory(dir=directory) as staging:
            for record in records:
                target = directory / "archives" / record["sha256"] / record["file"]
                if target.exists():
                    if sha256(target) != record["sha256"]:
                        raise ValueError(f"已保存归档校验失败: {target}")
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                candidate = Path(staging) / record["file"]
                shutil.copyfile(archives / record["file"], candidate)
                if sha256(candidate) != record["sha256"]:
                    raise ValueError(f"归档复制校验失败: {candidate.name}")
                os.replace(candidate, target)
            pending = Path(staging) / "manifest.json"
            write_json(pending, dict(sorted(published.items())))
            os.replace(pending, manifest)
