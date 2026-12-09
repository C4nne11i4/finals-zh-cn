#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
finals.id Companion App 汉化注入器

工作方式
  1. 连接汉化副本开放的本地调试端口（127.0.0.1:9222）
  2. 把词典（dict.json）与引擎（engine-app.js）注入到每一个 WebView2 页面
  3. 通过 Page.addScriptToEvaluateOnNewDocument 保证页面重载后依然生效
  4. 常驻运行，应用新开窗口会自动补注入；应用退出后自动结束

用法
  pythonw inject.py        后台常驻（启动器使用）
  python inject.py --once  仅注入一次，便于排查
"""

import hashlib
import json
import os
import socket
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 9222
LOG = os.path.join(HERE, "inject.log")

STATE = {"injected": {}}

# 单实例锁：用本地端口占用判断，避免启动器被点两次后重复注入
LOCK_PORT = 9321
_lock_sock = None


def acquire_lock():
    global _lock_sock
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", LOCK_PORT))
        s.listen(1)
        _lock_sock = s
        return True
    except OSError:
        return False


def log(msg):
    """写入日志文件；控制台只输出 ASCII，避免终端编码问题"""
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), msg))
    except Exception:
        pass


def build_source():
    dict_path = os.path.join(HERE, "dict.json")
    engine_path = os.path.join(HERE, "engine-app.js")

    with open(dict_path, encoding="utf-8") as f:
        dictionary = json.load(f)
    with open(engine_path, encoding="utf-8") as f:
        engine = f.read()

    head = "window.__FZ_DICT = Object.assign({}, window.__FZ_DICT || {}, %s);\n" % json.dumps(
        dictionary, ensure_ascii=False, separators=(",", ":")
    )
    source = head + engine
    # 版本戳：词典/规则变化时触发已注入页面重新安装
    rev = hashlib.sha1(source.encode("utf-8")).hexdigest()[:12]
    return "window.__FZ_REV__ = %r;\n" % rev + source


def inject_into(target, source):
    ws = cdp.WS(target["webSocketDebuggerUrl"], timeout=12)
    try:
        ws.call("Runtime.enable", timeout=10)
        try:
            ws.call("Page.enable", timeout=10)
            ws.call("Page.addScriptToEvaluateOnNewDocument", {"source": source}, timeout=10)
        except Exception as e:
            log("Page 域不可用（不影响当前注入）：%s" % e)
        ws.evaluate(source)
    finally:
        ws.close()


def main():
    once = "--once" in sys.argv
    if not acquire_lock() and "--force" not in sys.argv:
        log("已有注入器在运行，本实例退出")
        return 0
    source = build_source()
    size_kb = len(source.encode("utf-8")) / 1024.0
    log("注入源大小 %.1f KB" % size_kb)
    print("injection payload: %.1f KB" % size_kb)

    if not cdp.wait_for_port(PORT, timeout=40):
        log("未发现调试端口，客户端可能未启动或未打补丁")
        print("no debugging port; abort")
        return 2

    idle_rounds = 0
    while True:
        pages = cdp.list_pages(PORT)
        if not pages:
            idle_rounds += 1
            if idle_rounds >= 15 or once:
                log("页面消失，退出")
                return 0
            time.sleep(2)
            continue
        idle_rounds = 0

        rev = hashlib.sha1(source.encode("utf-8")).hexdigest()[:12]
        for t in pages:
            tid = t.get("id")
            if STATE["injected"].get(tid) == rev and "--force" not in sys.argv:
                continue
            try:
                inject_into(t, source)
                STATE["injected"][tid] = rev
                log("已注入 %s (%s)" % (tid[:12], (t.get("url") or "")[:40]))
                print("injected %s" % tid[:12])
            except Exception as e:
                log("注入失败 %s：%s" % (str(tid)[:12], e))

        if once:
            return 0
        time.sleep(2)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)
