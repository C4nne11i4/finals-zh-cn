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

用法：
  python patch-app.py            # 生成或更新汉化副本
  python patch-app.py --revert   # 删除副本
"""

import os
import shutil
import sys

APP_DIR = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Finals.id Companion App")
SRC_NAME = "finals-companion.exe"
DST_NAME = "finals-companion.zhcn.exe"
PORT = "9222"

# 目标常量与替换串（长度必须一致）
ORIGINAL = b"--autoplay-policy=no-user-gesture-required"
REPLACEMENT_BASE = ("--remote-debugging-port=" + PORT).encode()


def build_replacement(length, base=REPLACEMENT_BASE):
    if len(base) > length:
        raise SystemExit("替换串比原文长，无法等长替换：%d > %d" % (len(base), length))
    return base + b" " * (length - len(base))


def main():
    src = os.path.join(APP_DIR, SRC_NAME)
    dst = os.path.join(APP_DIR, DST_NAME)

    if "--revert" in sys.argv:
        if os.path.exists(dst):
            os.remove(dst)
            print("已删除副本：%s" % dst)
        else:
            print("副本不存在，无需还原")
        return 0

    if not os.path.exists(src):
        raise SystemExit("找不到官方客户端：%s" % src)

    # 副本已是最新（原件未更新）则直接跳过，避免客户端运行时覆盖失败
    if os.path.exists(dst):
        s_stat, d_stat = os.stat(src), os.stat(dst)
        if d_stat.st_mtime >= s_stat.st_mtime and d_stat.st_size == s_stat.st_size:
            print("副本已是最新，跳过：%s" % dst)
            print("调试端口   : 127.0.0.1:%s（仅本机可访问）" % PORT)
            return 0

    data = bytearray(open(src, "rb").read())

    offset = data.find(ORIGINAL)
    if offset == -1:
        # 兼容性兜底：不同版本参数可能微调，尝试按前缀定位
        offset = data.find(b"--autoplay-policy=")
        if offset == -1:
            raise SystemExit(
                "未能在客户端中定位浏览器参数常量。\n"
                "可能官方已更换打包方式，请反馈该情况。"
            )
        end = offset
        while end < len(data) and data[end] not in (0x20, 0x00):
            end += 1
        length = end - offset
        print("按前缀定位，常量长度 %d 字节" % length)
    else:
        length = len(ORIGINAL)

    replacement = build_replacement(length)
    data[offset:offset + length] = replacement

    tmp = dst + ".tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    try:
        os.replace(tmp, dst)
    except PermissionError:
        os.remove(tmp)
        raise SystemExit("副本正被占用：请先退出汉化版客户端，再重新运行本脚本")

    print("原始客户端 : %s (%d 字节，未修改)" % (src, os.path.getsize(src)))
    print("汉化副本   : %s (%d 字节)" % (dst, os.path.getsize(dst)))
    print("补丁位置   : 偏移 %d，等长替换 %d 字节" % (offset, length))
    print("调试端口   : 127.0.0.1:%s（仅本机可访问）" % PORT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
