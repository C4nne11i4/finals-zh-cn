#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成客户端汉化词典 dict.json

数据来源：
  1. base-dict.json —— 基础界面词表（通用标签、设置项、图表字段）
  2. 本文件内的 APP_DICT —— 客户端专属条目（窗口外壳、会话面板、Sessions/API 标签页等）

重跑条件：修改了 base-dict.json 或本文件的 APP_DICT 后执行
  python build-dict.py
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.join(HERE, "base-dict.json")
EXTRA = os.path.join(HERE, "dict-270.json")
EXTRA280 = os.path.join(HERE, "dict-280.json")
EXTRA_PATCH = os.path.join(HERE, "dict-patches.json")
EXTRA_CHANGELOG = os.path.join(HERE, "dict-changelog.json")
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
    "flat": "平",  # 卡片里只有 40px 宽，两字会断行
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
    "Point Break": "金爆点",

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

    # ---- 设置页：概览 ----
    "App, privacy, Steam status and account settings.": "应用、隐私、Steam 状态与账号设置。",
    "Launch on startup": "开机时启动",
    "Start Finals.id Companion App when you sign in to your computer.":
        "登录电脑后自动启动 Finals.id 伴侣客户端。",
    "Close to tray": "关闭时缩到托盘",
    "Keep running in the tray when you close the window, so your session stays alive.":
        "关闭窗口后继续在托盘运行，以保持会话有效。",
    "Start minimized in tray": "启动时最小化到托盘",
    "When launched on startup, start hidden in the tray instead of opening the window.":
        "开机自启时直接隐藏到托盘，不弹出窗口。",
    "Desktop widget": "桌面小组件",
    "Show a small always-on-top widget with your name, session, level and rank.":
        "显示一个置顶小窗，含昵称、会话、等级与段位。",
    "Slower updates": "降低刷新频率",
    "Refresh your stats every 5 minutes instead of every minute.":
        "每 5 分钟刷新一次数据，而非每分钟。",
    "Share match ping with finals.id": "与 finals.id 共享对局延迟",
    "Sends your ping during Ranked and Cashout matches, so finals.id can keep a full ping graph of each match. Only you can see it.":
        "在排位与提现对局中上传延迟，便于 finals.id 记录每场对局的完整延迟曲线。仅你本人可见。",

    # ---- 设置页：会话记录 ----
    "Show session stats on game close": "关闭游戏时显示会话统计",
    "Pop up your session summary when you close the game.": "关闭游戏时弹出会话摘要。",

    # ---- 设置页：仪表盘 ----
    "Dashboard": "仪表盘",
    "Current map strip": "当前地图条",
    "Show the live map above General. Cards added to your layout stay visible.":
        "在概览上方显示当前地图。你加入布局的卡片仍会显示。",
    "Visible cards": "显示的卡片",
    "Hide any cards you don't want to see in the app.": "隐藏不想在客户端里看到的卡片。",

    # ---- 设置页：资料隐私 ----
    "Profile privacy": "个人资料隐私",
    "Hide parts of your public profile from other players.": "对其他玩家隐藏部分公开资料。",
    "Match history": "对局记录",
    "Hide your matches and rounds.": "隐藏你的对局与回合。",
    "Hide your loadouts.": "隐藏你的配装。",
    "Hide your weapon stats.": "隐藏你的武器数据。",
    "Career stats": "生涯数据",
    "Hide your career stats.": "隐藏你的生涯数据。",
    "Rank score": "排位分",
    "Hide your rank score and tier on your profile. Only works while you're outside the top 10,000.":
        "在个人资料中隐藏排位分与段位。仅在前 10,000 名之外有效。",

    # ---- 设置页：Discord 隐私 ----
    "Discord privacy": "Discord 隐私",
    "Settings for your linked Discord account.": "已绑定 Discord 账号的相关设置。",
    "Discord handle": "Discord 账号名",
    "Hide your linked Discord handle on your profile.": "在个人资料中隐藏已绑定的 Discord 账号名。",
    "Ranked role": "排位身份组",

    # ---- 设置页：排行榜隐私 ----
    "Leaderboard privacy": "排行榜隐私",
    "Hide your name on the ranked leaderboard. Only works while you're outside the top 10,000.":
        "在排位排行榜上隐藏昵称。仅在前 10,000 名之外有效。",
    "Casual modes": "休闲模式",
    "Hide your name on the casual leaderboards.": "在休闲排行榜上隐藏昵称。",
    "Levels": "等级",
    "Hide your name on the level leaderboard.": "在等级排行榜上隐藏昵称。",
    "Hide your name on the weapon leaderboards.": "在武器排行榜上隐藏昵称。",
    "Hide your name on the kills leaderboard.": "在击杀排行榜上隐藏昵称。",
    "Hide your name on the playtime leaderboard.": "在游戏时长排行榜上隐藏昵称。",
    "Show up as \"Anonymous\" on a leaderboard. Your stats still count, but your name and profile link stay hidden.":
        "在排行榜上以「匿名」显示。战绩照常计入，但昵称与资料链接不公开。",
    "Stop the Discord bot from giving you the ranked role. Your level role stays. Only works while you're outside the top 10,000.":
        "停止由 Discord 机器人发放排位身份组，等级身份组不受影响。仅在前 10,000 名之外有效。",

    # ---- 设置页：Steam 状态 ----
    "Steam status": "Steam 状态",
    "Hide yourself on Steam while this app signs in, then restore your usual status.":
        "客户端登录期间在 Steam 上隐藏自己，登录后恢复原状态。",
    "Set me Invisible while signing in": "登录时设为隐身",
    "Friends won't see you playing THE FINALS during a login.":
        "登录期间好友不会看到你在玩《终极角逐》。",
    "Remember my status from THE FINALS": "记住我在《终极角逐》里的状态",
    "Restore my status after signing in": "登录后恢复我的状态",
    "Used when automatic detection is off.": "自动检测关闭时使用。",
    "After the game has been running for about 10 minutes, sample your Steam status and restore to that next time.":
        "游戏运行约 10 分钟后采样一次 Steam 状态，下次登录时恢复。",
    "Steam status to restore after signing in": "登录后要恢复的 Steam 状态",
    "Online": "在线",
    "Away": "离开",
    "Invisible": "隐身",

    # ---- 设置页：令牌与更新 ----
    "Token refresh": "令牌刷新",
    "Boot Steam for the 12-hour automatic refresh": "为 12 小时自动续期启动 Steam",
    "Keep me Invisible when the refresh starts Steam": "续期启动 Steam 时保持隐身",
    "Updates": "更新",
    "Check for updates": "检查更新",
    "The app updates itself automatically. You can also check right now.":
        "客户端会自动更新，也可立即手动检查。",
    "Check now": "立即检查",
    "What's new": "更新内容",
    "See what changed in this and previous versions.": "查看本版本与历史版本的变化。",
    "View changelog": "查看更新日志",
    "Token revocation": "令牌吊销",
    "Revoke session token": "吊销会话令牌",
    "Revoke": "吊销",

    # ---- 会话记录页 ----
    "Refresh sessions": "刷新会话",
    "Overall": "全部",
    "Old sessions file": "旧版会话文件",
    "Time in game": "游戏时间",
    "Last 12 weeks": "近 12 周",
    "played": "已游玩",
    "active days": "活跃天数",
    "best day": "最佳单日",
    "Less": "少",
    "More": "多",
    "few matches": "对局较少",

    # ---- 环境数据 / 武器页 ----
    "Specializations": "专精",
    "Items more than one class can use, like some gadgets, get one combined rate across all of those classes.":
        "多种体型共用的道具（如部分装备）会合并计算这些体型的总体选取率。",
    "Cells show the pick rate on that map, tinted by how far it sits from the weapon's all-maps rate.":
        "格内为该地图上的选取率，颜色深浅表示与全地图平均值的偏离程度。",
    "Avg Combat Score": "平均战斗得分",
    "Avg Support": "平均支援得分",
    "Avg Objective": "平均目标得分",
    "Win Rate": "胜率",
    "Win Rate by day": "按日胜率",
    "Best:": "最佳：",
    "Worst:": "最差：",

    # ---- 通用标签 ----
    "CURRENT": "当前",
    "Maxed": "已满级",
    "Trend": "趋势",
    "Twists": "变数",
    "Sight": "瞄具",
    "Kit": "套装",
    "Section": "分区",
    "Profile sections": "资料分区",
    "Leagues": "联赛",
    "Class not recorded": "体型未记录",
    "Mode not recorded": "模式未记录",
    "Queue not recorded": "队列未记录",
    "Unknown": "未知",
    "Today": "今天",
    "Load more": "加载更多",
    "Loading shared access": "正在加载共享权限",
    "Fetching teams and organizations you own or belong to.":
        "正在获取你拥有或加入的队伍与组织。",
    "No club.": "无俱乐部。",
    "Same as your average": "与你的平均持平",
    "members": "成员",
    "matches": "场",
    "win": "胜率",
    "when played": "实际游玩时",
    "e.g. Match export": "例如：对局导出",
    "Team name": "队伍名称",
    "18-digit team code": "18 位队伍代码",
    "Loading keys": "正在加载密钥",
    "Fetching your personal and scoped keys.": "正在获取你的个人密钥与作用域密钥。",
    "Stats are still loading for this club.": "该俱乐部的数据仍在加载中。",
    "Skin": "皮肤",
    "Sticker": "贴纸",
    "Charm": "挂件",
    "Animation": "动作",
    "Animation 1": "动作 1",
    "Animation 2": "动作 2",
    "Animation 3": "动作 3",
    "Animation 4": "动作 4",
    "Animation 5": "动作 5",
    "Roster unavailable.": "名单不可用。",
    "Click to name": "点击命名",
    "Overview": "概览",
    "MEMBERS": "成员",
    "KILL STATS": "击杀统计",
    "STARTED": "开始",

    # ---- API 页：密钥与条款 ----
    "A personal key acts as you: it can read your hidden stats and change your privacy settings.":
        "个人密钥以你的身份行事：可读取你的隐藏战绩并修改隐私设置。",
    "Apply for organization access, or enter an invite code you received. Submitting an application does not grant API access.":
        "申请组织权限，或输入收到的邀请码。提交申请并不代表已获得 API 访问权。",
    "Enter a team code to apply. If the owner accepts you, the team can read the data you choose.":
        "输入队伍代码即可申请。队长通过后，队伍可读取你授权的数据。",
    "I have read and accept the API terms below, including review, limited access and revocation.":
        "我已阅读并接受下方的 API 条款，包括审核、有限访问与吊销。",
    "I will not provide direct download links to EXE files. I will direct users to https://finals.id/download instead.":
        "我不会提供 EXE 文件的直接下载链接，而是引导用户前往 finals.id/download。",
    "I will not use the data to create a Finals.id replica or duplicate features already available on Finals.id.":
        "我不会用这些数据制作 Finals.id 的仿制品，或复制 Finals.id 已有的功能。",
    "My project will not involve betting or gambling with real or virtual currency, or violate Finals.id policies.":
        "我的项目不涉及以真实或虚拟货币进行的博彩，也不违反 Finals.id 的政策。",
    "Immediately blank the token from our servers, removing our ability to keep refreshing your data.":
        "立即从我们的服务器清除该令牌，此后我们将无法继续刷新你的数据。",
    "Submitting sends your application and policy acknowledgments to Finals.id for review. Terms version: 2026-09-09.1.":
        "提交后会把申请与政策确认发送给 Finals.id 审核。条款版本：2026-09-09.1。",
}

