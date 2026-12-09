# -*- coding: utf-8 -*-
"""
汉化效果自检

流程：遍历客户端各标签页 → 收集真实渲染文本 → 用引擎同一套规则判定覆盖情况
输出：仍未命中的英文串（已排除数字、玩家名、俱乐部标签、武器名、地图名）
"""
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp

HERE = os.path.dirname(os.path.abspath(__file__))
TABS = ["General", "Weapons", "Match History", "Loadouts", "Sessions", "Club", "Meta", "Other", "API"]
COLLECT = """
JSON.stringify([...new Set([...document.querySelectorAll('*')]
  .filter(e => e.children.length === 0)
  .map(e => (e.textContent || '').trim())
  .filter(t => t && t.length < 90))])
"""

NOISE = re.compile(
    r"^[\d\s,.%$#/+\-—▲±:]*$"      # 纯数字与符号
    r"|^\d+(\.\d+)?[kKmMbB]?$"      # 数值
    r"|^[@#\[]"                     # 玩家名、俱乐部标签
    r"|#\d{3,}"                     # ID 形式
    r"|[\u4e00-\u9fff]"              # 已含中文（说明已汉化）
)

WEAPONS = {"AKM", "FCAR", "ARN-220", "XP-54", "M11", "V9S", "93R", "LH1", "SR-84", "M26 Matter",
           "SH1900", "KS-23", "SA1216", "M60", "Lewis Gun", "MGL32", "Sledgehammer", "Spear",
           "Sword", "Dagger", "Dual Blades", "Throwing Knives", "Recurve Bow", "R .357", "CL-40",
           ".50 Akimbo", "CB-01 Repeater", "Pike-556", "FAMAS", "P90", "BFR Titan", "ShAK-50",
           "Chimera", "Cerberus 12GA", "Model 1887", "M134 Minigun", "Riot Shield", "Flamethrower"}
MAPS = {"Bernal", "Fangwai City", "Fortune Stadium", "Galaxy Estates", "Kyoto", "Las Vegas Stadium",
        "Monaco", "NOZOMI/CITADEL", "SYS$HORIZON", "Seoul", "Skyway Stadium",
        "Las Vegas", "Fangwai", "Fortune", "Galaxy", "Nozomi", "Horizon", "Skyway"}


def click_text(ws, label):
    js = """(() => {
      const el = [...document.querySelectorAll('button,a,[role=tab],[role=button]')]
        .find(e => (e.innerText || '').trim() === %s);
      if (!el) return false; el.click(); return true;
    })()""" % json.dumps(label)
    try:
        return ws.evaluate(js)
    except Exception:
        return False


def judge(strings):
    """调用引擎自身规则判定，保证与运行时判定一致"""
    script = os.path.join(HERE, "work", "judge.js")
    os.makedirs(os.path.dirname(script), exist_ok=True)
    with open(script, "w", encoding="utf-8") as f:
        f.write(
            "const fs=require('fs');\n"
            "const list=JSON.parse(fs.readFileSync(%s,'utf8'));\n"
            "global.window={__FZ_DICT: JSON.parse(fs.readFileSync(%s,'utf8'))};\n"
            "const eng=require(%s);\n"
            "process.stdout.write(JSON.stringify(list.filter(s=>eng.translateString(s)===null)));\n"
            % (json.dumps(os.path.join(HERE, "work", "verify-list.json").replace(os.sep, "/")),
               json.dumps(os.path.join(HERE, "dict.json").replace(os.sep, "/")),
               json.dumps(os.path.join(HERE, "engine-app.js").replace(os.sep, "/")))
        )
    with open(os.path.join(HERE, "work", "verify-list.json"), "w", encoding="utf-8") as f:
        json.dump(strings, f, ensure_ascii=False)

    out = subprocess.run(["node", script], capture_output=True, text=True, timeout=60)
    if out.returncode != 0:
        raise SystemExit("判定失败：\n" + out.stderr[:800])
    return json.loads(out.stdout or "[]")


def main():
    pages = cdp.list_pages()
    if not pages:
        raise SystemExit("未发现调试目标，请先启动汉化版客户端")

    main_ws, main_id = None, None
    for t in pages:
        try:
            w = cdp.WS(t["webSocketDebuggerUrl"])
            w.call("Runtime.enable")
            body = w.evaluate("document.body.innerText") or ""
            if "伴侣客户端" in body or "Finals.id Companion App" in body:
                main_ws, main_id = w, t["id"]
                break
            w.close()
        except Exception:
            continue
    if not main_ws:
        raise SystemExit("未找到主窗口")

    collected = set()
    for tab in TABS:
        click_text(main_ws, tab)
        time.sleep(2.4)
        try:
            collected |= set(json.loads(main_ws.evaluate(COLLECT) or "[]"))
        except Exception as e:
            print("收集失败", tab, e)
    click_text(main_ws, "General")
    time.sleep(1.2)

    for t in pages:
        if t["id"] == main_id:
            continue
        try:
            w = cdp.WS(t["webSocketDebuggerUrl"])
            w.call("Runtime.enable")
            collected |= set(json.loads(w.evaluate(COLLECT) or "[]"))
            w.close()
        except Exception:
            pass

    strings = sorted(collected)
    miss = judge(strings)
    real = [s for s in miss if not NOISE.search(s) and s not in WEAPONS and s not in MAPS]

    print("采集文本 %d 条 | 未命中 %d 条 | 待处理 %d 条" % (len(strings), len(miss), len(real)))
    print("-" * 46)
    for s in real:
        print("   " + s)
    return 0


if __name__ == "__main__":
    sys.exit(main())
