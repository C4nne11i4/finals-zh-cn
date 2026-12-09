#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成客户端汉化词典 dict.json

数据来源：
  1. 网站汉化脚本 finals-id-zh.user.js 中的 DICT（复用，保证两端译名一致）
  2. 本文件内的 APP_DICT（客户端专属：窗口外壳、会话面板、Sessions/API 标签页等）

重跑条件：修改了网站词典或本文件的 APP_DICT 后执行
  python build-dict.py
"""

import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
USERSCRIPT = os.path.join(HERE, "..", "finals-id-zh", "finals-id-zh.user.js")
OUT = os.path.join(HERE, "dict.json")

# ---------------------------------------------------------------------------
# 客户端专属词条（网站词典之外的部分）
# 译名口径：与网站汉化脚本一致；武器名、地图名不入词表，保持英文
# ---------------------------------------------------------------------------
APP_DICT = {
    # ---- 统计表头（对局记录表格的胜负/击杀死亡列）----
    "W": "胜",
    "L": "负",
    "K/D": "击杀/死亡",
    "K / D": "击杀/死亡",
    "W/L": "胜负",
    "Win/Loss": "胜负",

    # ---- 窗口外壳 / 通用控件 ----
    "Minimize": "最小化",
    "Maximize": "最大化",
    "Close": "关闭",
    "Settings": "设置",
    "Appearance": "外观",
    "Lobby Management": "大厅管理",
    "Finals.id Companion App": "Finals.id 伴侣客户端",
    "Bringing your hidden stats to life!": "让你的隐藏战绩活起来！",
    "Edit layout": "编辑布局",
    "Remove card": "移除卡片",
    "Send feedback": "发送反馈",
    "View last session": "查看上次会话",
    "Website": "网站",
    "Refresh": "刷新",
    "Loading…": "加载中…",
    "Loading stats…": "正在加载数据…",
    "Loading matches…": "正在加载对局…",
    "Loading loadouts…": "正在加载配装…",
    "Loading sessions…": "正在加载会话…",
    "Loading club…": "正在加载俱乐部…",
    "Unavailable": "不可用",
    "Widget settings": "浮窗设置",
    "Close widget": "关闭浮窗",
    "Authenticating…": "正在认证…",
    "Submitting to server…": "正在向服务器提交…",
    "Session expired": "会话已过期",
    "Authentication failed": "认证失败",
    "Couldn't complete authentication. Please try again in a moment.": "无法完成认证，请稍后再试。",
    "Retry": "重试",
    "Server unavailable": "服务器不可用",
    "The backend server is currently offline. Please try again later.": "后端服务当前离线，请稍后再试。",
    "App, API & Website by": "客户端、API 与网站：",
    "DevOps by": "运维：",
    "Logo by": "标志：",

    # ---- 会话面板 ----
    "Session summary": "会话摘要",
    "Session active": "会话有效",
    "Valid for": "有效时长",
    "Expires": "到期时间",
    "Refresh token": "刷新令牌",
    "Linked": "已关联",
    "Sessions": "会话记录",
    "Stats refresh live. The session refreshes automatically before it expires.":
        "数据实时刷新，会话会在到期前自动续期。",
    "Crunching your stats…": "正在汇总你的数据…",
    "Your account is linked. It usually takes about 2–5 minutes for your stats to show up here. Hang tight, then hit refresh.":
        "账号已关联。数据通常需要 2–5 分钟才会出现在这里，请稍候再点击刷新。",
    "Get help in Discord": "在 Discord 获取帮助",
    "Get help on Discord": "在 Discord 获取帮助",
    "Liked the app? Buy me a coffee": "喜欢这个客户端？请我喝杯咖啡",
    "THE FINALS and all related assets are property of Embark Studios. This app is unofficial and not affiliated with or endorsed by Embark Studios.":
        "《终极角逐》及相关素材的版权归 Embark Studios 所有。本客户端为非官方作品，与 Embark Studios 无关联，亦未获其认可。",

    # ---- 仪表盘卡片 ----
    "Career Over Time": "生涯趋势",
    "Round win rate by class": "各体型回合胜率",
    "Most recent tracked match": "最近追踪的对局",
    "No trend yet": "暂无趋势",
    "flat": "持平",
    "Top weapons": "常用武器",
    "Form": "近期战绩",
    "Axis": "指标",
    "Last 10": "近 10 场",
    "All tracked": "全部已追踪",
    "Classes": "体型",
    "Played": "对局时间",
    "Money": "奖金",
    "Win %": "胜率",
    "Rank": "排名",
    "Best rank": "最佳排名",
    "RS change": "RS 变化",
    "Placement": "名次",
    "Duration": "时长",
    "Date": "日期",
    "Sort": "排序",
    "Unranked": "未定级",
    "Yesterday": "昨天",
    "All time": "全部时间",
    "Members": "成员",
    "Combined RS": "合计 RS",
    "Avg RS": "平均 RS",
    "Club rank": "俱乐部排名",
    "Cashed Out": "提现总额",
    "Map": "地图",
    "5-match average": "近 5 场均值",
    "Changing soon": "即将轮换",
    "Ranked, Cashout & Quick Cash": "排位、提现与快速提现",
    "Point Break": "破点",

    # ---- Other 标签页 ----
    "Rank History": "段位历史",
    "Per-map stats": "各地图数据",
    "Club History": "俱乐部历史",
    "Name History": "名称历史",
    "No name history.": "暂无名称历史。",

    # ---- API 标签页 ----
    "API terms of use": "API 使用条款",
    "OpenAPI spec": "OpenAPI 规范",
    "Personal API keys": "个人 API 密钥",
    "Keys and shared access": "密钥与共享访问",
    "Shared access": "共享访问",
    "No shared access yet": "暂无共享访问",
    "New personal key": "新建个人密钥",
    "Create key": "创建密钥",
    "Refresh keys": "刷新密钥",
    "No keys to show": "暂无密钥",
    "Label: 1–80 characters. The key is shown once.": "标签：1–80 个字符。密钥仅显示一次。",
    "Keep personal keys private.": "请妥善保管个人密钥。",
    "Automated access to non-API endpoints, including generated HTML pages, is not permitted.":
        "禁止对非 API 端点（包括生成的 HTML 页面）进行自动化访问。",
    "Your hidden stats and privacy settings. No other players or full leaderboards.":
        "仅可读取你自己的隐藏战绩与隐私设置，不含其他玩家与完整排行榜。",
    "No other players": "不含其他玩家",
    "No full leaderboards": "不含完整排行榜",
    "Same as personal. Members let the team read the data they choose.":
        "权限同个人密钥；成员可自行授权队伍读取其选择的数据。",
    "Same as Service. It can also read the data of your club members.":
        "权限同服务密钥，并可额外读取俱乐部成员的数据。",
    "What each access kind can do": "各类访问权限的适用范围",
    "How will you use the API?": "你将如何使用 API？",
    "Intended use": "用途",
    "Select a use case": "选择使用场景",
    "Education or personal learning": "教育或个人学习",
    "Non-commercial public website": "非商业性公开网站",
    "Esports member-performance tools": "电竞选手表现分析工具",
    "Service or Esports": "服务或电竞",
    "Esports": "电竞",
    "Service": "服务",
    "Own account": "仅本人账号",
    "Own profile only": "仅本人档案",
    "Member consent": "成员授权",
    "Connect your own tools": "接入你自己的工具",
    "Create one for a script or integration you trust.": "为可信的脚本或集成创建一个。",
    "For services that need deeper API access than a personal key.":
        "适用于需要比个人密钥更深层 API 访问的服务。",
    "Only active organizations can issue scoped keys.": "仅状态正常的组织可签发限定范围的密钥。",
    "Organization application": "组织申请",
    "Organization name": "组织名称",
    "Organization type": "组织类型",
    "Submit for review": "提交审核",
    "Review required": "需审核",
    "Required acknowledgments": "需确认的事项",
    "Apply for access": "申请访问权限",
    "Apply to team": "申请加入队伍",
    "Create team": "创建队伍",
    "Join a team": "加入队伍",
    "Enter invite code": "输入邀请码",
    "Create a team. Friends who join it can let you read their stats through the API.":
        "创建队伍。加入的朋友可授权你通过 API 读取他们的战绩。",
    "Create a team, apply to one, or submit an organization application below.":
        "创建队伍、申请加入现有队伍，或在下方提交组织申请。",
    "New community feature": "社区新功能",

    # ---- 新增道具 / 专精（国服尚未上线，社区译名） ----
    "Shockwave": "冲击波",
    "Breach Drill": "破拆钻机",
}

# 译名口径保护：任何情况下不得翻译的名称（与网站脚本 PROTECT 对齐并补全）
PROTECT_EXTRA = [
    "Shockwave",  # 若为武器则需从 APP_DICT 移出，见 README 说明
]


def load_base_dict():
    """从网站汉化脚本导出 DICT（借 node 解析 JS 对象，避免手写解析器）"""
    if not os.path.exists(USERSCRIPT):
        print("警告：未找到网站汉化脚本，将只使用客户端词条")
        return {}
    js = (
        "const m=require(%s);"
        "process.stdout.write(JSON.stringify(m.DICT));"
        % json.dumps(USERSCRIPT.replace(os.sep, "/"))
    )
    try:
        out = subprocess.run(["node", "-e", js], capture_output=True, text=True, timeout=30)
        if out.returncode != 0:
            print("警告：node 解析失败，将只使用客户端词条\n", out.stderr[:400])
            return {}
        return json.loads(out.stdout)
    except Exception as e:
        print("警告：无法调用 node（%s），将只使用客户端词条" % e)
        return {}


def main():
    base = load_base_dict()
    merged = dict(base)
    added = 0
    for k, v in APP_DICT.items():
        if k not in merged:
            added += 1
        merged[k] = v

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=1, sort_keys=True)

    print("网站词条 : %d" % len(base))
    print("客户端新增: %d" % added)
    print("合并总计 : %d" % len(merged))
    print("输出     : %s" % OUT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