# 译名口径保护：任何情况下不得翻译的名称（与网站脚本 PROTECT 对齐并补全）
PROTECT_EXTRA = [
    "Shockwave",  # 若为武器则需从 APP_DICT 移出，见 README 说明
]


def load_base_dict():
    """读取基础词表（纯数据，仓库自包含，无需外部脚本或 node）"""
    if not os.path.exists(BASE):
        print("警告：未找到 base-dict.json，将只使用客户端词条")
        return {}
    with open(BASE, encoding="utf-8") as f:
        return json.load(f)


def load_extra_dict():
    """读取 v2.7.0 / v2.8.x 新增界面词表与更新内容词表（dict-270.json、dict-280.json、dict-patches.json、dict-changelog.json，纯数据）"""
    out = {}
    for path in (EXTRA, EXTRA280, EXTRA_PATCH, EXTRA_CHANGELOG):
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            out.update(json.load(f))
    return out


def main():
    base = load_base_dict()
    extra = load_extra_dict()
    merged = dict(base)
    added = 0
    for k, v in APP_DICT.items():
        if k not in merged:
            added += 1
        merged[k] = v
    for k, v in extra.items():
        if k not in merged:
            added += 1
        merged[k] = v

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=1, sort_keys=True)

    print("基础词表 : %d" % len(base))
    print("客户端条目: %d" % (len(APP_DICT) + len(extra)))
    print("合并总计 : %d" % len(merged))
    print("输出     : %s" % OUT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
