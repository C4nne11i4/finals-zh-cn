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
    [/^#(\d[\d,]*) of ([\d,]+)$/, '#$1 / 共 $2']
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

    if (USER_CONTENT.test(trimmed)) return; // 玩家 ID / 俱乐部标签

    var out = translateString(raw);
    if (out !== null && out !== raw) {
      node.nodeValue = out;
      applied.set(node, out);
    }
  }

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function translateAttrs(el) {
    if (isBlocked(el)) return;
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

    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var batch = [], n;
    while ((n = walker.nextNode())) batch.push(n);
    for (var i = 0; i < batch.length; i++) translateTextNode(batch[i]);

    if (root.matches && root.matches('[placeholder],[title],[aria-label],[alt]')) translateAttrs(root);
    if (root.querySelectorAll) {
      var els = root.querySelectorAll('[placeholder],[title],[aria-label],[alt]');
      for (var j = 0; j < els.length; j++) translateAttrs(els[j]);
    }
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
    run();
    window.__FZ_OBS__ = observer;
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    var titleObserver = new MutationObserver(translateTitle);
    if (document.head) titleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
    // 调试入口
    window.__FZ_APP__ = { DICT: DICT, PROTECT: PROTECT, RULES: RULES, translateString: translateString, run: run };
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
