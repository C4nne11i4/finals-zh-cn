#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Finals.id Companion App 汉化启动器 —— 二进制补丁工具

作用：为官方客户端生成一份“开放本地调试端口”的副本，供汉化注入器连接。
原理：Tauri/wry 会把浏览器参数写死成一段字符串常量
      （--disable-features=... --autoplay-policy=... --proxy-server=...），
      此处将该常量中的 --autoplay-policy=... 做「等长」替换，
      换成 --remote-debugging-port=9222 并以空格补齐，字节数完全一致，
      PE 节表、偏移、体积都不变，因此不会破坏程序结构。

安全设计：
  1. 绝不修改官方原件，只生成 / 覆盖副本 finals-companion.zhcn.exe
  2. 官方更新后重跑本脚本即可重新生成新副本
  3. 想彻底还原：删除副本即可，原件始终未动

自动更新检测：
  以「原件内容哈希」为基准（不再依赖 mtime/体积，官方小版本体积经常完全相同），
  在本地状态文件 .patch-state.json 记录原件哈希与副本哈希；守护进程每轮只做
  stat 比较，原件变化时自动重建副本，并可自动把正在运行的原版切换为汉化副本。

用法：
  python patch-app.py            # 生成或更新汉化副本（内容一致则跳过）
  python patch-app.py --force    # 强制重建
  python patch-app.py --revert   # 删除副本
