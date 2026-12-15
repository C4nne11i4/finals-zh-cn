#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
finals.id Companion App 汉化注入器

工作方式
  1. 连接汉化副本开放的本地调试端口（127.0.0.1:9222）
  2. 把词典（dict.json）与引擎（engine-app.js）注入到每一个 WebView2 页面
  3. 通过 Page.addScriptToEvaluateOnNewDocument 保证页面重载后依然生效
  4. 守护模式：常驻等待端口出现，客户端任意次启动 / 重启 / 刷新都会自动补注入

用法
  pythonw inject.py          守护模式（开机自启，无窗口常驻）
  python  inject.py --once   仅注入一次，便于排查
  python  inject.py --force  忽略单实例锁与版本戳，强制重注入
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

# 单实例锁：用本地端口占用判断，避免守护进程被重复拉起
LOCK_PORT = 9321
_lock_sock = None

# 守护模式参数
BEAT = 300      # 心跳日志间隔（秒）
POLL = 2.0      # 轮询间隔（秒）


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
            f.write("[%s] %s\n" % (time.strftime("%m-%d %H:%M:%S"), msg))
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
    # 返回的 rev 必须与页面里写入的 window.__FZ_REV__ 完全一致，
    # 否则守护进程每轮都会误判「页面版本不符」而反复重注。
    return "window.__FZ_REV__ = %r;\n" % rev + source, rev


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


def inject_round(source, rev, force=False):
    """扫描一次所有页面。返回注入数量（含页面重载后补注入）；端口不可达返回 -1"""
    pages = cdp.list_pages(PORT)
    if not pages:
        return -1
    done = 0
    for t in pages:
        tid = t.get("id")
        ws = None
        try:
            ws = cdp.WS(t["webSocketDebuggerUrl"], timeout=10)
            # 不能只信内存里的 STATE：页面刷新 / 重载后脚本与版本戳都会清空，
            # Page.addScriptToEvaluateOnNewDocument 也随 CDP 连接关闭而失效，
            # 所以每轮直接检查页面里的实际版本戳，缺了就补注入。
            cur = ws.evaluate("window.__FZ_INSTALLED_REV__ || null", timeout=6)
            if cur == rev and not force:
                STATE["injected"][tid] = rev
                continue
            try:
                ws.call("Runtime.enable", timeout=8)
                ws.call("Page.enable", timeout=8)
                ws.call("Page.addScriptToEvaluateOnNewDocument", {"source": source}, timeout=8)
            except Exception as e:
                log("Page 域不可用（不影响当前注入）：%s" % e)
            ws.evaluate(source)
            STATE["injected"][tid] = rev
            log("已注入 %s (%s)" % (str(tid)[:12], (t.get("url") or "")[:40]))
            done += 1
        except Exception as e:
            STATE["injected"].pop(tid, None)
            log("注入失败 %s：%s" % (str(tid)[:12], e))
        finally:
            if ws is not None:
                ws.close()
    return done


def main():
    once = "--once" in sys.argv
    force = "--force" in sys.argv

    if not acquire_lock() and not force:
        log("已有注入器在运行，本实例退出")
        print("already running")
        return 0

    source, rev = build_source()
    log("注入源 %.1f KB，版本 %s，模式 %s" % (
        len(source.encode("utf-8")) / 1024.0, rev, "单次" if once else "守护"))
    print("payload %.1f KB rev %s" % (len(source.encode("utf-8")) / 1024.0, rev))

    if once:
        if not cdp.wait_for_port(PORT, timeout=20):
            log("未发现调试端口，客户端可能未启动或未打补丁")
            print("no port")
            return 2
        inject_round(source, rev, force)
        return 0

    # 守护模式：端口出现即注入；客户端关闭不退出，等待下一次启动
    # 源文件变更（改了引擎或词典）时自动热重载，不必重启守护进程
    was_up = None
    last_beat = time.time()
    first = True
    while True:
        latest, lrev = build_source()
        if latest != source:
            source, rev = latest, lrev
            log("源文件已变更，新版本 %s（%.1f KB）" % (rev, len(source.encode("utf-8")) / 1024.0))
            print("reloaded rev %s" % rev)
        n = inject_round(source, rev, force and first)
        first = False
        if n < 0:
            if was_up is not False:
                log("客户端未运行（或未打补丁），等待中")
                was_up = False
        else:
            was_up = True
            if n:
                print("injected %d" % n)

        if time.time() - last_beat >= BEAT:
            last_beat = time.time()
            log("守护中：端口%s，已记录目标 %d 个" % (
                "可用" if was_up else "未开", len(STATE["injected"])))

        time.sleep(POLL)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)
