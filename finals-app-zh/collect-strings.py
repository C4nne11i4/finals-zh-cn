# -*- coding: utf-8 -*-
"""遍历客户端各标签页与弹窗，收集真实渲染文案"""
import json
import sys
import time

sys.path.insert(0, ".")
import cdp

TABS = ["General", "Weapons", "Match History", "Loadouts", "Sessions", "Club", "Meta", "Other", "API"]
PANELS = ["Settings", "Appearance", "Lobby Management"]

COLLECT = """
JSON.stringify([...new Set(
  [...document.querySelectorAll('*')]
    .filter(e => e.children.length === 0)
    .map(e => (e.textContent || '').trim())
    .filter(t => t && t.length < 90)
)])
"""


def dump(ws, tag, store):
    try:
        raw = ws.evaluate(COLLECT)
        arr = json.loads(raw) if raw else []
    except Exception as e:
        print("  收集失败:", e)
        return
    store.setdefault(tag, [])
    for s in arr:
        if s not in store[tag]:
            store[tag].append(s)
    print("  %-18s %d 条" % (tag, len(arr)))


def click_text(ws, label):
    js = """(() => {
      const want = %s;
      const els = [...document.querySelectorAll('button,a,[role=tab],[role=button]')];
      const el = els.find(e => (e.innerText||'').trim() === want);
      if (!el) return false;
      el.click();
      return true;
    })()""" % json.dumps(label)
    return ws.evaluate(js)


def main():
    pages = cdp.list_pages()
    if not pages:
        raise SystemExit("未发现调试目标，请先启动汉化副本")

    store = {}

    # 主窗口：最后一个通常是主界面
    ws = cdp.WS(pages[-1]["webSocketDebuggerUrl"])
    ws.call("Runtime.enable")
    time.sleep(1)
    print("主窗口:", ws.evaluate("location.href"))

    for tab in TABS:
        ok = click_text(ws, tab)
        time.sleep(2.6)
        dump(ws, "tab:" + tab, store)
        if not ok:
            print("    （未找到标签按钮，可能按钮文案不同）")

    # 回到 General
    click_text(ws, "General")
    time.sleep(2.0)

    for panel in PANELS:
        ok = click_text(ws, panel)
        time.sleep(2.0)
        dump(ws, "panel:" + panel, store)
        # 关闭弹窗
        ws.evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
        time.sleep(0.6)

    ws.close()

    # 其它窗口（浮窗）
    for i, t in enumerate(pages[:-1]):
        try:
            w = cdp.WS(t["webSocketDebuggerUrl"])
            w.call("Runtime.enable")
            time.sleep(0.6)
            dump(w, "window:%d" % i, store)
            w.close()
        except Exception as e:
            print("窗口", i, "失败:", e)

    merged = sorted({s for v in store.values() for s in v})
    json.dump(store, open("work/live-by-tab.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open("work/live-merged.txt", "w", encoding="utf-8").write("\n".join(merged))
    print("\n合并去重:", len(merged), "条")


if __name__ == "__main__":
    main()
