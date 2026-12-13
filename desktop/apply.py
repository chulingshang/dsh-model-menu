#!/usr/bin/env python3
"""Check or apply the exact Windows DSH model grouping patch. Python 3.8+.

Retired as of DSH 0.3: that release groups models by provider natively and packs the
client into resources/app.asar, so there is no resources/app/.../client.js to patch.
This script now reports the retirement instead of modifying anything.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
from contextlib import contextmanager


PACKAGE = "@deepseek-ai/dsh-client-ui-model-selection"
VERSION = "0.2.2-rc.5"
RETIRED_FROM = "0.3.0"  # DSH 0.3+ groups by provider natively; the patch is retired.
ORIGINAL_SHA256 = "48ccaabb92a3b40ac88ad42b2e1695057381ee53047da7d7b9bd04045040a96e"
PATCHED_SHA256 = "d7e92bbf615e49ecae2e76fdcee83930192d63dd10574e136f478c1aedbc0227"
BACKUP_NAME = f"client.js.dsh-model-menu-{VERSION}.bak"
DEFAULT_BUNDLE = Path(__file__).resolve().with_name("client.js")
WARNING = "请先完全退出 DeepSeek Harness，再运行 install 或 rollback；DSH 更新可能覆盖此修改。"
RETIRED_NOTICE = (
    "本补丁无法安装到当前 DSH：自 0.3 起客户端打包为 {asar}，\n"
    "  磁盘上不再有可修补的 resources\\app\\...\\client.js，install 与 rollback 均不可用。\n"
    "  注意：0.3 只内置了「按提供商分组 + 组标题吸顶」，并未内置分组折叠，\n"
    "  折叠仍需针对 0.3 另行制作补丁（改写 app.asar 内的客户端文件），不能沿用本脚本。\n"
    "  图标插件（标准 bundle）不受影响，仍可在插件管理中单独安装或停用。"
)
MAX_FILE_BYTES = 1024 * 1024  # The two locked JS files are under 70 KiB.


class PatchError(Exception):
    pass


def default_package_dir():
    local = os.environ.get("LOCALAPPDATA")
    if not local or not Path(local).is_absolute():
        raise PatchError("无法识别 Windows 默认安装目录；请传入 --package-dir。")
    return (Path(local) / "Programs" / "DeepSeek Harness" / "resources" / "app" / "dsh"
            / "node_modules" / PACKAGE)


def real_entry(path, *, directory=False, optional=False):
    """Refuse special files and links (including Windows reparse points)."""
    try:
        info = path.lstat()
    except FileNotFoundError:
        if optional:
            return False
        raise PatchError(f"找不到{'目录' if directory else '文件'}：{path}") from None
    reparse = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    is_expected = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode)
    if reparse or not is_expected:
        raise PatchError(f"拒绝链接、重解析点或类型不符的路径：{path}")
    return True


def read_bytes(path):
    real_entry(path)
    with path.open("rb") as source:
        data = source.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise PatchError(f"文件超出预期大小：{path}")
    return data


def digest(data):
    return hashlib.sha256(data).hexdigest()


def version_tuple(text):
    parts = []
    for chunk in str(text).split("."):
        digits = "".join(c for c in chunk if c.isdigit())
        if not digits:
            break
        parts.append(int(digits))
    return tuple(parts)


def version_at_least(text, floor):
    return version_tuple(text) >= version_tuple(floor)


def packed_asar_hint(package_dir):
    """Return resources/app.asar when the package lives under an unpacked resources/app."""
    for parent in Path(os.path.abspath(package_dir)).parents:
        if parent.name == "resources":
            asar = parent / "app.asar"
            return asar if asar.is_file() else None
    return None


def retirement_notice(asar):
    return RETIRED_NOTICE.format(asar=asar)


def require_hash(path, expected, label):
    data = read_bytes(path)
    actual = digest(data)
    if actual != expected:
        raise PatchError(f"{label} SHA-256 不匹配：{path}\n  实际：{actual}\n  预期：{expected}")
    return data


def installed_paths(package_dir):
    package_dir = Path(os.path.abspath(package_dir))
    real_entry(package_dir, directory=True)
    manifest_path = package_dir / "package.json"
    try:
        manifest = json.loads(read_bytes(manifest_path).decode("utf-8-sig"))
        name, version = manifest["name"], manifest["version"]
        client = manifest["exports"]["./client"]["default"]
    except (ValueError, KeyError, TypeError) as error:
        raise PatchError(f"无法确认包清单或客户端入口：{manifest_path}") from error
    if name != PACKAGE or client != "./lib/client.js":
        raise PatchError(f"仅支持 {PACKAGE} 的 ./lib/client.js 入口；拒绝此包：{manifest_path}")
    if version != VERSION:
        if version_at_least(version, RETIRED_FROM):
            raise PatchError(
                f"{PACKAGE}@{version} 未内置分组折叠，但本补丁不适用该版本：{manifest_path}")
        raise PatchError(f"仅支持 {PACKAGE}@{VERSION} 的 ./lib/client.js 入口；拒绝此包：{manifest_path}")
    lib = package_dir / "lib"
    real_entry(lib, directory=True)
    return lib / "client.js", lib / BACKUP_NAME


def check_backup(path):
    if real_entry(path, optional=True):
        return require_hash(path, ORIGINAL_SHA256, "未知备份，拒绝继续；备份")
    return None


@contextmanager
def staged_file(destination, data, expected):
    # Stage in the destination directory to keep each publication on one volume.
    fd, name = tempfile.mkstemp(dir=destination.parent, prefix=f".{destination.name}.", suffix=".pending")
    temp = Path(name)
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        require_hash(temp, expected, "暂存文件")
        yield temp
    finally:
        try:
            temp.unlink()
        except FileNotFoundError:
            pass


def ensure_backup(backup, original):
    if check_backup(backup) is None:
        with staged_file(backup, original, ORIGINAL_SHA256) as temp:
            try:
                # Windows rename never overwrites. POSIX link has the same
                # no-clobber property and keeps fixture runs portable.
                if os.name == "nt":
                    os.rename(temp, backup)
                else:
                    os.link(temp, backup)
            except FileExistsError:
                # Another invocation may have published a backup. Verify it.
                pass
    return require_hash(backup, ORIGINAL_SHA256, "备份")


def replace_client(target, backup, data, before, after):
    with staged_file(target, data, after) as temp:
        require_hash(backup, ORIGINAL_SHA256, "操作前的备份")
        require_hash(target, before, "操作前的客户端（可能已被其他程序修改）")
        try:
            os.replace(temp, target)
        except OSError as error:
            raise PatchError(f"无法原子替换客户端；请检查 DSH 是否仍在运行、以及文件权限。\n  {error}") from error
    try:
        require_hash(target, after, "替换后的客户端")
    except (OSError, PatchError) as error:
        # Do not overwrite unrecognized bytes: an updater may have intervened.
        raise PatchError(f"替换后的校验失败，未强行覆盖；请保留并检查备份：{backup}\n  {error}") from error


def run(action, package_dir, bundle):
    target, backup = installed_paths(package_dir)
    current = read_bytes(target)
    current_hash = digest(current)
    if current_hash not in (ORIGINAL_SHA256, PATCHED_SHA256):
        raise PatchError(f"未知安装，拒绝修改：{target}\n  实际 SHA-256：{current_hash}")
    original = check_backup(backup)
    patched = current_hash == PATCHED_SHA256
    if patched and original is None:
        raise PatchError(f"识别出分组补丁，但找不到可验证的原版备份：{backup}")

    if action == "status":
        print(f"{PACKAGE}@{VERSION}：{'已安装分组补丁' if patched else '原版，未安装分组补丁'}")
        print(f"运行文件：{target}\nSHA-256：{current_hash}")
        print(f"备份{'已验证' if original is not None else '不存在'}：{backup}")
        return

    if action == "install":
        payload = require_hash(bundle, PATCHED_SHA256, "载荷")
        if patched:
            print("分组补丁已经安装，未改动文件。")
            return
        # Use only this installation's own known original bytes, never a shipped original.
        require_hash(target, ORIGINAL_SHA256, "创建备份前的客户端")
        ensure_backup(backup, current)
        replace_client(target, backup, payload, ORIGINAL_SHA256, PATCHED_SHA256)
        print(f"安装成功并通过 SHA-256 校验：{PATCHED_SHA256}\n原版备份：{backup}")
        return

    if not patched:
        print("客户端已是原版，未改动文件。")
        return
    replace_client(target, backup, original, PATCHED_SHA256, ORIGINAL_SHA256)
    print(f"回滚成功并通过 SHA-256 校验：{ORIGINAL_SHA256}\n备份已保留：{backup}")


def main(argv=None):
    parser = argparse.ArgumentParser(description=f"仅适用 Windows DSH {VERSION} 的已知桌面构建。{WARNING}")
    parser.add_argument("action", nargs="?", choices=("status", "install", "rollback"), default="status",
                        help="默认 status，只读检查客户端及备份。")
    parser.add_argument("--package-dir", type=Path, help="目标包（含 package.json）的目录，而非 DSH 根目录。")
    parser.add_argument("--bundle", type=Path, default=DEFAULT_BUNDLE,
                        help="install 的 JS 载荷；默认为脚本同目录的 client.js。")
    args = parser.parse_args(argv)
    try:
        package_dir = args.package_dir if args.package_dir is not None else default_package_dir()
        asar = packed_asar_hint(package_dir)
        if asar is not None and not os.path.isdir(package_dir):
            print(retirement_notice(asar))
            return 0 if args.action == "status" else 1
        if args.action != "status":
            print(WARNING, file=sys.stderr)
        run(args.action, package_dir, args.bundle)
    except (OSError, PatchError) as error:
        print(f"错误：{error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