"""

import hashlib
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Finals.id Companion App")
SRC_NAME = "finals-companion.exe"
DST_NAME = "finals-companion.zhcn.exe"
PORT = "9222"
STATE_PATH = os.path.join(HERE, ".patch-state.json")

# 目标常量与替换串（长度必须一致）
ORIGINAL = b"--autoplay-policy=no-user-gesture-required"
REPLACEMENT_BASE = ("--remote-debugging-port=" + PORT).encode()


def build_replacement(length, base=REPLACEMENT_BASE):
    if len(base) > length:
        raise SystemExit("替换串比原文长，无法等长替换：%d > %d" % (len(base), length))
    return base + b" " * (length - len(base))


def apply_patch(data):
    """对原件字节做等长补丁。返回 (patched_bytes, offset, length)。"""
    offset = data.find(ORIGINAL)
    if offset == -1:
        # 兼容性兜底：不同版本参数可能微调，尝试按前缀定位
        offset = data.find(b"--autoplay-policy=")
        if offset == -1:
            raise RuntimeError(
                "未能在客户端中定位浏览器参数常量。\n"
                "可能官方已更换打包方式，请反馈该情况。"
            )
        end = offset
        while end < len(data) and data[end] not in (0x20, 0x00):
            end += 1
        length = end - offset
    else:
        length = len(ORIGINAL)

    out = bytearray(data)
    out[offset:offset + length] = build_replacement(length)
    return bytes(out), offset, length


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_state():
    try:
        with open(STATE_PATH, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def write_state(state):
    try:
        tmp = STATE_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(state, f, ensure_ascii=False, indent=1, sort_keys=True)
        os.replace(tmp, STATE_PATH)
    except Exception:
        pass


def paths():
    return os.path.join(APP_DIR, SRC_NAME), os.path.join(APP_DIR, DST_NAME)


def ensure_patched(force=False):
    """确保汉化副本与官方原件一致（内容级校验）。

    返回 dict：
      ok       True 成功（或已是最新），False 失败
      changed  本次是否重建了副本
      reason   up-to-date / rebuilt / locked / error:<消息>
      src_hash 原件 sha256
      offset   补丁偏移
      version  原件 FileVersion（若能读到）
    """
    src, dst = paths()
    result = {"ok": False, "changed": False, "reason": "", "src_hash": None,
              "offset": None, "version": None}
    if not os.path.exists(src):
        result["reason"] = "missing-src"
        return result

    try:
        with open(src, "rb") as f:
            src_data = f.read()
    except OSError as e:
        result["reason"] = "error:读取原件失败：%s" % e
        return result

    src_hash = sha256(src_data)
    result["src_hash"] = src_hash

    state = read_state()
    dst_exists = os.path.exists(dst)
    if (not force and dst_exists and state.get("src_hash") == src_hash
            and state.get("zhcn_hash") and
            os.path.getsize(dst) == len(src_data)):
        try:
            with open(dst, "rb") as f:
                if sha256(f.read()) == state.get("zhcn_hash"):
                    result.update(ok=True, reason="up-to-date",
                                  offset=state.get("offset"),
                                  version=state.get("version"))
                    return result
        except OSError:
            pass

    try:
        patched, offset, length = apply_patch(src_data)
    except RuntimeError as e:
        result["reason"] = "error:%s" % e
        return result
    zhcn_hash = sha256(patched)
    version = None
    try:
        import ctypes
        from ctypes import wintypes
        ver = ctypes.windll.version
        size = ver.GetFileVersionInfoSizeW(src, None)
        if size:
            buf = ctypes.create_string_buffer(size)
            if ver.GetFileVersionInfoW(src, 0, size, buf):
                p = ctypes.c_void_p()
                l = wintypes.UINT()
                if ver.VerQueryValueW(buf, "\\", ctypes.byref(p), ctypes.byref(l)):
                    class VS_FIXEDFILEINFO(ctypes.Structure):
                        _fields_ = [("dwSignature", wintypes.DWORD),
                                    ("dwStrucVersion", wintypes.DWORD),
                                    ("dwFileVersionMS", wintypes.DWORD),
                                    ("dwFileVersionLS", wintypes.DWORD),
                                    ("dwFileVersionLS2", wintypes.DWORD),
                                    ("dwFileDateLS", wintypes.DWORD),
                                    ("dwFileDateLS2", wintypes.DWORD),
                                    ("dwFileDateLS3", wintypes.DWORD),
                                    ("dwFileDateLS4", wintypes.DWORD),
                                    ("dwFileDateLS5", wintypes.DWORD),
                                    ("dwFileDateLS6", wintypes.DWORD),
                                    ("dwFileDateLS7", wintypes.DWORD),
                                    ("dwFileDateLS8", wintypes.DWORD)]
                    # VS_FIXEDFILEINFO 布局：signature, strucVersion, fileVersionMS, fileVersionLS, ...
                    raw = ctypes.string_at(p, 16)
                    import struct
                    ms, ls = struct.unpack_from("<II", raw, 8)
                    version = "%d.%d.%d.%d" % ((ms >> 16) & 0xffff, ms & 0xffff,
                                               (ls >> 16) & 0xffff, ls & 0xffff)
    except Exception:
        version = None
    result["version"] = version
    result["offset"] = offset

    if dst_exists:
        try:
            with open(dst, "rb") as f:
                existing = f.read()
            if sha256(existing) == zhcn_hash:
                state.update(src_hash=src_hash, zhcn_hash=zhcn_hash,
                             offset=offset, version=version)
                write_state(state)
                result.update(ok=True, reason="up-to-date")
                return result
        except OSError:
            pass

    tmp = dst + ".tmp"
    try:
        with open(tmp, "wb") as f:
            f.write(patched)
        os.replace(tmp, dst)
    except PermissionError:
        try:
            if os.path.exists(tmp):
                os.remove(tmp)
        except OSError:
            pass
        # 记录原件哈希，但副本哈希留空，下一轮仍会尝试重建
        result["reason"] = "locked"
        return result
    except OSError as e:
        result["reason"] = "error:写入副本失败：%s" % e
        return result

    state.update(src_hash=src_hash, zhcn_hash=zhcn_hash, offset=offset,
                 version=version, patched_at=time.strftime("%Y-%m-%d %H:%M:%S"))
    write_state(state)
    result.update(ok=True, changed=True, reason="rebuilt")
    return result


def main():
    src, dst = paths()

    if "--revert" in sys.argv:
        if os.path.exists(dst):
            os.remove(dst)
            print("已删除副本：%s" % dst)
        else:
            print("副本不存在，无需还原")
        return 0

    if not os.path.exists(src):
        raise SystemExit("找不到官方客户端：%s" % src)

    force = "--force" in sys.argv
    res = ensure_patched(force=force)
    if not res["ok"]:
        if res["reason"] == "locked":
            raise SystemExit("副本正被占用：请先退出汉化版客户端，再重新运行本脚本")
        raise SystemExit(res["reason"].replace("error:", ""))

    if res["changed"]:
        print("原始客户端 : %s (%d 字节，未修改)" % (src, os.path.getsize(src)))
        print("汉化副本   : %s (%d 字节)" % (dst, os.path.getsize(dst)))
        print("补丁位置   : 偏移 %d，等长替换 %d 字节" % (res["offset"], len(ORIGINAL)))
        print("原件版本   : %s" % (res["version"] or "未知"))
    else:
        print("副本已是最新，跳过：%s" % dst)
    print("调试端口   : 127.0.0.1:%s（仅本机可访问）" % PORT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
