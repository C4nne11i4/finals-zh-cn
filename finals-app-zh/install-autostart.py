#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
汉化守护进程的开机自启与拉起

做什么
  1. 在 HKCU\\...\\Run 写入 "FinalsZhDaemon"，登录时以 pythonw 无窗口拉起注入器
  2. --run 立即拉起守护进程（已在运行则跳过，靠 inject.py 的单实例锁兜底）
  3. 只用标准库 winreg / subprocess，不依赖 VBS 或计划任务

用法
  python install-autostart.py             # 安装开机自启
  python install-autostart.py --run       # 安装并立即拉起（启动器调用）
  python install-autostart.py --status    # 查看状态
  python install-autostart.py --uninstall # 移除开机自启
"""

import os
import socket
import subprocess
import sys

try:
    import winreg
except ImportError:  # 非 Windows
    winreg = None

HERE = os.path.dirname(os.path.abspath(__file__))
INJECT = os.path.join(HERE, "inject.py")
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
VALUE = "FinalsZhDaemon"
LOCK_PORT = 9321

DETACHED = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP


def find_pythonw():
    """优先用用户独立安装的 Python，其次回落到当前解释器所在目录"""
    cands = []
    local = os.environ.get("LOCALAPPDATA", "")
    for ver in ("Python313", "Python312", "Python311", "Python310"):
        cands.append(os.path.join(local, "Programs", "Python", ver, "pythonw.exe"))
    cands.append(r"C:\python\pythonw.exe")
    if sys.executable:
        cands.append(os.path.join(os.path.dirname(sys.executable), "pythonw.exe"))
    for c in cands:
        if c and os.path.exists(c):
            return c
    return None


def command_line(pyw):
    return '"%s" "%s" --daemon' % (pyw, INJECT)


def read_value():
    if winreg is None:
        return None
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            v, _ = winreg.QueryValueEx(k, VALUE)
            return v
    except OSError:
        return None


def install():
    pyw = find_pythonw()
    if not pyw:
        raise SystemExit("未找到 pythonw.exe，无法注册无窗口自启")
    cmd = command_line(pyw)
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
        winreg.SetValueEx(k, VALUE, 0, winreg.REG_SZ, cmd)
    return cmd


def daemon_running():
    """用绑定测试判断单实例锁是否被占用（比 connect 可靠：
    守护进程不会 accept，connect 会堆在 backlog 里造成误判）"""
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", LOCK_PORT))
        return False
    except OSError:
        return True
    finally:
        s.close()


def launch():
    if daemon_running():
        return False
    pyw = find_pythonw()
    if not pyw:
        raise SystemExit("未找到 pythonw.exe")
    subprocess.Popen([pyw, INJECT, "--daemon"], cwd=HERE,
                     creationflags=DETACHED, close_fds=True,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                     stderr=subprocess.DEVNULL)
    return True


def main():
    if "--status" in sys.argv:
        v = read_value()
        print("开机自启 : %s" % (v if v else "未安装"))
        print("守护进程 : %s" % ("运行中" if daemon_running() else "未运行"))
        return 0

    if "--uninstall" in sys.argv:
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
                winreg.DeleteValue(k, VALUE)
            print("已移除开机自启项 %s" % VALUE)
        except OSError:
            print("自启项不存在，无需移除")
        return 0

    cmd = install()
    print("开机自启 : %s" % cmd)
    print("注入脚本 : %s" % INJECT)

    if "--run" in sys.argv:
        started = launch()
        print("守护进程 : %s" % ("已启动" if started else "已在运行，跳过"))
    else:
        print("守护进程 : %s（下次登录自动启动）" % ("运行中" if daemon_running() else "未运行"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
