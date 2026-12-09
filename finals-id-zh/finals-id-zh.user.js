// ==UserScript==
// @name         finals.id 简体中文汉化
// @namespace    https://finals.id/
// @version      1.0.0
// @description  将 finals.id 网站界面汉化为简体中文。《终极角逐》武器名与地图名保留英文；道具、专精、模式采用国服译名。
// @author       WorkBuddy
// @match        https://finals.id/*
// @run-at       document-idle
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @noframes
// ==/UserScript==

/*
 * 设计要点（便于后续维护）
 * 1. 只做「整段文本精确匹配」或「正则模板替换」，不重建 DOM 结构，因此不会破坏布局与交互。
 * 2. 武器名、地图名被列入 PROTECT 白名单，即使误写进词典也不会被翻译，满足"枪名/地图名保持英文"的要求。
 * 3. 玩家名、俱乐部标签、用户输入内容一律跳过，避免把 ID 当词条翻译。
 * 4. 站点是 Astro + Server Islands 的局部刷新架构，因此用 MutationObserver 监听后续注入的内容。
 */

(function () {
  'use strict';

  /* ============================== 词条表 ============================== */

  // 界面文案（精确匹配，区分大小写）
  const DICT = {
    /* ---- 顶部导航 / 页脚 ---- */
    'Leaderboards': '排行榜',
    'Clubs': '俱乐部',
    'Players': '玩家',
    'Meta': '环境数据',
    'Status': '服务器状态',
    'Search players': '搜索玩家',
    'Search players…': '搜索玩家…',
    'Search players...': '搜索玩家…',
    'Search a player': '搜索玩家',
    'Log in': '登录',
    'Get the app': '获取客户端',
    'App': '客户端',
    'Home': '首页',
    'Get the Companion App': '获取桌面伴侣客户端',
    'Leaderboard': '排行榜',
    'Server status': '服务器状态',
    'Brand kit': '品牌素材',
    'Credits': '鸣谢',
    'Website, API, Backend & Desktop App': '网站、API、后端与桌面客户端',
    'DevOps': '运维',
    'Logo': '标志',
    'Explore': '探索',
    'Buy me a coffee': '请我喝杯咖啡',
    'Privacy': '隐私',
    'Privacy Policy': '隐私政策',
    'Accept': '接受',
    'Only required': '仅必要',
    'finals.id is unofficial and not affiliated with Embark Studios.':
      'finals.id 为非官方项目，与 Embark Studios 无关联。',
    'The Finals stats, leaderboards, and live server status.':
      '《终极角逐》数据统计、排行榜与实时服务器状态。',
    'This website utilizes technologies such as cookies to enable essential site functions and internal usage analytics. We do not use cookies for advertising.':
      '本站使用 Cookie 等技术来保障必要功能与内部访问统计，不会将 Cookie 用于广告。',

    /* ---- 首页 ---- */
    'Know your': '洞悉你的',
    'stats.': '战绩。',
    'All the leaderboards and weapon stats you ever wanted, tracked alongside your matches. Made by':
      '你想要的所有排行榜与武器数据，都会随对局自动记录。制作者：',
    'Available on Windows, macOS and Linux.': '支持 Windows、macOS 与 Linux。',
    'Weapons leaderboard': '武器排行榜',
    'Total': '总计',
    'Ranked': '排位',
    'Casual': '休闲',
    'Player': '玩家',
    'Kills': '击杀',
    'Damage': '伤害',
    'kills': '击杀',
    'unranked rank': '未定级徽章',
    'bronze rank': '青铜徽章',
    'silver rank': '白银徽章',
    'gold rank': '黄金徽章',
    'platinum rank': '铂金徽章',
    'diamond rank': '钻石徽章',
    'ruby rank': '红宝石徽章',

    /* ---- 排行榜 ---- */
    'Level Leaderboard': '等级排行榜',
    'Kills Leaderboard': '击杀排行榜',
    'Weapons Leaderboard': '武器排行榜',
    'Level': '等级',
    'Weapons': '武器',
    'Playtime': '游戏时长',
    'Season bests': '赛季最佳',
    'Official leaderboard mirror': '官方排行榜镜像',
    'Additional leaderboards →': '更多排行榜 →',
    'Seen': '收录',
    'Page not found': '页面不存在',
    "That page doesn't exist. Try the leaderboard or search for a player.":
      '该页面不存在。可以试试排行榜，或搜索一位玩家。',
    'This page is the official top 10,000. Places, names, scores, 24h change and win–loss records come straight from the official board, so for fully tracked players they can lag behind or differ slightly from their finals.id profile. The Seen column is finals.id\'s own data.':
      '本页为官方前 10,000 名榜单。名次、名字、分数、24 小时变化与胜负记录直接来自官方榜单，因此对已完整追踪的玩家，数据可能滞后或与其 finals.id 个人页存在细微差异。「收录」列是 finals.id 自己的数据。',

    /* ---- 环境数据（Meta） ---- */
    'Pick rate': '选取率',
    'Win rate': '胜率',
    'Mode': '模式',
    'All modes': '全部模式',
    'Cashout': '提现',
    'League': '联赛',
    'All leagues': '全部联赛',
    'Class': '体型',
    'All': '全部',
    'Light': '轻巧',
    'Medium': '中等',
    'Heavy': '壮硕',
    'Kind': '类别',
    'Gadgets': '道具',
    'Specs': '专精',
    'Window': '时间范围',
    'Season': '赛季',
    '30d': '30 天',
    '7d': '7 天',
    'Weapon pick rate': '武器选取率',
    'Gadget pick rate': '道具选取率',
    'Spec pick rate': '专精选取率',
    "Share of picks within the weapon's class. Click a map to sort by it.":
      '该武器在其所属体型选取中的占比。点击地图可按该地图排序。',
    'Picked less on this map': '在该地图上选取更少',
    'Picked more on this map': '在该地图上选取更多',
    'more': '更多',
    'Weapon': '武器',
    'All maps': '全部地图',
    'Games': '场次',

    /* ---- 俱乐部 ---- */
    'Filters': '筛选',
    'Combined RS': '综合 RS',
    'All queues': '全部队列',
    'All classes': '全部体型',
    'Volume': '场次',
    'Matches': '对局',
    'Wins': '胜场',
    'Activity': '活跃度',
    'Rates': '比率',
    'Output': '输出',
    'Deaths': '死亡',
    'Revives': '复活',
    'Scores': '得分',
    'Combat': '战斗',
    'Support': '支援',
    'Objective': '目标',
    'Avg combat': '场均战斗',
    'Avg support': '场均支援',
    'Avg objective': '场均目标',
    'Avg RS': '平均 RS',
    'Standing': '排名',
    '30 days': '30 天',
    '7 days': '7 天',
    'Any tracked': '任意有人记录',
    '3+ tracked': '≥3 人记录',
    '5+ tracked': '≥5 人记录',
    'Any matches': '任意场次',
    '10+ matches': '≥10 场',
    '25+ matches': '≥25 场',
    'all': '全部',
    'Top clubs': '顶级俱乐部',
    'Low sample means below 3 tracked or 20 matches.': '样本不足指记录人数少于 3 人或对局少于 20 场。',
    'Club': '俱乐部',
    'Win%': '胜率',
    'Tracked': '已记录',
    'low sample': '样本不足',
    'Prev': '上一页',
    'Next': '下一页',
    'Led by': '队长',
    'Rankers': '上榜人数',
    'Club rank': '俱乐部排名',
    'Team totals': '团队总计',
    'Queues': '队列',
    'Classes': '体型',
    'Win rate by day': '每日胜率',
    'Season to date': '本赛季至今',
    'daily buckets': '按天分组',
    'Roster': '成员名单',
    'Not enough days yet.': '天数还不够。',
    'No kit data for this window yet.': '该时间范围内暂无配装数据。',
    'No queue split in this window yet.': '该时间范围内暂无队列细分。',
    'No class split in this window yet.': '该时间范围内暂无体型细分。',
    'Tracked combined RS': '已记录综合 RS',
    'Tracked avg RS': '已记录平均 RS',
    'Club Stats': '俱乐部数据',

    /* ---- 个人页 ---- */
    'Outdated': '数据过期',
    'Tracking outdated': '追踪已过期',
    'Renew with the desktop helper app to keep stats updating.': '用桌面伴侣客户端续期，才能保持数据更新。',
    'General': '概览',
    'Match History': '对局记录',
    'Loadouts': '配装',
    'Other': '其他',
    'Rank': '段位',
    'Rank history': '段位历史',
    'Career': '生涯',
    'Boards': '榜单',
    'Recent matches': '最近对局',
    'Top weapons': '常用武器',
    'View all →': '查看全部 →',
    'Loading…': '加载中…',
    'Loading...': '加载中…',
    'Match history is private.': '对局记录未公开。',
    'Date': '日期',
    'RS change': 'RS 变化',
    'Placement': '名次',
    'Result': '结果',
    'Win': '胜',
    'Loss': '负',
    'Draw': '平',
    'Duration': '时长',
    'Profile privacy settings are available in the': '隐私设置可在',
    'companion app': '桌面伴侣客户端',
    'Weapon stats': '武器数据',
    'Name history': '名称记录',
    'First seen': '首次出现',
    'Rounds': '回合',
    'Time': '时长',
    'Cashed Out': '提现金额',
    'Round win rate by class': '各体型回合胜率',
    'WorldTour (legacy)': '世界巡回赛（旧版）',
    'World Tour (legacy)': '世界巡回赛（旧版）',
    'Community boards': '社区榜单',
    'Show less': '收起',
    'Environmental': '环境伤害',

    /* ---- 服务器状态 ---- */
    'Run Ping test': '运行延迟测试',
    'Servers up': '在线服务器',
    'Uptime': '在线率',
    'Avg jitter': '平均抖动',
    'Latency deviation': '延迟偏差',
    'Server': '服务器',
    'Location': '位置',
    'History': '历史',
    'Low': '最低',
    'Avg': '平均',
    'High': '最高',
    'Jitter': '抖动',
    'Down': '离线',
    'Up': '在线',
    'Europe': '欧洲',
    'North America': '北美',
    'South America': '南美',
    'Asia': '亚洲',
    'Oceania': '大洋洲',

    /* ---- 下载页 ---- */
    'Desktop Helper App': '桌面伴侣客户端',
    'Download': '下载',
    'Loading downloads…': '正在加载下载项…',
    'Desktop app built by @Tyrthurey using Tauri and Rust.':
      '桌面客户端由 @Tyrthurey 使用 Tauri 与 Rust 构建。',
    'How it works': '工作原理',
    'Privacy Notice': '隐私声明',
    'Download and install the helper app for your OS.': '下载并安装适用于你操作系统的伴侣客户端。',
    'Make sure Steam is running and you are logged in.': '确保 Steam 正在运行且已登录。',
    'Launch the helper.': '启动伴侣客户端。',
    'Congratulations! Your data is now synced for the next 24 hours.': '完成，你的数据已同步，24 小时内有效。',
    'Please keep the helper running in the background to automatically renew that timer. This is a limitation of the methods we use to get the data, and unfortunately cannot be bypassed, or we would have done so already.':
      '请让伴侣客户端在后台保持运行，以自动续期。这是我们获取数据的方式带来的限制，无法绕过，否则我们早就解决了。',
    'The app does not inject into the game or modify any files, needs no elevated permissions, and can be quit at any time.':
      '该客户端不会注入游戏或修改任何文件，不需要管理员权限，可随时退出。',
    'The finals.id helper app runs in the background alongside Steam on your PC, Mac, or Linux device. If you want to keep your data up to date, you need to keep this running in the background, or open it once every 24 hours, since that is how long we can use a login token before it expires. With it, you will be able to see detailed weapon stats, win rates, and match history, among other things.':
      'finals.id 伴侣客户端会在 PC、Mac 或 Linux 上与 Steam 一同在后台运行。若要保持数据最新，需要让它常驻后台，或每 24 小时打开一次——登录令牌的有效期就是这么久。有了它，你才能查看详细的武器数据、胜率与对局记录等内容。',
    'Unfortunately, due to limitations imposed by the Embark data API, the helper is our only method to get this data. Every release is run through an automated VirusTotal scan, the results of which are appended to each release and are available for your perusal.':
      '遗憾的是，受 Embark 数据 API 的限制，伴侣客户端是我们获取这些数据的唯一途径。每个版本都会经过 VirusTotal 自动扫描，扫描结果会附在每个版本下，供你查阅。',

    /* ---- 登录页 ---- */
    'Sign in with Steam to manage your privacy, and connect your Discord account.':
      '用 Steam 登录即可管理隐私设置，并绑定 Discord 账号。',
    'Continue with Steam': '使用 Steam 继续',
    'We only read your public Steam ID to match your Finals account.':
      '我们只读取你的公开 Steam ID，用于匹配你的《终极角逐》账号。',

    /* ---- 模式（榜单分区） ---- */
    'World Tour': '世界巡回赛',
    'Quick Cash': '快速提现',
    'Power Shift': '平台争霸',
    'Team Deathmatch': '团队死斗',

    /* ---- 专精（国服译名） ---- */
    'Cloaking Device': '隐形装置',
    'Evasive Dash': '闪避冲刺',
    'Grappling Hook': '爪钩',
    'True Sight': '真实视觉',
    'Healing Beam': '治疗射线',
    'Guardian Turret': '护卫炮塔',
    'Recon Senses': '斥候直觉',
    'Dematerializer': '物质虚化器',
    "Charge'N'Slam": '冲撞与砸击',
    "Charge 'n' Slam": '冲撞与砸击',
    "Charge'N' Slam": '冲撞与砸击',
    'Goo Gun': '粘胶枪',
    'Mesh Shield': '网格护盾',
    'Winch Claw': '铰链铁爪',

    /* ---- 道具（国服译名） ---- */
    'Defibrillator': '除颤器',
    'Defib': '除颤器',
    'Jump Pad': '跳板',
    'Jump PAD': '跳板',
    'Dome Shield': '球形护盾',
    'Breach Charge': '破壁炸药',
    'Vanishing Bomb': '匿踪炸弹',
    'Sonar Grenade': '声呐手榴弹',
    'Thermal Vision': '热成像仪',
    'Glitch Trap': '紊乱陷阱',
    'Glitch Grenade': '紊乱手榴弹',
    'Explosive Mine': '爆炸地雷',
    'Gas Mine': '毒气地雷',
    'GAS Mine': '毒气地雷',
    'Pyro Mine': '燃烧地雷',
    'Frag Grenade': '破片手榴弹',
    'Frag Nade': '破片手榴弹',
    'Pyro Grenade': '燃烧手榴弹',
    'Pyro Nade': '燃烧手榴弹',
    'Gas Grenade': '毒气手榴弹',
    'GAS Nade': '毒气手榴弹',
    'Smoke Grenade': '烟雾手榴弹',
    'Flashbang': '闪光手榴弹',
    'Goo Grenade': '粘胶手榴弹',
    'Anti-Gravity Cube': '反重力立方体',
    'Antigravity Cube': '反重力立方体',
    'Gateway': '传送门',
    'Translocator': '传送器',
    'Tracking Dart': '追踪飞镖',
    'Proximity Sensor': '接近传感器',
    'Thermal Bore': '热能钻孔器',
    'Nullifier': '无效化器',
    'Mimic Device': '拟态装置',
    'Data Reshaper': '数据重塑器',
    'H+ Infuser': 'H+ 灌注器',
    'Healing Emitter': '治疗放射器',
    'Barricade': '路障',
    'Gravity Vortex': '重力漩涡',
    'Lockbolt Launcher': '锁链弩发射器',
    'Motion Sensor': '动作传感器',
    'Turret': '炮塔'
  };

  // 可选词条：属于限时活动模式，国服暂无稳定译名，默认不启用。
  // 需要时把 CONFIG.optionalEvents 改为 true，或直接并进上面的 DICT。
  const OPTIONAL_DICT = {
    'Bank It': '存钱模式',
    'Cash Ball': '现金球',
    'Point Break': '破点',
    'Ghoul Rush': '亡灵冲刺',
    'Heaven or Else': '天堂或地狱',
    'Heavy Hitters': '重型选手',
    'Starlight Hollow': '星光谷',
    'Sponsor': '赞助赛'
  };

  // 运行时保护：以下名称永不翻译（武器名、地图名、地图地点变体）
  const PROTECT = new Set([
    // 武器
    'AKM', 'FCAR', 'ARN-220', 'XP-54', 'M11', 'V9S', '93R', 'LH1', 'SR-84', 'SR 84',
    'M26 Matter', 'SH1900', 'KS-23', 'SA1216', 'SA 1216', 'M60', 'Lewis Gun', 'MGL32', 'MGL',
    'Sledgehammer', 'Sledge', 'Spear', 'Sword', 'Dagger', 'Dual Blades', 'Throwing Knives',
    'Recurve Bow', 'R .357', 'CL-40', 'CL40', '.50 Akimbo', 'CB-01 Repeater', 'Pike-556',
    'FAMAS', 'P90', 'BFR Titan', 'ShAK-50', 'Chimera', 'Cerberus 12GA', 'Model 1887', 'Model',
    'M134 Minigun', 'Minigun', 'Riot Shield', 'Flamethrower', 'Flame Thrower',
    // 地图
    'Bernal', 'Fangwai', 'Fortune', 'Galaxy', 'Kyoto', 'Las Vegas', 'Las Vegas Stadium',
    'Monaco', 'Nozomi', 'Horizon', 'Seoul', 'Skyway', 'Skyway Stadium', 'Fangwai City'
  ]);

  /* ============================== 正则模板 ============================== */

  const MONTHS = {
    Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
    Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12
  };
  const MON = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';

  function fmtDate(d, m, y) {
    const month = MONTHS[m];
    const day = parseInt(d, 10);
    return y ? `${y}年${month}月${day}日` : `${month}月${day}日`;
  }

  // 把 "Oct 16, 2026" / "Oct 16" 之类的日期尾巴本地化；无法识别时原样返回
  function localizeDateTail(s) {
    let m = new RegExp(`^${MON} (\\d{1,2}), (\\d{4})$`).exec(s);
    if (m) return fmtDate(m[2], m[1], m[3]);
    m = new RegExp(`^${MON} (\\d{1,2}), (\\d{4}), (\\d{1,2}):(\\d{2}) (AM|PM)$`).exec(s);
    if (m) return `${fmtDate(m[2], m[1], m[3])} ${m[6] === 'PM' ? '下午' : '上午'}${m[4]}:${m[5]}`;
    m = new RegExp(`^${MON} (\\d{1,2})$`).exec(s);
    if (m) return fmtDate(m[2], m[1]);
    return null;
  }

  // [正则, 替换值或函数]；按顺序匹配，命中即返回
  const RULES = [
    // 列表与计数
    [/^([\d,]+) players$/, '$1 名玩家'],
    [/^([\d,]+) members$/, '$1 名成员'],
    [/^([\d,]+) servers down$/, '$1 台服务器离线'],
    [/^probed (\d+)(s|m|h) ago$/, (...m) => {
      const unit = { s: '秒', m: '分钟', h: '小时' }[m[2]] || '';
      return `${m[1]} ${unit}前探测`;
    }],
    [/^probed (.+) ago$/, '$1前探测'],
    [/^Show (\d+) more$/, '再显示 $1 项'],
    [/^Show (.+) board$/, '查看 $1 排行榜'],
    [/^Page (\d+)$/, '第 $1 页'],
    [/^\+(\d+) anonymous$/, '另有 $1 名匿名成员'],
    [/^(\d+) prior seasons?$/, '$1 个上赛季'],
    [/^\((\d+) prior seasons?\)$/, '（$1 个上赛季）'],
    [/^Season (\d+)$/, '第 $1 赛季'],
    [/^Season (\d+) \(live\)$/, '第 $1 赛季（进行中）'],
    [/^s(\d+)$/, '第 $1 赛季'],

    // 等级 / 经验
    [/^Level ([\d,]+)$/, '等级 $1'],
    [/^([\d,]+) Level$/, '$1 级'],
    [/^([\d.]+[KMB]?) XP$/, '$1 经验'],

    // 名次
    [/^(\d+)(?:st|nd|rd|th)$/, '第 $1 名'],

    // 日期
    [new RegExp(`^${MON} (\\d{1,2}), (\\d{4})$`), (...m) => fmtDate(m[2], m[1], m[3])],
    [new RegExp(`^${MON} (\\d{1,2})$`), (...m) => fmtDate(m[2], m[1])],
    [new RegExp(`^(\\d{1,2}) ${MON} – (\\d{1,2}) ${MON} (\\d{4})$`), (...m) =>
      `${m[5]}年${MONTHS[m[2]]}月${m[1]}日 – ${MONTHS[m[4]]}月${m[3]}日`],
    [/^First seen (.+)$/, (...m) => `首次出现 ${localizeDateTail(m[1]) || m[1]}`],
    [/^Last seen (.+)$/, (...m) => `最近出现 ${localizeDateTail(m[1]) || m[1]}`],
    [/^Roster refreshed (.+)$/, (...m) => `名单更新于 ${localizeDateTail(m[1]) || m[1]}`],
    [/^as (.+)$/, '（当时名称：$1）'],

    // 时长
    [/^(\d+)d (\d+)h$/, '$1 天 $2 小时'],
    [/^(\d+)d$/, '$1 天'],
    [/^(\d+)h$/, '$1 小时'],

    // 俱乐部统计口径
    [/^Stats cover (\d+) tracked of (\d+) members, with (\d+) named on public leaderboards$/, (...m) =>
      `统计覆盖 ${m[2]} 名成员中的 ${m[1]} 名追踪者，其中 ${m[3]} 名出现在公开排行榜`],

    // 排行榜表头/页脚常见组合
    [/^#(\d[\d,]*) of ([\d,]+)$/, '#$1 / 共 $2']
  ];

  // 页面标题（document.title）
  const TITLE_RULES = [
    [/^finals\.id \| THE FINALS Stats Tracker & Leaderboards$/, 'finals.id | 《终极角逐》数据统计与排行榜'],
    [/^THE FINALS Stats Tracker & Leaderboards \| finals\.id$/, '《终极角逐》数据统计与排行榜 | finals.id'],
    [/^THE FINALS Meta: Weapon, Gadget & Spec Pick Rates \| finals\.id$/, '《终极角逐》环境数据：武器、道具与专精选取率 | finals.id'],
    [/^THE FINALS Server Status & Latency \| finals\.id$/, '《终极角逐》服务器状态与延迟 | finals.id'],
    [/^THE FINALS Ranked Leaderboard \| finals\.id$/, '《终极角逐》排位排行榜 | finals.id'],
    [/^THE FINALS Club Stats \| finals\.id$/, '《终极角逐》俱乐部数据 | finals.id'],
    [/^Download the finals\.id Tracker App for THE FINALS \| finals\.id$/, '下载 finals.id 桌面伴侣客户端 | finals.id'],
    [/^Log in \| finals\.id$/, '登录 | finals.id'],
    [/^(Level|Kills|Weapons|Playtime) Leaderboard \| THE FINALS \| finals\.id$/, (...m) => {
      const map = { Level: '等级', Kills: '击杀', Weapons: '武器', Playtime: '游戏时长' };
      return `${map[m[1]]}排行榜 | 《终极角逐》 | finals.id`;
    }],
    [/^(.*?) \| THE FINALS Stats, Rank & RS \| finals\.id$/, '$1 | 《终极角逐》数据、段位与 RS | finals.id']
  ];

  /* ============================== 翻译核心 ============================== */

  const CONFIG = {
    optionalEvents: false // 设为 true 可启用限时活动模式的译名
  };

  function lookup(core) {
    if (PROTECT.has(core)) return null;                 // 武器/地图名一律不动
    if (Object.prototype.hasOwnProperty.call(DICT, core)) return DICT[core];
    if (CONFIG.optionalEvents && Object.prototype.hasOwnProperty.call(OPTIONAL_DICT, core)) {
      return OPTIONAL_DICT[core];
    }
    return null;
  }

  function translateCore(core) {
    const hit = lookup(core);
    if (hit !== null && hit !== undefined) return hit;

    for (let i = 0; i < RULES.length; i++) {
      const re = RULES[i][0];
      if (!re.test(core)) continue;
      const rep = RULES[i][1];
      const out = core.replace(re, rep);
      if (out !== core) return out;
    }
    return null;
  }

  // 保留首尾空白，仅翻译语义部分
  function translateString(raw) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    if (!m) return null;
    const core = m[2];
    if (!core) return null;
    const out = translateCore(core);
    return out === null ? null : m[1] + out + m[3];
  }

  /* ============================== DOM 层 ============================== */

  // 纯函数导出：便于离线自测，不影响浏览器运行
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { DICT, OPTIONAL_DICT, PROTECT, RULES, TITLE_RULES, translateCore, translateString, CONFIG };
    }
    return;
  }

  const ENABLED_KEY = 'finalsIdZh:enabled';

  function storeGet(key, fallback) {
    try {
      if (typeof GM_getValue === 'function') return GM_getValue(key, fallback);
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }

  function storeSet(key, value) {
    try {
      if (typeof GM_setValue === 'function') { GM_setValue(key, value); return; }
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* 忽略存储失败 */ }
  }

  const isDisabled = storeGet(ENABLED_KEY, false) === true;

  // 菜单项无论启用与否都注册，便于随时来回切换
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand(isDisabled ? '启用汉化（刷新后生效）' : '关闭汉化（刷新后生效）', function () {
      storeSet(ENABLED_KEY, !isDisabled);
      location.reload();
    });
  }

  if (isDisabled) return;

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'KBD', 'SAMP',
    'SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'CANVAS'
  ]);

  // 用户内容与可交互输入区域不翻译
  const SKIP_CLASS = /(username|club-tag|sk-name|name-wrap|player-name|user-name|display-name)/i;

  function isBlocked(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (SKIP_TAGS.has(n.tagName)) return true;
      if (n.isContentEditable) return true;
      if (n.dataset && n.dataset.i18n === 'off') return true;
      if (n.tagName === 'A') {
        const href = n.getAttribute('href') || '';
        if (/^\/(player|club)\//.test(href)) return true;
      }
      const cls = typeof n.className === 'string' ? n.className : '';
      if (cls && SKIP_CLASS.test(cls)) return true;
    }
    return false;
  }

  const applied = new WeakMap(); // Text -> 已写入的值，避免观察器自激

  function translateTextNode(node) {
    if (applied.get(node) === node.nodeValue) return;
    const parent = node.parentElement;
    if (!parent || isBlocked(parent)) return;
    const out = translateString(node.nodeValue);
    if (out !== null && out !== node.nodeValue) {
      node.nodeValue = out;
      applied.set(node, out);
    }
  }

  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function translateAttrs(el) {
    if (isBlocked(el)) return;
    for (let i = 0; i < ATTRS.length; i++) {
      const name = ATTRS[i];
      if (!el.hasAttribute(name)) continue;
      const out = translateString(el.getAttribute(name));
      if (out !== null && out !== el.getAttribute(name)) el.setAttribute(name, out);
    }
  }

  function processNode(root) {
    if (!root) return;

    if (root.nodeType === Node.TEXT_NODE) {
      translateTextNode(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    if (isBlocked(root)) return;

    // 文本节点
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const batch = [];
    let n;
    while ((n = walker.nextNode())) batch.push(n);
    for (let i = 0; i < batch.length; i++) translateTextNode(batch[i]);

    // 属性
    if (root.matches && root.matches('[placeholder],[title],[aria-label],[alt]')) translateAttrs(root);
    if (root.querySelectorAll) {
      const els = root.querySelectorAll('[placeholder],[title],[aria-label],[alt]');
      for (let i = 0; i < els.length; i++) translateAttrs(els[i]);
    }
  }

  function translateTitle() {
    const t = document.title;
    for (let i = 0; i < TITLE_RULES.length; i++) {
      const re = TITLE_RULES[i][0];
      if (re.test(t)) {
        const rep = TITLE_RULES[i][1];
        const next = t.replace(re, rep);
        if (next !== t) document.title = next;
        return;
      }
    }
  }

  function run() {
    processNode(document.body);
    translateTitle();
    if (document.documentElement.lang !== 'zh-CN') document.documentElement.lang = 'zh-CN';
  }

  // 批量处理：合并同一帧内的多次变更
  let pending = [];
  let scheduled = false;

  function flush() {
    scheduled = false;
    const list = pending;
    pending = [];
    for (let i = 0; i < list.length; i++) {
      try { processNode(list[i]); } catch (e) { /* 单点失败不影响其余 */ }
    }
  }

  function schedule(node) {
    pending.push(node);
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(flush);
  }

  const observer = new MutationObserver(function (mutations) {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'childList') {
        for (let j = 0; j < m.addedNodes.length; j++) {
          const node = m.addedNodes[j];
          if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) schedule(node);
        }
      } else if (m.type === 'characterData') {
        schedule(m.target);
      }
    }
  });

  function boot() {
    run();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    // 站点使用 Astro 客户端路由：切页后内容与标题都会更换
    const titleObserver = new MutationObserver(function () { translateTitle(); });
    if (document.head) {
      titleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
    }
    document.addEventListener('astro:page-load', function () { run(); });
    document.addEventListener('astro:after-swap', function () { run(); });

    // 调试入口
    window.__finalsIdZh = { DICT, OPTIONAL_DICT, PROTECT, translateCore, translateString };
  }

  if (document.body) {
    boot();
  } else {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  }
})();
