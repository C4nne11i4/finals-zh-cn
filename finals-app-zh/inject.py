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
import importlib.util
import json
import os
import socket
import subprocess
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

# 自动更新适配：原件变化时自动重建汉化副本，并自动把运行中的原版切换为汉化副本
AUTO_UPDATE = True
NO_RESTART_FLAG = os.path.join(HERE, "no-autorestart.flag")  # 建此文件可只重建不自动切换
CREATE_NO_WINDOW = 0x08000000


def load_patcher():
    """以模块方式加载 patch-app.py（文件名含连字符，不能用普通 import）"""
    try:
        spec = importlib.util.spec_from_file_location(
            "fz_patch_app", os.path.join(HERE, "patch-app.py"))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod
    except Exception as e:
        log("加载 patch-app.py 失败：%s" % e)
        return None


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


def tasklist_pids(image):
    """返回指定映像名的进程 PID 列表（仅用系统自带 tasklist，不依赖 psutil）"""
    try:
        r = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq %s" % image, "/FO", "CSV", "/NH"],
            capture_output=True, timeout=10, creationflags=CREATE_NO_WINDOW)
        out = (r.stdout or b"").decode("mbcs", "ignore")
        pids = []
        for line in out.splitlines():
            parts = [p.strip().strip('"') for p in line.split(",")]
            if len(parts) >= 2 and parts[0].lower() == image.lower():
                try:
                    pids.append(int(parts[1]))
                except ValueError:
                    pass
        return pids
    except Exception:
        return []


def kill_pid(pid, timeout=8.0):
    """先礼貌关闭（WM_CLOSE），超时仍未退出再强制结束"""
    try:
        subprocess.run(["taskkill", "/PID", str(pid)], capture_output=True,
                       timeout=10, creationflags=CREATE_NO_WINDOW)
    except Exception:
        pass
    deadline = time.time() + timeout
    while time.time() < deadline:
        if pid not in tasklist_pids("finals-companion.exe"):
            return True
        time.sleep(0.5)
    try:
        subprocess.run(["taskkill", "/F", "/PID", str(pid)], capture_output=True,
                       timeout=10, creationflags=CREATE_NO_WINDOW)
    except Exception:
        pass
    time.sleep(0.8)
    return pid not in tasklist_pids("finals-companion.exe")


def maybe_handover(patcher, src_hash, wait_port=False):
    """若运行中的是原版客户端，则关闭它并切换到已重建的汉化副本（每个版本只自动切换一次）"""
    if not AUTO_UPDATE or os.path.exists(NO_RESTART_FLAG):
        return False
    state = patcher.read_state()
    if state.get("handover_hash") == src_hash:
        return False
    if cdp.list_pages(PORT):
        return False  # 汉化副本已在运行
    dst = os.path.join(patcher.APP_DIR, patcher.DST_NAME)
    if not os.path.exists(dst):
        return False
    if tasklist_pids(patcher.DST_NAME):
        return False  # 汉化副本正在启动
    pids = tasklist_pids(patcher.SRC_NAME)
    if not pids:
        return False  # 原版未运行，无需切换；下次用户打开汉化副本即可

    state["handover_hash"] = src_hash
    state["handover_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
    patcher.write_state(state)
    log("检测到原版客户端在运行（PID %s），自动切换到汉化副本（%s）" % (
        ",".join(str(p) for p in pids), src_hash[:8]))
    for pid in pids:
        kill_pid(pid)
    time.sleep(1.5)
    try:
        # 经由资源管理器启动（等价于双击），避免守护进程继承代理等环境变量导致 WebView 白屏
        subprocess.Popen(["explorer.exe", dst], close_fds=True)
    except Exception:
        try:
            os.startfile(dst)
        except Exception as e:
            log("自动启动汉化副本失败：%s" % e)
            return False
    deadline = time.time() + (35 if wait_port else 8)
    while time.time() < deadline:
        if cdp.list_pages(PORT):
            log("已自动切换到汉化副本，调试端口就绪")
            print("switched to zhcn copy")
            return True
        time.sleep(0.8)
    if wait_port:
        log("自动切换后未检测到调试端口，请手动运行 start-zh.cmd")
    return True


def ensure_autostart_target(patcher):
    """官方更新若把开机自启项改回原版，自动纠正为汉化副本"""
    try:
        import winreg
        key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
        value = "Finals.id Companion App"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0,
                            winreg.KEY_READ | winreg.KEY_SET_VALUE) as k:
            try:
                v, _ = winreg.QueryValueEx(k, value)
            except OSError:
                return
            low = str(v).lower()
            if "finals-companion.exe" in low and "finals-companion.zhcn.exe" not in low:
                nv = str(v).replace("finals-companion.exe",
                                    "finals-companion.zhcn.exe")
                winreg.SetValueEx(k, value, 0, winreg.REG_SZ, nv)
                log("已修正客户端开机自启指向汉化副本：%s" % nv)
    except Exception:
        pass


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
    patcher = load_patcher() if AUTO_UPDATE else None
    last_src_key = None
    last_tried_key = None
    last_patch_try = 0.0
    last_handover_try = 0.0
    last_autostart_check = 0.0
    if patcher:
        ensure_autostart_target(patcher)
        last_autostart_check = time.time()
        log("自动更新适配已启用：监视 %s" % patcher.SRC_NAME)
    was_up = None
    last_beat = time.time()
    first = True
    while True:
        now = time.time()
        # —— 自动适配官方更新：原件变化 → 重建汉化副本 → 若原版在运行则切到汉化副本 ——
        if patcher:
            try:
                st = os.stat(os.path.join(patcher.APP_DIR, patcher.SRC_NAME))
                key = (st.st_mtime_ns, st.st_size)
            except OSError:
                st, key = None, None
            if st is not None and key != last_src_key and now - st.st_mtime >= 1.5:
                if key != last_tried_key or now - last_patch_try >= 10.0:
                    last_tried_key, last_patch_try = key, now
                    res = patcher.ensure_patched()
                    if res.get("ok"):
                        last_src_key = key
                        if res.get("changed"):
                            log("检测到客户端更新：原件 v%s（%s），已自动重建汉化副本（偏移 %s）" % (
                                res.get("version") or "未知",
                                (res.get("src_hash") or "")[:8], res.get("offset")))
                            print("auto-rebuilt zhcn %s" % (res.get("version") or ""))
                    elif res.get("reason") != "locked":
                        log("自动重建汉化副本失败：%s" % res.get("reason"))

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
            # 原版正在运行（例如官方自动更新后重启）时，自动切换到汉化副本
            if patcher and time.time() - last_handover_try >= 5.0:
                last_handover_try = time.time()
                src_hash = patcher.read_state().get("src_hash")
                if src_hash:
                    try:
                        maybe_handover(patcher, src_hash, wait_port=True)
                    except Exception as e:
                        log("自动切换失败：%s" % e)
            n = inject_round(source, rev, False)
        if n >= 0:
            was_up = True
            if n:
                print("injected %d" % n)

        if time.time() - last_autostart_check >= 120.0 and patcher:
            last_autostart_check = time.time()
            ensure_autostart_target(patcher)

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
