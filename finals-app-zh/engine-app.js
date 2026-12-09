/*
 * finals.id Companion App 汉化引擎（注入到 WebView2 页面执行）
 *
 * 设计要点
 * 1. 只改文本节点与少量属性，不重建 DOM，因此不会破坏 Preact 的渲染与交互。
 * 2. 词典由外部注入（window.__FZ_DICT），引擎自身只管匹配规则与 DOM 遍历。
 * 3. 武器名、地图名、玩家 ID、俱乐部标签一律不动，见 PROTECT 与 isBlocked。
 * 4. 客户端是单页应用，切页与卡片异步加载都会触发重渲染，故用 MutationObserver 跟随。
 */
(function () {
  'use strict';
  // 版本戳：词典或规则更新后可重新安装，避免旧引擎占位
  var rev = window.__FZ_REV__ || 'dev';
  if (window.__FZ_INSTALLED_REV__ === rev) return;
  window.__FZ_INSTALLED_REV__ = rev;
  window.__FZ_APP_INSTALLED__ = true;
  if (window.__FZ_OBS__) { try { window.__FZ_OBS__.disconnect(); } catch (e) {} }

  var DICT = window.__FZ_DICT || {};

  /* ------------------------- 保护名单：永不翻译 ------------------------- */
  var PROTECT = new Set([
    // 武器
    'AKM', 'FCAR', 'ARN-220', 'XP-54', 'M11', 'V9S', '93R', 'LH1', 'SR-84', 'SR 84',
    'M26 Matter', 'SH1900', 'KS-23', 'SA1216', 'SA 1216', 'M60', 'Lewis Gun', 'MGL32', 'MGL',
    'Sledgehammer', 'Sledge', 'Spear', 'Sword', 'Dagger', 'Dual Blades', 'Throwing Knives',
    'Recurve Bow', 'R .357', 'CL-40', 'CL40', '.50 Akimbo', 'CB-01 Repeater', 'Pike-556',
    'FAMAS', 'P90', 'BFR Titan', 'ShAK-50', 'Chimera', 'Cerberus 12GA', 'Model 1887', 'Model',
    'M134 Minigun', 'Minigun', 'Riot Shield', 'Flamethrower', 'Flame Thrower',
    // 地图
    'Bernal', 'Fangwai', 'Fortune', 'Gas', 'Galaxy', 'Kyoto', 'Las Vegas', 'Las Vegas Stadium',
    'Monaco', 'Nozomi', 'Horizon', 'Seoul', 'Skyway', 'Skyway Stadium', 'Fangwai City',
    'SYS$HORIZON', 'NOZOMI/CITADEL', 'Fortune Stadium', 'Galaxy Estates'
  ]);

  /* ------------------------- 日期与时长工具 ------------------------- */
  var MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  var MON = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';

  function fmtDate(d, m, y) {
    return y ? y + '年' + MONTHS[m] + '月' + parseInt(d, 10) + '日'
             : MONTHS[m] + '月' + parseInt(d, 10) + '日';
  }

  function to24h(h, mi, ap) {
    var hh = parseInt(h, 10);
    if (ap === 'PM' && hh !== 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    return (hh < 10 ? '0' : '') + hh + ':' + mi;
  }

  function localizeDateTail(s) {
    var m;
    m = new RegExp('^' + MON + ' (\\d{1,2}), (\\d{4})$').exec(s);
    if (m) return fmtDate(m[2], m[1], m[3]);
    m = new RegExp('^' + MON + ' (\\d{1,2}), (\\d{4}), (\\d{1,2}):(\\d{2}) (AM|PM)$').exec(s);
    if (m) return fmtDate(m[2], m[1], m[3]) + ' ' + to24h(m[4], m[5], m[6]);
    m = new RegExp('^' + MON + ' (\\d{1,2})$').exec(s);
    if (m) return fmtDate(m[2], m[1]);
    return null;
  }

  var TIERS = {
    Unranked: '未定级', Bronze: '青铜', Silver: '白银', Gold: '黄金',
    Platinum: '铂金', Diamond: '钻石', Ruby: '红宝石', Master: '大师'
  };

  /* ------------------------- 正则模板 ------------------------- */
  var RULES = [
    // ---- 模式轮换（客户端首页） ----
    [/^Until (\d{1,2}:\d{2}), next (.+)$/, '至 $1，下一张 $2'],
    [/^Until (\d{1,2}:\d{2})$/, '至 $1'],

    // ---- 列表与计数 ----
    [/^([\d,]+) players$/, '$1 名玩家'],
    [/^([\d,]+) members$/, '$1 名成员'],
    [/^([\d,]+) servers down$/, '$1 台服务器离线'],
    [/^(\d+) tracked$/, '已追踪 $1 项'],
    [/^(\d+) \/ (\d+) slots used$/, '已使用 $1 / $2 个名额'],
    [/^of (\d+) personal slots$/, '共 $1 个个人名额'],
    [/^Show (\d+) more$/, '再显示 $1 项'],

    // ---- 会话记录页 ----
    [/^(\d+) sessions?$/, '$1 次会话'],
    [/^(\d+) match(?:es)?$/, '$1 场对局'],
    [/^(\d+) of ([\d,]+) members named$/, '$2 名成员中已有 $1 人具名'],
    [/^updated just now$/, '刚刚更新'],
    [/^Updated just now$/, '刚刚更新'],
    [/^(\d+) won$/, '$1 场胜利'],
    [/^([+-][\d.]+%) vs your average$/, '较你的平均 $1'],
    // 排行榜相对位置：地图名保持英文
    [/^(Top|Bottom) (\d+)% on (.+)$/, function (side, pct, place) {
      return place + ' ' + (side === 'Top' ? '前' : '后') + ' ' + pct + '%';
    }],
    // 指标口径："Kills / match" "Combat / scored"
    [/^(.+?) \/ (scored|match)$/, function (name, kind) {
      var zh = translateString(name);
      return (zh || name) + ' / ' + (kind === 'scored' ? '得分' : '场');
    }],
    // 模式名带计数，如 "Quick Cash (180)" / "Ranked (15)"；地图名不受影响（原名回填）
    [/^(.+) \((\d+)\)$/, function (name, n) {
      var zh = translateString(name);
      return (zh || name) + '（' + n + '）';
    }],
    [/^([\d.]+)% of matches$/, '占对局 $1%'],
    [/^([\d.]+)% win$/, '胜率 $1%'],
    [/^\(Top (\d+)%\)$/, '（前 $1%）'],
    [/^\(Bottom (\d+)%\)$/, '（后 $1%）'],
    [/^Stats cover (\d+) tracked of ([\d,]+) members$/, '统计覆盖 $2 名成员中的 $1 名'],
    [/^updated (\d+)(s|m|h) ago$/, function (n, unit) {
      return n + ' ' + ({ s: '秒', m: '分钟', h: '小时' }[unit] || '') + '前更新';
    }],
    [/^(\d+)m$/, '$1 分'],

    // ---- 段位与等级 ----
    [/^LVL (\d+)$/, '等级 $1'],
    [/^(Unranked|Bronze|Silver|Gold|Platinum|Diamond|Ruby)(?: ([1-4]))?$/, function (tier, n) {
      var map = { Unranked: '未定级', Bronze: '青铜', Silver: '白银', Gold: '黄金',
                  Platinum: '铂金', Diamond: '钻石', Ruby: '红宝石' };
      return (map[tier] || tier) + (n ? ' ' + n : '');
    }],

    // ---- 起始时间 ----
    [new RegExp('^Since ' + MON + ' (\\d{1,2}), (\\d{1,2}):(\\d{2}) (AM|PM)$'), function (m, d, h, mi, ap) {
      return '自 ' + fmtDate(d, m) + ' ' + to24h(h, mi, ap);
    }],
    [/^Show (.+) board$/, '查看 $1 排行榜'],
    [/^Page (\d+)$/, '第 $1 页'],
    [/^\+(\d+) anonymous$/, '另有 $1 名匿名成员'],
    [/^(\d+) prior seasons?$/, '$1 个上赛季'],
    [/^\((\d+) prior seasons?\)$/, '（$1 个上赛季）'],
    [/^Season (\d+)$/, '第 $1 赛季'],
    [/^Season (\d+) \(live\)$/, '第 $1 赛季（进行中）'],
    [/^s(\d+)$/, '第 $1 赛季'],

    // ---- 等级 / 经验 ----
    [/^Level ([\d,]+)$/, '等级 $1'],
    [/^Lvl ([\d,]+)$/, '$1 级'],
    [/^([\d,]+) Level$/, '$1 级'],
    [/^([\d.]+[KMB]?) XP$/, '$1 经验'],

    // ---- 击杀 / 伤害效率 ----
    [/^(\d+) kills?$/, '$1 次击杀'],
    [/^([\d,]+) dpk$/, '$1 伤害/击杀'],
    [/^top (\d+)%$/, '前 $1%'],
    [/^▲ ([\d.]+) pp$/, '▲ $1 个百分点'],

    // ---- 名次 ----
    [/^(\d+)(?:st|nd|rd|th)$/, '第 $1 名'],

    // ---- 段位 ----
    [/^(Unranked|Bronze|Silver|Gold|Platinum|Diamond|Ruby|Master) (\d)$/, function (tier, n) {
      return (TIERS[tier] || tier) + ' ' + n;
    }],

    // ---- 日期 ----
    [new RegExp('^' + MON + ' (\\d{1,2}), (\\d{4})$'), function (m, d, y) { return fmtDate(d, m, y); }],
    [new RegExp('^' + MON + ' (\\d{1,2})$'), function (m, d) { return fmtDate(d, m); }],
    [new RegExp('^(\\d{1,2}) ' + MON + ' – (\\d{1,2}) ' + MON + ' (\\d{4})$'), function (d1, m1, d2, m2, y) {
      return y + '年' + MONTHS[m1] + '月' + d1 + '日 – ' + MONTHS[m2] + '月' + d2 + '日';
    }],
    // "Dec 10, 10:01 PM" / "Oct 16, 2026, 11:02 PM"
    [new RegExp('^' + MON + ' (\\d{1,2}), (\\d{1,2}):(\\d{2}) (AM|PM)$'), function (m, d, h, mi, ap) {
      return fmtDate(d, m) + ' ' + to24h(h, mi, ap);
    }],
    [new RegExp('^' + MON + ' (\\d{1,2}), (\\d{4}), (\\d{1,2}):(\\d{2}) (AM|PM)$'), function (m, d, y, h, mi, ap) {
      return fmtDate(d, m, y) + ' ' + to24h(h, mi, ap);
    }],
    // "Today 9:24 PM" / "Yesterday 9:24 PM"
    [/^(Today|Yesterday) (\d{1,2}):(\d{2}) (AM|PM)$/, function (day, h, mi, ap) {
      return (day === 'Today' ? '今天 ' : '昨天 ') + to24h(h, mi, ap);
    }],
    [/^First seen (.+)$/, function (rest) { return '首次出现 ' + (localizeDateTail(rest) || rest); }],
    [/^Last seen (.+)$/, function (rest) { return '最近出现 ' + (localizeDateTail(rest) || rest); }],
    [/^Roster refreshed (.+)$/, function (rest) { return '名单更新于 ' + (localizeDateTail(rest) || rest); }],
    [/^Updated (\d+)(s|m|h) ago$/, function (n, unit) {
      return n + ({ s: ' 秒', m: ' 分钟', h: ' 小时' }[unit] || '') + '前更新';
    }],
    [/^probed (\d+)(s|m|h) ago$/, function (n, unit) {
      return n + ({ s: ' 秒', m: ' 分钟', h: ' 小时' }[unit] || '') + '前探测';
    }],

    // ---- 时长 ----
    [/^(\d+)d (\d+)h$/, '$1 天 $2 小时'],
    [/^(\d+)h (\d+)m$/, '$1 小时 $2 分'],
    [/^(\d+)m (\d+)s$/, '$1 分 $2 秒'],
    [/^(\d+)d$/, '$1 天'],
    [/^(\d+)h$/, '$1 小时'],

    // ---- 队伍 / 署名 ----
    [/^Bearer minted for (.+)$/, function (who) { return '已为 ' + who + ' 生成会话令牌'; }],
    [/^Led by (.+)$/, function (who) { return '队长：' + who; }],
    [/^(App, API & Website|DevOps|Logo) by (@[\w.]+)$/, function (part, who) {
      var zh = { 'App, API & Website': '客户端、API 与网站', 'DevOps': '运维', 'Logo': '标志' }[part];
      return zh + '：' + who;
    }],

    // ---- 俱乐部统计口径 ----
    [/^Stats cover (\d+) tracked of (\d+) members, with (\d+) named on public leaderboards$/,
      function (a, b, c) { return '统计覆盖 ' + b + ' 名成员中的 ' + a + ' 名追踪者，其中 ' + c + ' 名出现在公开排行榜'; }],
    [/^#(\d[\d,]*) of ([\d,]+)$/, '#$1 / 共 $2'],

    // ---- 无障碍标签 / 鼠标悬停提示 ----
    // 模式轮换卡："{模式}. Current map. {地图}. Until {时刻}. {倒计时} left."
    // 即将轮换时改为 "Changing soon. … Map change imminent."
    [/^(.+?)\. Current map\. (.+?)\. (Until (.+?)\.|Changing soon\.) (.+?) left\.(?: Map change imminent\. Your next match may use the next map\.)?$/,
      function (mode, map, head, until, left) {
        var zh = DICT[mode] || mode;
        if (until) return zh + '。当前地图 ' + map + '，持续至 ' + until + '，剩余 ' + left + '。';
        return zh + '。当前地图 ' + map + '，即将轮换，剩余 ' + left + '。下一场可能已换图。';
      }],
    [/^Running win rate across tracked matches, averaged over the last (\d+)\.$/,
      '最近 $1 场被追踪对局的滚动胜率。'],
    [/^Kills per death, averaged over your last (\d+) matches\.$/, '最近 $1 场对局的场均击杀/死亡比。'],
    [/^(Support|Combat|Objective) score per match, averaged over your last (\d+)\.$/, function (kind, n) {
      var zh = { Support: '支援', Combat: '战斗', Objective: '目标' }[kind];
      return '最近 ' + n + ' 场对局的场均' + zh + '分。';
    }],
    [/^Your rank among tracked players with this weapon$/, '该武器在已追踪玩家中的排名'],
    [/^Members on this season.s ranked leaderboard\. Some have no finals\.id stats\.$/,
      '本赛季排位排行榜上的成员。其中部分成员在 finals.id 上没有数据。'],
    [/^Club tag (.+)$/, '俱乐部标签 $1'],
    [/^Results, newest first$/, '结果，最新在前'],
    [/^Match type$/, '对局类型'],
    [/^Descending\. Switch to ascending$/, '降序，点击改为升序'],
    [/^Ascending\. Switch to descending$/, '升序，点击改为降序'],
    [/^Descending$/, '降序'],
    [/^Ascending$/, '升序'],
    [/^Meta view$/, '环境视图'],
    [/^Loading RS history…$/, '正在加载排名分历史…'],
    [/^Queue$/, '队列'],
    [/^Metric$/, '指标'],
    [/^Personal key slots used$/, '个人钥匙槽位使用情况'],
    [/^Organization application form$/, '组织申请表单'],
    [/^League: (.+)$/, function (l) { return '联赛：' + (DICT[l] || l); }],
    // 武器卡无障碍摘要：名称保留原文，其余全译
    [/^(.+), weapon\. Total: Kills ([\d,.]+), Damage ([\d,.]+[kKmM]?), Per kill ([\d,.]+)(?:, Share of your kills (\d+%))?(?:, Share of your damage (\d+%))?\.(?: #([\d,]+) of ([\d,]+), Ahead of (\d+)% of players\.)?$/,
      function (name, kills, dmg, per, sk, sd, rank, total, pct) {
        var s = name + '（武器）。合计：击杀 ' + kills + '，伤害 ' + dmg + '，每次击杀 ' + per;
        if (sk) s += '，占你总击杀的 ' + sk;
        if (sd) s += '，占你总伤害的 ' + sd;
        s += '。';
        if (rank) s += '第 ' + rank + ' / 共 ' + total + ' 名，领先 ' + pct + '% 的玩家。';
        return s;
      }],
    [/^Heavy Hitters$/, '重装出击'],
    [/^The game sent no score for the matches of this session\.$/, '本场会话的对局未包含得分数据。'],
    // 会话卡摘要里的量词与缩写
    [/^(\d+) [Mm]atch(?:es)?$/, '$1 场对局'],
    [/^Match$/, '场对局'],
    [/^([\d,.]+[kKmM]?) Obj$/, '$1 目标分'],
    [/^Obj$/, '目标分'],
    [/^K\/D ([Aa]bove|[Bb]elow) your average$/, function (side) {
      return 'K/D ' + (side.toLowerCase() === 'above' ? '高于' : '低于') + '你的平均';
    }],
    [/^([Aa]bove|[Bb]elow) your average$/, function (side) {
      return (side.toLowerCase() === 'above' ? '高于' : '低于') + '你的平均';
    }]
  ];

  /* ------------------------- 翻译核心 ------------------------- */
  function translateCore(core) {
    if (PROTECT.has(core)) return null;
    if (Object.prototype.hasOwnProperty.call(DICT, core)) return DICT[core];

    for (var i = 0; i < RULES.length; i++) {
      var re = RULES[i][0];
      var rep = RULES[i][1];
      if (!re.test(core)) continue;
      var out;
      if (typeof rep === 'function') {
        out = core.replace(re, function () {
          // String.replace 回调的第 1 个参数是整段匹配，函数型替换器只需捕获组
          var args = [].slice.call(arguments, 1);
          return rep.apply(null, args);
        });
      } else {
        out = core.replace(re, rep);
      }
      if (out !== core) return out;
    }
    return null;
  }

  function translateString(raw) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    if (!m) return null;
    var core = m[2];
    if (!core) return null;
    var out = translateCore(core);
    if (out === null) return null;
    // 译文以冒号结尾时，连同原文尾部空白一起丢弃，避免 {中文：} 与 <b>@name</b> 之间出现空隙
    if (/：$/.test(out)) return m[1] + out;
    return m[1] + out + m[3];
  }

  /* 离线自测出口：node 下导出纯函数，不触碰 DOM */
  if (typeof document === 'undefined' && typeof module !== 'undefined' && module.exports) {
    module.exports = {
      DICT: DICT, RULES: RULES, PROTECT: PROTECT,
      translateCore: translateCore, translateString: translateString
    };
    return;
  }

  /* ------------------------- DOM 层 ------------------------- */
  var SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'KBD', 'SAMP',
    'SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'CANVAS'
  ]);

  // 用户内容：玩家名、俱乐部标签、玩家/俱乐部链接
  var SKIP_CLASS = /(club-tag|player-name|user-name|display-name|sk-name)/i;
  var USER_CONTENT = /(^[@#\[])|(#\d{3,})|^\[[A-Za-z0-9]{2,6}\]$/;

  function isBlocked(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (SKIP_TAGS.has(n.tagName)) return true;
      if (n.isContentEditable) return true;
      if (n.dataset && n.dataset.i18n === 'off') return true;
      if (n.closest && n.closest('canvas,svg')) return true;
      var cls = typeof n.className === 'string' ? n.className : '';
      if (cls && SKIP_CLASS.test(cls)) return true;
    }
    return false;
  }

  // 同一元素内被拆成多个文本节点的短语（如 <span>Last <i>12</i> weeks</span> 或
  // " active " + "days"）：单独看每个节点都不成词，须拼起来再翻译
  function tryTextGroup(el) {
    if (!el || el.nodeType !== 1) return false;
    var kids = el.childNodes, last = -1, i;
    for (i = 0; i < kids.length; i++) if (kids[i].nodeType === 1) last = i;
    var nodes = [];
    for (i = last + 1; i < kids.length; i++) if (kids[i].nodeType === 3) nodes.push(kids[i]);
    if (nodes.length < 2) return false;

    var joined = '';
    for (i = 0; i < nodes.length; i++) joined += nodes[i].nodeValue;
    if (!/\S/.test(joined)) return false;

    var out = translateString(joined);
    if (out === null || out === joined) return false;

    nodes[0].nodeValue = out;
    for (i = 1; i < nodes.length; i++) nodes[i].nodeValue = '';
    applied.set(nodes[0], out);
    return true;
  }

  var applied = new WeakMap();

  function translateTextNode(node) {
    if (applied.get(node) === node.nodeValue) return;
    var parent = node.parentElement;
    if (!parent || isBlocked(parent)) return;

    var raw = node.nodeValue;
    if (!raw) return;

    // 近期战绩（W/L）单字母：仅在 form/streak 容器内转换
    var trimmed = raw.trim();
    if (trimmed === 'W' || trimmed === 'L') {
      var holder = parent.closest('[class*="form"],[class*="streak"],[class*="Form"],[class*="Streak"]');
      if (holder) {
        var zhLetter = trimmed === 'W' ? '胜' : '负';
        node.nodeValue = raw.replace(trimmed, zhLetter);
        applied.set(node, node.nodeValue);
      }
      return;
    }

    // 会话卡计数：<b>2</b> Matches 里的量词单拎出来，译成「场对局」才通顺；
    // 表头里的 Matches 仍按词典作「对局」
    if (trimmed === 'Match' || trimmed === 'Matches' || trimmed === '对局') {
      // 向前取若干兄弟文本，看是否紧邻一个数字（<b>12</b> Matches 这类结构）；
      // 也处理已经被旧版词典译成「对局」的节点，便于热更新
      var acc = '', sib = node.previousSibling, guard = 0;
      while (sib && guard++ < 6 && acc.length < 12) {
        acc = (sib.textContent || '') + acc;
        sib = sib.previousSibling;
      }
      if (/(\d+)\s*$/.test(acc)) {
        node.nodeValue = raw.replace(trimmed, '场对局');
        applied.set(node, node.nodeValue);
        return;
      }
    }

    if (USER_CONTENT.test(trimmed)) {
      // 含玩家 ID 的句式：只译前后缀，名字原样保留
      var lead = /^Led by (.+)$/.exec(trimmed);
      if (lead) {
        node.nodeValue = raw.replace(trimmed, '队长：' + lead[1]);
        applied.set(node, node.nodeValue);
      }
      return;
    }

    // 父级 <p> 若是被拆断的整句，交给整句替换处理
    if (tryPhrase(parent)) return;
    // 相邻文本节点合起来才成词时，合并翻译
    if (tryTextGroup(parent)) return;

    var out = translateString(raw);
    if (out !== null && out !== raw) {
      node.nodeValue = out;
      applied.set(node, out);
      // 原文常靠 CSS text-transform 显示为大写（如 DISCORD 隐私），中文不再需要
      if (/[\u4e00-\u9fff]/.test(out)) {
        try {
          var st = window.getComputedStyle(parent);
          if (st && st.textTransform && st.textTransform !== 'none') parent.style.textTransform = 'none';
        } catch (e) { /* 忽略 */ }
      }
    }
  }

  /* --------- 整句替换：文本被内联标签（如 <b>）切断时，逐节点翻译会散架 --------- */
  var PHRASE_HTML = [
    [/sitting the server recorded/,
      '一次<b>会话</b>是服务器记录的一段连续游玩。战斗、支援与目标是整段会话的合计。雷达图各轴为该对局相对顶尖水平的表现。'],
    [/Pick rates are counted within each class/,
      '选取率按职业分别统计，而非面向全体玩家：重型武器的选取率，是它在全部重型武器选取中的占比，轻型与中型不计入。']
  ];

  function tryPhrase(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName !== 'P') return false;
    var txt = (el.textContent || '').trim();
    if (!txt || txt.length > 300) return false;
    for (var i = 0; i < PHRASE_HTML.length; i++) {
      if (!PHRASE_HTML[i][0].test(txt)) continue;
      var want = PHRASE_HTML[i][1];
      if (el.innerHTML !== want) el.innerHTML = want;
      return true;
    }
    return false;
  }

  function applyPhrases(root) {
    if (!root || !root.querySelectorAll) return;
    var els = root.querySelectorAll('p');
    for (var i = 0; i < els.length; i++) {
      try { tryPhrase(els[i]); } catch (e) { /* 忽略单点失败 */ }
    }
  }

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip', 'data-tooltip'];
  var ATTR_SEL = '[placeholder],[title],[aria-label],[alt],[data-tip],[data-tooltip]';

  function translateAttrs(el) {
    // 输入框内容属用户数据不可动，但 placeholder 等属性应翻译
    var isField = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
    if (!isField && isBlocked(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var name = ATTRS[i];
      if (!el.hasAttribute(name)) continue;
      var val = el.getAttribute(name);
      var out = translateString(val);
      if (out !== null && out !== val) el.setAttribute(name, out);
    }
  }

  function processNode(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateTextNode(root); return; }
    if (root.nodeType !== 1) return;
    if (isBlocked(root)) return;

    // 整句替换先行：否则内部文本节点被逐个翻译后，整句就无法再匹配
    applyPhrases(root);

    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var batch = [], n;
    while ((n = walker.nextNode())) batch.push(n);
    for (var i = 0; i < batch.length; i++) translateTextNode(batch[i]);

    if (root.matches && root.matches(ATTR_SEL)) translateAttrs(root);
    if (root.querySelectorAll) {
      var els = root.querySelectorAll(ATTR_SEL);
      for (var j = 0; j < els.length; j++) translateAttrs(els[j]);
    }
  }

  /* --------------- canvas 文本（ECharts 雷达图 / 日历热力图）--------------- */
  // 这些标签由图表库直接 fillText 绘制，不进入 DOM，只能拦截绘制调用
  var CANVAS_DICT = {
    'Combat': '战斗',
    'Support': '支援',
    'Objective': '目标',
    'Win%': '胜率',
    'Wins': '胜场',
    'Jan': '1月', 'Feb': '2月', 'Mar': '3月', 'Apr': '4月', 'May': '5月', 'Jun': '6月',
    'Jul': '7月', 'Aug': '8月', 'Sep': '9月', 'Oct': '10月', 'Nov': '11月', 'Dec': '12月'
  };

  function installCanvasHook() {
    if (window.__FZ_CANVAS__) return;
    var proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
    if (!proto || !proto.fillText) return;
    var orig = proto.fillText;

    proto.fillText = function (text, x, y) {
      if (typeof text === 'string' && Object.prototype.hasOwnProperty.call(CANVAS_DICT, text)) {
        var zh = CANVAS_DICT[text];
        try {
          // 中文字形比拉丁字母宽，按宽度比等比缩小字号，避免与相邻标签叠字
          var savedFont = this.font;
          var ow = this.measureText(text).width;
          var nw = this.measureText(zh).width;
          if (ow > 0 && nw > ow * 1.02) {
            var m = /(\d+(?:\.\d+)?)px/.exec(savedFont);
            if (m) this.font = savedFont.replace(m[0], (parseFloat(m[1]) * ow / nw).toFixed(2) + 'px');
          }
          var r = arguments.length > 3 ? orig.call(this, zh, x, y, arguments[3]) : orig.call(this, zh, x, y);
          this.font = savedFont;
          return r;
        } catch (e) { /* 量宽失败时退回直译 */ }
        text = zh;
      }
      return arguments.length > 3 ? orig.call(this, text, x, y, arguments[3]) : orig.call(this, text, x, y);
    };
    window.__FZ_CANVAS__ = true;

    // 图表已在注入前绘制完毕时，触发一次 resize 让 ECharts 重绘
    setTimeout(function () {
      try { window.dispatchEvent(new Event('resize')); } catch (e) { /* 忽略 */ }
    }, 400);
  }

  function translateTitle() {
    var t = document.title;
    if (t === 'Finals.id Companion App') document.title = 'Finals.id 伴侣客户端';
  }

  var pending = [], scheduled = false;
  function flush() {
    scheduled = false;
    var list = pending;
    pending = [];
    for (var i = 0; i < list.length; i++) {
      try { processNode(list[i]); } catch (e) { /* 单点失败不影响其余 */ }
    }
  }
  function schedule(node) {
    pending.push(node);
    if (scheduled) return;
    scheduled = true;
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
    else setTimeout(flush, 16);
  }

  var observer = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === 'childList') {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var node = m.addedNodes[j];
          if (node.nodeType === 1 || node.nodeType === 3) schedule(node);
        }
      } else if (m.type === 'characterData') {
        schedule(m.target);
      } else if (m.type === 'attributes') {
        // 倒计时、悬停提示等属性会被框架每秒重写，需重新翻译（译文再被覆盖也不会死循环：
        // 中文串在词典与规则里都无匹配，translateAttrs 直接返回）
        if (m.target && m.target.nodeType === 1) translateAttrs(m.target);
      }
    }
  });

  function run() {
    if (!document.body) return;
    processNode(document.body);
    translateTitle();
    if (document.documentElement.lang !== 'zh-CN') document.documentElement.lang = 'zh-CN';
  }

  function boot() {
    installCanvasHook();
    run();
    window.__FZ_OBS__ = observer;
    observer.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true,
      attributeFilter: ['aria-label', 'title', 'data-tip', 'data-tooltip', 'placeholder', 'alt']
    });
    var titleObserver = new MutationObserver(translateTitle);
    if (document.head) titleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
    // 调试入口
    window.__FZ_APP__ = { DICT: DICT, PROTECT: PROTECT, RULES: RULES, translateString: translateString, run: run };
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
