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
  var FULL_MONTHS = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8,
                      September: 9, October: 10, November: 11, December: 12 };
  var WEEKDAYS = { Sunday: '周日', Monday: '周一', Tuesday: '周二', Wednesday: '周三',
                   Thursday: '周四', Friday: '周五', Saturday: '周六' };
  function zhWeekday(w) { return WEEKDAYS[w] || w; }
  // "on Monday 22" / "on Monday 22 Dec" / "on December 22"（v2.8 排队时间后缀）
  function zhOnDate(w1, d, mon) {
    var dd = parseInt(d, 10);
    if (mon) {
      if (FULL_MONTHS[w1]) return FULL_MONTHS[w1] + '月' + dd + '日';
      return MONTHS[mon] + '月' + dd + '日 ' + zhWeekday(w1);
    }
    if (FULL_MONTHS[w1]) return FULL_MONTHS[w1] + '月' + dd + '日';
    return zhWeekday(w1) + ' ' + dd + '日';
  }

  function fmtDate(d, m, y) {
    return y ? y + '年' + MONTHS[m] + '月' + parseInt(d, 10) + '日'
             : MONTHS[m] + '月' + parseInt(d, 10) + '日';
  }

  function fmtRange(d1, m1, d2, m2, y) {
    return y + '年' + MONTHS[m1] + '月' + parseInt(d1, 10) + '日至' + MONTHS[m2] + '月' + parseInt(d2, 10) + '日';
  }

  function to24h(h, mi, ap) {
    var hh = parseInt(h, 10);
    if (ap === 'PM' && hh !== 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    return (hh < 10 ? '0' : '') + hh + ':' + mi;
  }

  // 把英文时长短语转成中文（队列 / 邀请 / 禁赛提示里由 JS 直接拼接）
  function zhDur(s) {
    return String(s)
      .replace(/\bjust now\b/g, '刚刚')
      .replace(/\b(\d+) months?\b/g, '$1 个月')
      .replace(/\b(\d+) weeks?\b/g, '$1 周')
      .replace(/\b(\d+) days?\b/g, '$1 天')
      .replace(/\b(\d+) hours?\b/g, '$1 小时')
      .replace(/\b(\d+) minutes?\b/g, '$1 分钟')
      .replace(/\b(\d+) seconds?\b/g, '$1 秒')
      .replace(/(\d+)\s*h\b/g, '$1 小时')
      .replace(/(\d+)\s*min\b/g, '$1 分钟')
      .replace(/(\d+)\s*s\b/g, '$1 秒')
      .replace(/(\d+)\s*d\b/g, '$1 天');
  }
  function zhTime(s) {
    var t = String(s), m;
    // "8:40 PM" / "8:40 PM tomorrow" / "8:40 PM on Monday 22 Dec"
    m = /^(\d{1,2}):(\d{2}) (AM|PM)(?: (tomorrow)| on ([A-Z][a-z]+) (\d{1,2})(?: ([A-Z][a-z]{2}))?)?$/.exec(t);
    if (m) {
      var hm = to24h(m[1], m[2], m[3]);
      if (m[4]) return '明天 ' + hm;
      if (m[5]) return zhOnDate(m[5], m[6], m[7]) + ' ' + hm;
      return hm;
    }
    m = /^(\d{1,2}):(\d{2})$/.exec(t);
    if (m) return t;
    m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{1,2}):(\d{2}) (AM|PM)$/.exec(t);
    if (m) return MONTHS[m[1]] + '月' + parseInt(m[2], 10) + '日 ' + to24h(m[3], m[4], m[5]);
    // "tomorrow at 8:40 PM" / "in 2 hours at 8:40 PM" / "on Monday 22 at 8:40 PM"
    m = /^tomorrow at (.+)$/.exec(t);
    if (m) return '明天 ' + zhTime(m[1]);
    m = /^in (.+?) at (.+)$/.exec(t);
    if (m) return zhDur(m[1]) + '后 ' + zhTime(m[2]);
    m = /^on ([A-Z][a-z]+) (\d{1,2})(?: ([A-Z][a-z]{2}))? at (.+)$/.exec(t);
    if (m) return zhOnDate(m[1], m[2], m[3]) + ' ' + zhTime(m[4]);
    if (/^[A-Z][a-z]{2} \d{1,2}$/.test(t)) {
      var r = localizeDateTail(t);
      if (r) return r;
    }
    if (/^in /.test(t)) return zhDur(t.replace(/^in /, '')) + '后';
    return zhDur(t);
  }
  function zhEmbed(s) {
    var r = translateString(s);
    return r === null ? s : r;
  }

  function localizeDateTail(s) {
    var m;
    m = new RegExp('^' + MON + ' (\\d{1,2}), (\\d{4})$').exec(s);
    if (m) return fmtDate(m[2], m[1], m[3]);
    m = new RegExp('^' + MON + ' (\\d{1,2}), (\\d{4}), (\\d{1,2}):(\\d{2}) (AM|PM)$').exec(s);
    if (m) return fmtDate(m[2], m[1], m[3]) + ' ' + to24h(m[4], m[5], m[6]);
    m = new RegExp('^' + MON + ' (\\d{1,2}), (\\d{1,2}):(\\d{2}) (AM|PM)$').exec(s);
    if (m) return fmtDate(m[2], m[1]) + ' ' + to24h(m[3], m[4], m[5]);
    m = new RegExp('^' + MON + ' (\\d{1,2})$').exec(s);
    if (m) return fmtDate(m[2], m[1]);
    return null;
  }

  var TIERS = {
    Unranked: '未定级', Bronze: '青铜', Silver: '白银', Gold: '黄金',
    Platinum: '铂金', Diamond: '钻石', Ruby: '红宝石', Master: '大师'
  };

  /* ------------------------- 正则模板 ------------------------- */
  function zhRegion(s) {
    var r = zhEmbed(s);
    return r === null ? s : r;
  }
  function zhNames(s) {
    return zhRegion(s).replace(/\bA player\b/g, '某玩家');
  }
  var CLASS_ZH = { light: '轻巧', medium: '中等', heavy: '壮硕', any: '任意' };
  function zhClassList(s) {
    if (!s) return s;
    return String(s).replace(/\b(light|medium|heavy) and (light|medium|heavy)\b/gi, function (w, a, b) {
      return (CLASS_ZH[a.toLowerCase()] || a) + '与' + (CLASS_ZH[b.toLowerCase()] || b);
    }).replace(/\b(light|medium|heavy)\b/gi, function (w, c) {
      return CLASS_ZH[c.toLowerCase()] || w;
    }).replace(/\bany class\b/gi, '任意体型');
  }
  function zhLeague(s) {
    var map = { Ruby: '红宝石', Diamond: '钻石', Platinum: '铂金', Gold: '黄金', Silver: '白银', Bronze: '青铜', Unranked: '未定级', Master: '大师' };
    if (s === 'All leagues') return '全部联赛';
    var m = /^(.+?) and (above|below)$/.exec(s);
    if (m) return (map[m[1]] || m[1]) + (m[2] === 'above' ? '及以上' : '及以下');
    return map[s] || s;
  }
  function zhMode(s) {
    var r = zhEmbed(s);
    return r === null ? s : r;
  }
  function zhPool(s) {
    if (s === 'Everyone') return '所有人';
    var m = /^Everyone in (.+?)(?:, (.+))?$/.exec(s);
    if (m) return zhMode(m[1]) + '的所有人' + (m[2] ? '（' + zhLeague(m[2]) + '）' : '');
    return s;
  }

  function zhUploadList(s) {
    return String(s).split(/,\s*/).map(function (part) {
      var m = /^(\d+) (accepted|rejected|being read)$/.exec(part);
      if (!m) return zhEmbed(part) || part;
      var w = { accepted: '已接受', rejected: '已拒绝', 'being read': '读取中' }[m[2]];
      return w + ' ' + m[1];
    }).join('，');
  }

  function zhRel(t) {
    var mh = /^(\d+) h(?: (\d+) min)?$/.exec(t);
    if (mh) return mh[1] + ' 小时' + (mh[2] ? ' ' + mh[2] + ' 分' : '') + '后';
    var mm = /^(\d+) min$/.exec(t);
    if (mm) return mm[1] + ' 分钟后';
    var md = /^(\d+) days?$/.exec(t);
    if (md) return md[1] + ' 天后';
    return t + '后';
  }
  function zhUpNext(s) {
    return String(s).split(', ').map(function (it) {
      var m = /^(.+) in (.+)$/.exec(it);
      if (!m) return it;
      return m[1] + '（' + zhRel(m[2]) + '）';
    }).join('，');
  }
  function zhCap(s) {
    var r = zhEmbed(s);
    if (r !== null) return r;
    var parts = String(s).split(/, | & /), out = [];
    for (var i = 0; i < parts.length; i++) {
      var z = zhEmbed(parts[i]);
      out.push(z === null ? parts[i] : z);
    }
    return out.length > 1 ? out.slice(0, -1).join('、') + '与' + out[out.length - 1] : out[0];
  }

  var RULES = [
    /* ================= v2.8.0 新增 / 修正 ================= */
    // ---- 排队窗口 / 地区 ----
    [/^Open now until (.+)$/, function (t) { return '现在开放至 ' + zhTime(t); }],
    [/^(Solos|Trios|Queue|The queue) closed$/, function (w) { return (w === 'The queue' ? '排队' : zhRegion(w)) + '已关闭'; }],
    [/^The queue opens soon$/, '排队即将开放'],
    [/^(.+) opens soon$/, function (w) { return zhRegion(w) + '即将开放'; }],
    [/^The queue opens at (.+?)(?: (tomorrow|on [A-Z][a-z]+ \d{1,2}(?: [A-Z][a-z]{2})?))?\.$/, function (t, suf) {
      return '排队将在 ' + (suf ? zhTime(t + ' ' + suf) : zhTime(t)) + ' 开启。';
    }],
    [/^The queue is going to open at (.+?)(?: (tomorrow|on [A-Z][a-z]+ \d{1,2}(?: [A-Z][a-z]{2})?))?\.$/, function (t, suf) {
      return '排队将在 ' + (suf ? zhTime(t + ' ' + suf) : zhTime(t)) + ' 开启。';
    }],
    [/^(.+) opens at (.+?)(?: (tomorrow|on [A-Z][a-z]+ \d{1,2}(?: [A-Z][a-z]{2})?))?\.$/, function (w, t, suf) {
      return zhRegion(w) + '将于' + (suf ? zhTime(t + ' ' + suf) : zhTime(t)) + '开放。';
    }],
    [/^Next queue window starts at (.+?)(?: (tomorrow|on [A-Z][a-z]+ \d{1,2}(?: [A-Z][a-z]{2})?))?\.$/, function (t, suf) {
      return '下一个排队窗口将于' + (suf ? zhTime(t + ' ' + suf) : zhTime(t)) + '开始。';
    }],
    [/^The next (Solos |Trios |)queue window opens (.+)\.$/, function (q, t) {
      return '下一个' + (q ? zhRegion(q.trim()) : '') + '排队窗口将于' + zhTime(t) + '开启。';
    }],
    [/^(Solos|Trios) in (.+)$/, function (q, r) { return zhRegion(q) + '（' + zhRegion(r) + '）'; }],
    [/^Coming (Solos |Trios |)queue windows in (.+)$/, function (q, r) {
      return '即将到来的' + (q ? zhRegion(q.trim()) : '') + '排队窗口（' + zhRegion(r) + '）';
    }],
    [/^No queue window is scheduled for (.+)\.$/, function (q) { return '未排定' + zhRegion(q) + '的排队窗口。'; }],
    [/^(.+) has no queue windows in (.+) now\. New windows show here\.$/, function (w, r) {
      return zhRegion(w) + '目前在 ' + zhRegion(r) + ' 没有排队窗口。新窗口会显示在这里。';
    }],
    [/^(.+) has no queue windows now\. New windows show here\.$/, function (w) {
      return zhRegion(w) + '目前没有排队窗口。新窗口会显示在这里。';
    }],
    [/^(.+) closes in (.+)$/, function (w, d) { return zhRegion(w) + '将在 ' + zhDur(d) + '后关闭'; }],
    [/^(.+) is open until (.+)\. You can queue there by changing your region, but beware of ping issues\.$/, function (r, t) {
      return zhRegion(r) + ' 开放至 ' + zhTime(t) + '。你可以切换地区前往排队，但请注意网络延迟问题。';
    }],
    [/^(.+) is open\. You can queue there by changing your region, but beware of ping issues\.$/, function (r) {
      return zhRegion(r) + ' 已开放。你可以切换地区前往排队，但请注意网络延迟问题。';
    }],
    [/^(.+) open until (.+)$/, function (w, t) { return zhRegion(w) + ' 开放至 ' + zhTime(t); }],
    [/^(.+?) (?:is|are) ready in (.+?)\. Pick the same region to queue together\.$/, function (who, r) {
      return zhNames(who) + ' 已在 ' + zhRegion(r) + ' 准备就绪。请选择同一地区以便一起排队。';
    }],
    [/^(\d+) of (\d+) ready$/, '$1 / $2 已准备'],

    // ---- 名次 / 排名变化 ----
    [/^(\d+)(?:st|nd|rd|th)\s*[-–]\s*(\d+)(?:st|nd|rd|th)$/, '第 $1–$2 名'],
    [/^up (\d+) places? in 24 h$/, '24 小时内上升 $1 名'],
    [/^down (\d+) places? in 24 h$/, '24 小时内下降 $1 名'],
    [/^no change in 24 h$/, '24 小时内无变化'],
    [/^no change$/, '无变化'],

    // ---- 相对时间 / 时区 / 日期格式 ----
    [/^[Uu]pdated (\d+)d ago$/, '$1 天前更新'],
    [new RegExp('^[Uu]pdated ' + MON + ' (\\d{1,2})$'), function (m, d) { return fmtDate(d, m) + ' 更新'; }],
    [/^(\d+) hours?$/, function (n) { return n + ' 小时'; }],
    [/^Time zone: (.+)$/, '时区：$1'],
    [/^(\d{1,2}):(\d{2}) to (\d{1,2}):(\d{2})$/, '$1:$2 至 $3:$4'],
    [/^(\d+) to (\d+) ms$/, '$1 至 $2 毫秒'],
    [/^(\d+)-player party$/, '$1 人小队'],
    [new RegExp('^You can change (your name|it) again on (\\d{1,2}) ([A-Z][a-z]+)(?: (\\d{4}))?\\.$'), function (what, d, mon, y) {
      var mm = FULL_MONTHS[mon];
      var date = (y ? y + '年' : '') + (mm ? mm + '月' : mon + ' ') + parseInt(d, 10) + (mm ? '日' : '');
      return '你可以在 ' + date + (what === 'your name' ? ' 再次更改名字。' : ' 再次更改。');
    }],
    [/^Too many requests\. Try again in (\d+) seconds?\.$/, function (n) { return '请求过于频繁，请在 ' + n + ' 秒后重试。'; }],
    [/^in (.+?) at (.+)$/, function (d, t) { return zhDur(d) + '后 ' + zhTime(t); }],
    [/^tomorrow at (.+)$/, function (t) { return '明天 ' + zhTime(t); }],
    [/^on ([A-Z][a-z]+) (\d{1,2})(?: ([A-Z][a-z]{2}))? at (.+)$/, function (w, d, m, t) {
      return zhOnDate(w, d, m) + ' ' + zhTime(t);
    }],

    // ---- 提示 / 错误 / 对比度 ----
    [/^Linked as (.+)$/, '已关联为 $1'],
    [/^Link (Discord|Twitch)$/, '关联 $1'],
    [/^Couldn't sign out\. Check your connection and try again\.$/, '无法退出登录，请检查网络连接后重试。'],
    [/^Admin in chat: (.+)$/, '管理员（聊天中）：$1'],
    [/^(\d+) missing$/, '缺少 $1 名'],
    [/^Low contrast: (.+?) ([\d.]+):1 \(needs ([\d.]+):1\)\. Adjust it if it is hard to read\.$/, function (label, r, n) {
      return '低对比度：' + (DICT[label] || label) + ' ' + r + ':1（需 ' + n + ':1）。如难以辨认请调整。';
    }],
    [/^Likely (.+) \(([\d.]+)%\)$/, '可能是 $1（$2%）'],
    [/^(.+): win rate ([\d.]+)%\.$/, function (w, p) { return (zhEmbed(w) || w) + '：胜率 ' + p + '%。'; }],
    [/^(\d+) colors? and (\d+) shade values?\. Save them as a new theme or over one of your custom themes\.$/, function (a, b) {
      return a + ' 种颜色和 ' + b + ' 个色阶。请将其保存为新主题，或覆盖你的某个自定义主题。';
    }],
    [/^Default \((.+)\)$/, '默认（$1）'],
    [/^the (.+) style$/, function (s) { return (zhEmbed(s) || s) + ' 样式'; }],
    [/^kda (.+)$/, 'KDA $1'],
    [/^The finals\.id bot sends each finished play session's card to your DMs\.( Not available yet\.)?$/, function (extra) {
      return 'finals.id 机器人会将每次完成的游玩会话卡片发送到你的私信。' + (extra ? '暂不可用。' : '');
    }],

    // ---- 模式轮换（客户端首页） ----
    [/^Until (\d{1,2}:\d{2}), next (.+)$/, '至 $1，下一张 $2'],
    [/^Until (\d{1,2}:\d{2})$/, '至 $1'],

    // ---- 列表与计数 ----
    [/^([\d,]+) players$/, '$1 名玩家'],
    [/^([\d,]+) members?$/, '$1 名成员'],
    [/^([\d,]+) servers down$/, '$1 台服务器离线'],
    [/^(\d+) tracked$/, '已追踪 $1 项'],
    [/^([\d,]+) tracked$/, '已追踪 $1 项'],
    [/^Stats cover ([\d,]+) tracked members$/, '统计覆盖已追踪的 $1 名成员'],
    [/^(\d+) \/ (\d+) slots used$/, '已使用 $1 / $2 个名额'],
    [/^of (\d+) personal slots$/, '共 $1 个个人名额'],
    [/^Show (\d+) more$/, '再显示 $1 项'],

    // ---- 更新内容弹窗（What's new / 更新日志）----
    // 版本行 "v2.8.1 - Native App Go BRRRRRRR" 里的标题走词典
    [/^v(\d+(?:\.\d+)+) - ([\s\S]+)$/, function (ver, title) {
      return 'v' + ver + ' - ' + (Object.prototype.hasOwnProperty.call(DICT, title) ? DICT[title] : title);
    }],
    [/^(\d+) of (\d+)$/, '$1 / $2'],

    // ---- 会话记录页 ----
    [/^(\d+) sessions?$/, '$1 次会话'],
    [/^(\d+) match(?:es)?$/, '$1 场对局'],
    [/^(\d+) of ([\d,]+) members named$/, '$2 名成员中已有 $1 人具名'],
    [/^updated just now$/, '刚刚更新'],
    [/^Updated just now$/, '刚刚更新'],
    [/^(\d+) won$/, '$1 场胜利'],
    [/^([+\-−][\d.]+%) vs your average$/, '较你的平均 $1'],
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
    [/^Tournament finishes \((\d+)\)$/, function (n) { return '锦标赛成绩（' + n + '）'; }],
    [/^(.+) \((\d+)\)$/, function (name, n) {
      var zh = translateString(name);
      return (zh || name) + '（' + n + '）';
    }],
    [/^([\d.]+)% of matches$/, '占对局 $1%'],
    [/^([\d.]+)% win$/, '胜率 $1%'],
    [/^\(Top (\d+)%\)$/, '（前 $1%）'],
    [/^\(Bottom (\d+)%\)$/, '（后 $1%）'],
    [/^Stats cover ([\d,]+) tracked of ([\d,]+) members$/, '统计覆盖 $2 名成员中的 $1 名'],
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
    [/^([\d.,]+[kKmM]?) XP$/, '$1 经验'],

    // ---- 击杀 / 伤害效率 ----
    [/^([\d.]+) kills?$/, '$1 次击杀'],
    [/^([\d,]+) dpk$/, '$1 伤害/击杀'],
    [/^top (\d+)%$/, '前 $1%'],
    [/^([▲▼]) ([\d.]+) pp$/, '$1 $2 个百分点'],
    [/^([+\-−][\d.]+) pp$/, '$1 个百分点'],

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
    [/^Stats cover ([\d,]+) tracked of ([\d,]+) members, with ([\d,]+) named on public leaderboards$/,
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
    // 概览地图轮换卡：其余状态（检查中 / 未知 / 估算 / 即将轮换+预警+后续列表）
    [/^([\d:]+) left\.$/, '剩余 $1。'],
    [/^ends in (.+)$/, function (t) { return zhRel(t) + '结束'; }],
    [/^(.+?)\. Current map\. Next map\. Checking…\.?$/, function (cap) { return zhCap(cap) + '。地图状态：正在检查下一张地图…'; }],
    [/^(.+?)\. Current map\. Map unknown\. No timer and no next map\. The map shows here as soon as it is known\.$/,
      function (cap) { return zhCap(cap) + '。地图未知。无倒计时与下一张地图信息，地图确定后会立即显示在这里。'; }],
    [/^(.+?)\. Current map\. (.+?)\. Changing soon\. ([\d:]+) left\. Map change imminent\. Your next match may use the next map\.(?: Up next: (.+?)\.)?$/,
      function (cap, map, left, upNext) {
        return zhCap(cap) + '。当前地图 ' + map + '，即将轮换，剩余 ' + left + '。下一场可能已换图。' +
          (upNext ? '接下来：' + zhUpNext(upNext) + '。' : '');
      }],
    [/^(.+?)\. Current map\. (.+?)\. Until (\d{1,2}:\d{2})(?:, next (.+?))?\. ([\d:]+) left\.(?: Map change imminent\. Your next match may use the next map\.)?(?: Up next: (.+?)\.)?$/,
      function (cap, map, until, nextMap, left, upNext) {
        var s = zhCap(cap) + '。当前地图 ' + map + '，持续至 ' + until;
        if (nextMap) s += '，下一张 ' + nextMap;
        s += '，剩余 ' + left + '。';
        if (upNext) s += '接下来：' + zhUpNext(upNext) + '。';
        return s;
      }],
    [/^(.+?)\. Current map\. (.+?)\. No timer\. Not observed yet\.(?: Possible maps: (.+?)\.)?(?: (No estimate yet\. The map name shows here as soon as it is observed\.))?(?: ([\d:]+) left\.)?(?: (Map change imminent\. Your next match may use the next map\.))?(?: Up next: (.+?)\.)?$/,
      function (cap, state, possible, noEst, left, imminent, upNext) {
        var st = zhEmbed(state) || state;
        var s = zhCap(cap) + '。当前地图：' + st + '（计时未知）。尚未观测到。';
        if (possible) s += '可能的地图：' + possible.split(', ').join('，') + '。';
        if (noEst) s += '暂无估算，观测到地图后会立即显示在这里。';
        if (left) s += '剩余 ' + left + '。';
        if (imminent) s += '地图即将轮换。下一场可能已换图。';
        if (upNext) s += '接下来：' + zhUpNext(upNext) + '。';
        return s;
      }],
    // 概览排队卡：多模式组合 + 后续轮换列表
    // "Ranked, Cashout & Quick Cash. Current map. Skyway Stadium. Until 22:16, next SYS$HORIZON.
    //  4:07 left. Up next: SYS$HORIZON in 5 min, NOZOMI/CITADEL in 13 min."
    [/^(.+?)\. Current map\. (.+?)\. Until (\d{1,2}:\d{2})(?:, next (.+?))?\. ([\d:]+) left\.(?: Up next: (.+?)\.)?$/,
      function (cap, map, until, nextMap, left, upNext) {
        var zhCap;
        if (DICT[cap]) zhCap = DICT[cap];
        else {
          var parts = cap.split(/, | & /), out = [];
          for (var i = 0; i < parts.length; i++) out.push(DICT[parts[i]] || parts[i]);
          zhCap = out.length > 1 ? out.slice(0, -1).join('、') + '与' + out[out.length - 1] : out[0];
        }
        var s = zhCap + '。当前地图 ' + map + '，持续至 ' + until;
        if (nextMap) s += '，下一张 ' + nextMap;
        s += '，剩余 ' + left + '。';
        if (upNext) {
          var items = upNext.split(', '), zhItems = [];
          for (var j = 0; j < items.length; j++) {
            var m = /^(.+) in (.+)$/.exec(items[j]);
            if (!m) { zhItems.push(items[j]); continue; }
            var t = m[2], rel;
            var mh = /^(\d+) h(?: (\d+) min)?$/.exec(t);
            var mm = /^(\d+) min$/.exec(t);
            if (mh) rel = mh[1] + ' 小时' + (mh[2] ? ' ' + mh[2] + ' 分' : '') + '后';
            else if (mm) rel = mm[1] + ' 分钟后';
            else rel = t + '后';
            zhItems.push(m[1] + '（' + rel + '）');
          }
          s += '接下来：' + zhItems.join('，') + '。';
        }
        return s;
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
    [/^League: (.+)$/, function (l) {
      var m = /^Ranked only\.\s*(.*)$/.exec(l);
      if (m) return '联赛：仅排位。' + (zhEmbed(m[1]) || m[1]);
      return '联赛：' + (DICT[l] || zhEmbed(l) || l);
    }],
    // 武器/道具卡无障碍摘要：名称保留原文，统计字段与说明全译
    // 例：Flamethrower, weapon. Total: Kills 11,678, Damage 3.7M, Share of your kills 24%,
    //     Share of your damage 21%. Kills by mode: Ranked 940, Casual 10,738.
    [/^(.+), (weapon|gadget|specialization)\. (.+)$/, function (name, kind, tail) {
      var kindZh = { weapon: '武器', gadget: '道具', specialization: '专精' }[kind] || kind;
      function items(t) {
        return t
          .replace(/Share of your kills /g, '占你总击杀的 ')
          .replace(/Share of your damage /g, '占你总伤害的 ')
          .replace(/\bKills /g, '击杀 ')
          .replace(/\bDamage /g, '伤害 ')
          .replace(/\bPer kill /g, '每次击杀 ')
          .replace(/\bXP /g, '经验 ')
          .replace(/, /g, '，');
      }
      var segs = tail.replace(/\.\s*$/, '').split(/\.\s+/);
      var out = [];
      for (var i = 0; i < segs.length; i++) {
        var s = segs[i], m;
        if ((m = /^This match: (.+)$/.exec(s))) {
          out.push('本场对局：' + items(m[1]));
        } else if ((m = /^(Total|Ranked|Casual|Cashout): (.+)$/.exec(s))) {
          var head = m[1] === 'Total' ? '合计' : (DICT[m[1]] || m[1]);
          out.push(head + '：' + items(m[2]));
        } else if ((m = /^Kills by mode: (.+)$/.exec(s))) {
          out.push('各模式击杀：' + m[1]
            .replace(/\bRanked\b/g, '排位').replace(/\bCasual\b/g, '休闲').replace(/\bCashout\b/g, '提现')
            .replace(/, /g, '，'));
        } else if (/^(#[\d,]+|Ahead of )/.test(s)) {
          out.push(s
            .replace(/#([\d,]+) of ([\d,]+)(?=, Ahead|,|\.|$)/, '第 $1 / 共 $2 名')
            .replace(/#([\d,]+)(?=,|\.|$)/, '第 $1 名')
            .replace(/Ahead of ([\d.]+)% of players/, '领先 $1% 的玩家')
            .replace(/, /g, '，'));
        } else {
          out.push(s);
        }
      }
      return name + '（' + kindZh + '）。' + out.join('。') + '。';
    }],
    [/^Kills ([\d,]+)\. Counts only kills credited to a known weapon, so it can be lower than your career kills\. Kills by the environment and by unidentified items are not in the weapon list\.$/,
      '击杀 $1。仅统计归属于已知武器的击杀，因此可能低于你的生涯击杀数。环境与未识别物品造成的击杀不计入武器列表。'],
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
    }],

    /* ================= v2.7.0 新增界面 ================= */
    // ---- 相对时间 / 日期时间 ----
    [/^(\d+)\s*(s|m|h|d|w|min|mins|hour|hours|day|days) ago$/, function (n, u) {
      var zh = { s: '秒', m: '分钟', min: '分钟', mins: '分钟', h: '小时', hour: '小时', hours: '小时',
                 d: '天', day: '天', days: '天', w: '周' }[u] || '';
      return n + ' ' + zh + '前';
    }],
    [/^(\d+) min$/, '$1 分钟'],
    [/^(\d+) h(?: (\d+) min)?$/, function (h, m) { return h + ' 小时' + (m ? ' ' + m + ' 分' : ''); }],
    [/^ends in$/, '剩余'],
    [/^in (\d+)\s*(s|m|h|d|min|mins|hour|hours|day|days)$/, function (n, u) {
      var zh = { s: '秒', m: '分钟', min: '分钟', mins: '分钟', h: '小时', hour: '小时', hours: '小时',
                 d: '天', day: '天', days: '天' }[u] || '';
      return n + ' ' + zh + '后';
    }],
    [/^(\d{1,2}):(\d{2}) (AM|PM)$/, function (h, mi, ap) { return to24h(h, mi, ap); }],
    // 会话摘要窗口标题行："Session, Tue 15 Dec, 19:13 to 21:10, 1h 57m"
    [/^Session, (Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec), (\d{1,2}:\d{2}) to (\d{1,2}:\d{2}), (.+)$/,
      function (wd, d, mon, t1, t2, dur) {
        var wdZh = { Mon: '周一', Tue: '周二', Wed: '周三', Thu: '周四', Fri: '周五', Sat: '周六', Sun: '周日' }[wd];
        var durZh = translateString(dur) || dur;
        return '会话：' + MONTHS[mon] + '月' + parseInt(d, 10) + '日 ' + wdZh + '，' + t1 + ' 至 ' + t2 + '，' + durZh;
      }],
    [/^(\d{1,2}):(\d{2})–now$/, '$1:$2–现在'],

    // ---- 排位信息 / 图表 ----
    [/^S(\d+) \(current\)$/, 'S$1（当前）'],
    [/^Compare to S(\d+)$/, '对比 S$1'],
    [/^([\d,]+) RS to (Bronze|Silver|Gold|Platinum|Diamond|Ruby|Master)$/, function (n, t) {
      return '距' + (TIERS[t] || t) + '还差 ' + n + ' RS';
    }],
    [/^([+-]?[\d,]+) RS in 24 h$/, '24 小时内 $1 RS'],
    [/^Season peak ([\d,]+ RS)$/, '赛季最高 $1'],
    [/^(Unranked|Bronze|Silver|Gold|Platinum|Diamond|Ruby|Master)(?: ([1-4]))?, place ([\d,]+)\. Open rank graph$/,
      function (t, n, p) {
        return (TIERS[t] || t) + (n ? ' ' + n : '') + '，排名 ' + p + '。打开排位分图表';
      }],
    [/^Rank score over time, from ([\d,]+) to ([\d,]+)$/, '排位分走势：从 $1 到 $2'],
    [/^(\d+)(?:st|nd|rd|th) in this round\. The standing above covers the whole tournament\.$/,
      '本轮第 $1 名。上方名次为整场锦标赛的排名。'],

    // ---- Map Stats ----
    [/^Top (\d+)%$/, '前 $1%'],
    [/^Bottom (\d+)%$/, '后 $1%'],
    [/^Average ([\d.]+%?)$/, '平均 $1'],
    [/^(.+), (\d+) matches, win rate (\d+)%, average (\d+)%, (Near median|(?:Top|Bottom) \d+%)$/, function (map, n, wr, avg, place) {
      var pz = place === 'Near median' ? '接近中位' : (place.indexOf('Top') === 0 ? '前 ' : '后 ') + place.split(' ')[1];
      return map + '，' + n + ' 场对局，胜率 ' + wr + '%，平均 ' + avg + '%，' + pz;
    }],
    [/^(.+), (\d+) matches, win rate (\d+)%, no comparison: Few matches$/, function (map, n, wr) {
      return map + '，' + n + ' 场对局，胜率 ' + wr + '%，暂不对比：对局太少';
    }],
    [/^(.+), ([\d,]+) match(?:es)?, win rate ([^,]+), no comparison: (.+?)\.?$/, function (map, n, wr, why) {
      var m = { 'Few matches': '对局太少', 'Few players': '玩家太少', 'All time': '全部时间', 'No comparison yet': '暂无对比' };
      return map + '，' + n + ' 场对局，胜率 ' + (wr === 'n/a' ? '—' : wr) + '，暂不对比：' + (m[why] || zhEmbed(why) || why);
    }],
    [/^Average of ([\d,]+) (scored )?games? by ([\d,]+) players?\s*Players count after ([\d,]+) (?:scored )?games? on this map$/,
      function (g, scored, p, floor) {
        return '平均来自 ' + p + ' 名玩家的 ' + g + ' 场' + (scored ? '计分' : '') + '对局；玩家在该地图打满 ' + floor + ' 场后计入。';
      }],
    [/^Average of ([\d,]+) (scored )?games? by ([\d,]+) players?$/,
      function (g, scored, p) { return '平均来自 ' + p + ' 名玩家的 ' + g + ' 场' + (scored ? '计分' : '') + '对局'; }],
    [/^Players count after ([\d,]+) games? on this map$/, '玩家在该地图打满 $1 场后计入'],
    [/^Sort by pick rate on all maps$/, '按全地图选取率排序'],
    [/^Sort by pick rate on (.+)$/, '按 $1 选取率排序'],

    // ---- 对局详情 / 配装 / 俱乐部 / 环境数据 ----
    [/^Open Beta$/, '公开测试'],
    [/^Closed Beta (\d+)$/, '封闭测试 $1'],
    [/^Open spot$/, '空位'],
    [/^Open spot in (.+)$/, function (zone) { return (zhEmbed(zone) || zone) + '有空位'; }],
    [/^Open blocked list$/, '打开已屏蔽列表'],
    [/^Open match history$/, '打开对局记录'],
    [/^Open from any tab$/, '可从任意标签页打开'],
    [/^Open the Lobby Manager, private match (.+)$/, '打开大厅管理，私人对局 $1'],
    [/^Open (.+)$/, '查看 $1'],
    [/^([a-z0-9-]+) views$/, '$1 视图'],
    [/^(\d+) patches? changed it:?$/, '有 $1 个补丁改动了它'],
    [/^([\d.]+) KD$/, '$1 击杀/死亡'],
    [/^([\d.,]+[kKmM]?) dmg$/, '$1 伤害'],
    [/^([\d.,]+[kKmM]?) uses$/, '$1 次使用'],
    [/^(\d+)\/(\d+) rounds$/, '$1/$2 回合'],

    // ---- 环境数据：武器详情子页（随时间变化 / 补丁 / 地图 / 联赛 / 玩家）----
    // 日期与区间：日-月顺序（"20 Oct" / "20 Oct 2026"），补丁日期、图表横轴、slider 文案共用
    [new RegExp('^(\\d{1,2}) ' + MON + '$'), function (d, m) { return fmtDate(d, m); }],
    [new RegExp('^(\\d{1,2}) ' + MON + ' (\\d{4})$'), function (d, m, y) { return fmtDate(d, m, y); }],
    [new RegExp('^(\\d{1,2}) ' + MON + ' to (\\d{1,2}) ' + MON + ' (\\d{4})$'), function (d1, m1, d2, m2, y) {
      return y + '年' + MONTHS[m1] + '月' + parseInt(d1, 10) + '日至' + MONTHS[m2] + '月' + parseInt(d2, 10) + '日';
    }],
    [new RegExp('^Period: (\\d{1,2}) ' + MON + ' to (\\d{1,2}) ' + MON + ' (\\d{4})$'), function (d1, m1, d2, m2, y) {
      return '区间：' + y + '年' + MONTHS[m1] + '月' + parseInt(d1, 10) + '日至' + MONTHS[m2] + '月' + parseInt(d2, 10) + '日';
    }],
    [new RegExp('^Show Season (\\d+) from (\\d{1,2}) ' + MON + ' to (\\d{1,2}) ' + MON + ' (\\d{4})$'), function (s, d1, m1, d2, m2, y) {
      return '查看第 ' + s + ' 赛季（' + y + '年' + MONTHS[m1] + '月' + parseInt(d1, 10) + '日至' + MONTHS[m2] + '月' + parseInt(d2, 10) + '日）';
    }],
    [new RegExp('^(\\d{1,2}) ' + MON + ' to (\\d{1,2}) ' + MON + ' (\\d{4})\\. Arrow keys move the period one day, seven with Shift\\.$'), function (d1, m1, d2, m2, y) {
      return y + '年' + MONTHS[m1] + '月' + parseInt(d1, 10) + '日至' + MONTHS[m2] + '月' + parseInt(d2, 10) + '日。方向键每次移动一天，按住 Shift 移动七天。';
    }],
    [new RegExp('^(\\d{1,2}) ' + MON + ' (\\d{4})\\. Arrow keys move it one day, seven with Shift\\. Dragging snaps to patches\\.$'), function (d, m, y) {
      return y + '年' + MONTHS[m] + '月' + parseInt(d, 10) + '日。方向键每次移动一天，按住 Shift 移动七天。拖动会对齐到补丁日期。';
    }],
    [/^(.+)\. Arrow keys move the period one day, seven with Shift\.$/, function (p) {
      return (zhEmbed(p) || p) + '。方向键每次移动一天，按住 Shift 移动七天。';
    }],
    [/^(.+)\. Arrow keys move it one day, seven with Shift\. Dragging snaps to patches\.$/, function (p) {
      return (zhEmbed(p) || p) + '。方向键每次移动一天，按住 Shift 移动七天。拖动会对齐到补丁日期。';
    }],
    [/^Changes in (.+)$/, '$1 改动'],
    [/^Via (.+)$/, function (name) { var z = zhEmbed(name); return '来源：' + (z === null ? name : z); }],
    // 图表 aria-label
    [/^([A-Za-z0-9][A-Za-z0-9 .$'&_-]*) views$/, '$1 视图'],
    [/^Use rate of the (.+?) among (Light|Medium|Heavy) picks, (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) to (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\. Whole period ([\d.]+)%\.$/, function (w, cls, d1, m1, d2, m2, y, pct) {
      return w + ' 在' + (DICT[cls] || cls) + '选取中的使用率，' + fmtRange(d1, m1, d2, m2, y) + '。全期 ' + pct + '%。';
    }],
    [/^Win rate of the (.+?) with a 95 percent range, and the heavy average as a dashed line, (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) to (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\. Whole period ([\d.]+)%\.$/, function (w, d1, m1, d2, m2, y, pct) {
      return w + ' 的胜率（95% 区间，虚线为壮硕平均），' + fmtRange(d1, m1, d2, m2, y) + '。全期 ' + pct + '%。';
    }],
    [/^Kills per use of the (.+?), (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) to (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\. Whole period ([\d.]+)\.$/, function (w, d1, m1, d2, m2, y, v) {
      return w + ' 每次使用的击杀数，' + fmtRange(d1, m1, d2, m2, y) + '。全期 ' + v + '。';
    }],
    // 地图子页
    [/^(.+): pick rate ([\d.]+) percent, all maps ([\d.]+) percent\.$/, '$1：选取率 $2%，全地图 $3%。'],
    [/^(.+): win rate ([\d.]+) percent, range ([\d.]+) to ([\d.]+) percent, everyone ([\d.]+) percent\.$/, '$1：胜率 $2%，区间 $3%–$4%，所有人 $5%。'],
    [/^(.+): win rate ([\d.]+) percent, everyone ([\d.]+) percent\.$/, '$1：胜率 $2%，所有人 $3%。'],
    [/^(.+): win rate –, everyone ([\d.]+) percent\.$/, '$1：胜率 –，所有人 $2%。'],
    [/^(.+): win rate –\.$/, '$1：胜率 –。'],
    [/^(.+): win rate ([\d.]+) percent, range ([\d.]+) to ([\d.]+) percent, (Heavy|Light|Medium|Class) average ([\d.]+) percent\.$/, function (lg, w, lo, hi, cls, avg) {
      return zhLeague(lg) + '：胜率 ' + w + '%，区间 ' + lo + '%–' + hi + '%，' + (cls === 'Class' ? '体型' : (DICT[cls] || cls)) + '平均 ' + avg + '%。';
    }],
    [/^(.+): win rate ([\d.]+) percent, (Heavy|Light|Medium|Class) average ([\d.]+) percent\.$/, function (lg, w, cls, avg) {
      return zhLeague(lg) + '：胜率 ' + w + '%，' + (cls === 'Class' ? '体型' : (DICT[cls] || cls)) + '平均 ' + avg + '%。';
    }],
    [/^(.+): win rate –, (Heavy|Light|Medium|Class) average ([\d.]+) percent\.$/, function (lg, cls, avg) {
      return zhLeague(lg) + '：胜率 –，' + (cls === 'Class' ? '体型' : (DICT[cls] || cls)) + '平均 ' + avg + '%。';
    }],
    // 联赛子页
    [/^(All leagues|Ruby|Diamond|Platinum|Gold|Silver|Bronze): use rate ([\d.]+) percent, all leagues ([\d.]+) percent\.$/, function (lg, u, all) {
      var map = { 'All leagues': '全部联赛', Ruby: '红宝石', Diamond: '钻石', Platinum: '铂金', Gold: '黄金', Silver: '白银', Bronze: '青铜' };
      return (map[lg] || lg) + '：使用率 ' + u + '%，全部联赛 ' + all + '%。';
    }],
    [/^(All leagues|Ruby|Diamond|Platinum|Gold|Silver|Bronze): win rate ([\d.]+) percent, range ([\d.]+) to ([\d.]+) percent, (Heavy|Light|Medium) average ([\d.]+) percent\.$/, function (lg, w, lo, hi, cls, avg) {
      var map = { 'All leagues': '全部联赛', Ruby: '红宝石', Diamond: '钻石', Platinum: '铂金', Gold: '黄金', Silver: '白银', Bronze: '青铜' };
      return (map[lg] || lg) + '：胜率 ' + w + '%，区间 ' + lo + '%–' + hi + '%，' + (DICT[cls] || cls) + '平均 ' + avg + '%。';
    }],
    [/^share of (.+) picks$/, function (c) { return '占' + zhClassList(c) + '选取'; }],
    [/^(\d+) players, few$/, '$1 名玩家，样本不足'],
    [/^League is known for Ranked only\. ([\d,]+) uses where the league was not known are left out\. Fewer than 10 players in a league is flagged: those numbers describe a few people\.$/, function (n) {
      return '联赛仅记录排位对局，另有 ' + n + ' 次使用因联赛未知未计入。联赛内玩家少于 10 人时会标注为样本不足：这些数据只代表少数玩家。';
    }],
    [/^(.+), gadget\. This match: XP ([\d,]+)\.$/, '$1（道具）。本场经验：$2。'],
    [/^(.+), weapon\. This match: XP ([\d,]+)\.$/, '$1（武器）。本场经验：$2。'],

    // ---- v2.8 地图统计详情 / 环境数据物品页 / Meta 页 ----
    [/^Season (\d+), (.+)$/, function (n, mode) { return '第 ' + n + ' 赛季，' + zhMode(mode); }],
    [/^All time, (.+)$/, function (mode) { return '全部时间，' + zhMode(mode); }],
    [/^Season (\d+)$/, '第 $1 赛季'],
    [/^Light (\d+)%, Medium (\d+)%, Heavy (\d+)%$/, '轻巧 $1%，中等 $2%，壮硕 $3%'],
    [/^((\d+)(?:st|nd|rd|th)(?:-(\d+)(?:st|nd|rd|th))?): (\d+)$/, function (all, a, b, n) {
      return b ? '第 ' + a + '–' + b + ' 名：' + n : '第 ' + a + ' 名：' + n;
    }],
    [/^vs ([\d.]+%?) average$/, '平均 $1'],
    [/^([\d,]+) scored games?$/, '$1 场计分对局'],
    [/^([\d,]+) games?$/, '$1 场对局'],
    [/^([\d,]+) uses?$/, '$1 次使用'],
    [/^([\d,]+) players?$/, '$1 名玩家'],
    [/^([\d,]+) match(?:es)?$/, '$1 场对局'],
    [/^([\d,]+) won$/, '$1 场胜利'],
    [/^([+\-−][\d.]+%) vs your average$/, '较你的平均 $1'],
    [/^A match played with two classes counts for both, so these add up to ([\d,]+), not ([\d,]+)\.$/, function (a, b) {
      return '双体型对局会同时计入两个体型，因此合计为 ' + a + '，而非 ' + b + '。';
    }],
    [/^(\d+)% of picks$/, '占选取 $1%'],
    [/^Scores per scored match \(([\d,]+) of ([\d,]+) match(?:es)? had a scorecard\)\. Changes are against your own average on all maps\.\s*(.*?)\s*Not tracked: accuracy, headshots, and gadget or specialization use beyond XP\.$/, function (a, b, mid) {
      var mm = {
        'Under 5 matches here, so no comparison with other players.': '此处不足 5 场对局，无法与其他玩家对比。',
        'All time has no comparison with other players. Pick a season.': '全部时间没有其他玩家的对比数据，请选择赛季。',
        'Too few players in this pool for a comparison.': '此范围内的玩家太少，无法对比。',
        'No comparison with other players for this map yet.': '此地图暂无其他玩家对比数据。'
      };
      return '每场计分对局的数据（' + b + ' 场中有 ' + a + ' 场记录了计分板）。变化均相对于你在全部地图上的个人平均。' + (mm[mid] || mid) + '未追踪：命中率、爆头，以及 XP 之外的道具或专精使用。';
    }],
    [/^Compared with (.+), ([\d,]+) players? on this map\.$/, function (pool, n) {
      return '与' + zhPool(pool) + '对比：此地图上有 ' + n + ' 名玩家。';
    }],
    [/^Play ([\d,]+) more (scored games?|games?) on this map to compare$/, function (n, kind) {
      return '在此地图再打 ' + n + ' 场' + (/scored/.test(kind) ? '计分对局' : '对局') + '即可对比';
    }],
    [/^Your match history on (.+)$/, '你在 $1 上的对局记录'],
    [/^Tournament finishes \((\d+)\)$/, function (n) { return '锦标赛成绩（' + n + '）'; }],
    [/^reached ([\d,]+), through ([\d,]+)$/, '到达 $1 次，晋级 $2 次'],
    [/^reached ([\d,]+), won ([\d,]+)$/, '进入决赛 $1 次，获胜 $2 次'],
    [/^Round (\d+)$/, '第 $1 轮'],
    [/^([\d.]+) kills, ([\d,]+) dmg$/, '$1 次击杀，$2 伤害'],
    [/^Only ([\d,]+) players? in this pool\. Pick a wider league range to compare\.$/, '此范围内仅有 $1 名玩家，请扩大联赛范围后再对比。'],
    [/^No matches in (.+) in (.+) yet\.$/, function (mode, season) { return zhMode(mode) + '模式在' + zhMode(season) + '暂无对局。'; }],
    [/^No matches in (.+) yet\.$/, function (season) { return zhMode(season) + '暂无对局。'; }],
    [/^(.+) against other players$/, '$1 与其他玩家对比'],
    [/^([\d,]+) match(?:es)? named no class\.$/, '$1 场对局未记录体型。'],
    [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) to (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})$/, function (d1, m1, y1, d2, m2, y2) {
      return y1 + '年' + MONTHS[m1] + '月' + parseInt(d1, 10) + '日至' + y2 + '年' + MONTHS[m2] + '月' + parseInt(d2, 10) + '日';
    }],
    [/^Everyone in (.+), (.+)$/, function (mode, lg) { return zhMode(mode) + '的所有人（' + zhLeague(lg) + '）'; }],
    [/^Everyone in (.+)$/, function (mode) { return zhMode(mode) + '的所有人'; }],
    [/^League: Ranked only\.\s*(.*)$/, function (why) { return '联赛：仅排位。' + (zhEmbed(why) || why); }],
    [/^Share of picks within the (weapon|gadget|specialization|item)'s class\. Click a map to sort by it\.$/, function (k) {
      return '该' + ({ weapon: '武器', gadget: '道具', specialization: '专精', item: '物品' }[k] || k) + '在其所属体型选取中的占比。点击地图可按该地图排序。';
    }],
    [/^Cells show the pick rate on that map, tinted by how far it sits from the (.+?)'s all-maps rate\.$/, function (k) {
      var m = { weapon: '武器', gadget: '道具', specialization: '专精', item: '物品' };
      return '单元格显示该地图上的选取率，颜色深浅表示与' + (m[k] || k) + '全地图选取率的差距。';
    }],
    [/^Pick rates are counted within each class and kind, not across all players: a Heavy (weapon|gadget|specialization|item)'s rate is its share of all Heavy \1 picks, with Light and Medium left out\.$/, function (k) {
      var m = { weapon: '武器', gadget: '道具', specialization: '专精', item: '物品' };
      return '选取率按体型与类别分别计算，而不是按全部玩家计算：壮硕' + (m[k] || k) + '的比率是其占全部壮硕' + (m[k] || k) + '选取的比例，轻巧与中等不计入。';
    }],
    [/^(Weapon|Gadget|Specialization|Item) (pick|win) rate$/, function (k, metric) {
      return ({ Weapon: '武器', Gadget: '道具', Specialization: '专精', Item: '物品' }[k] || k) + (metric === 'pick' ? '选取率' : '胜率');
    }],
    [/^(.+): no win rate$/, '$1：无胜率'],
    [/^(.+): ([+\-−]?[\d.,]+) points against the baseline, 95% range (.+), win rate (.+), (above the baseline|below the baseline|within noise)$/, function (d, v, r, w, lab) {
      var lm = { 'above the baseline': '高于基线', 'below the baseline': '低于基线', 'within noise': '在噪声范围内' };
      return d + '：相对基线 ' + v + ' 个百分点，95% 区间 ' + r + '，胜率 ' + w + '，' + (lm[lab] || lab);
    }],
    [/^7-day average, (.+), (.+) that day$/, '7 天平均：$1，当日 $2'],
    [/^(.+) of the (.+), (.+)\. Whole period (.+)\.$/, function (title, item, range, all) {
      var tmap = { 'Win rate': '胜率', 'Use rate': '使用率', 'Kills per use': '每次使用击杀', 'Damage per use': '每次使用伤害' };
      return item + ' 的' + (tmap[title] || title) + '（' + (zhEmbed(range) || range) + '）。全期 ' + all + '。';
    }],
    [/^Period: (.+)$/, function (p) { return '时间段：' + (zhEmbed(p) || p); }],
    [/^Show (.+) from (.+)$/, function (name, p) { return '显示 ' + name + '，从 ' + (zhEmbed(p) || p); }],
    [/^Back to the (.+) list$/, '返回$1列表'],
    [/^There are no recorded uses of the (.+) in this period\.$/, '此时间段内没有 $1 的使用记录。'],
    [/^Error(?: (\d+))?$/, function (n) { return n ? '错误 ' + n : '错误'; }],
    [/^([+\-−][\d.]+) pts$/, '$1 个百分点'],
    [/^([+\-−][\d.]+) to ([+\-−][\d.]+)$/, '$1 至 $2'],
    [/^(\d+) (weapon|gadget|specialization|item)s? under ([\d,]+) games$/, function (n, k, g) {
      var m = { weapon: '武器', gadget: '道具', specialization: '专精', item: '物品' };
      return g + ' 场以下的' + (m[k] || k) + '：' + n + ' 个';
    }],
    [/^#([\d,]+) of ([\d,]+) players$/, '第 $1 名，共 $2 名玩家'],
    [/^(.+) on this board$/, function (name) { return '本榜单' + (zhEmbed(name) || name); }],
    [/^(Ruby|Diamond|Platinum|Gold|Silver|Bronze|Master) and (above|below)$/, function (lv, dir) {
      return zhLeague(lv) + (dir === 'above' ? '及以上' : '及以下');
    }],
    [/^([\d,]+) runs? whose finish the stored rounds do not settle\.$/, '$1 场对局的名次无法由已存回合判定。'],
    [/^best of ([\d,]+) weapons?$/, '$1 把武器中的最佳'],
    [/^([\d.,]+) damage$/, '$1 伤害'],
    // ---- 大厅管理 / 私人大厅深层界面 ----
    [/^(\d+) votes?$/, '$1 票'],
    [/^(\d+) kicked$/, '已踢出 $1 人'],
    [/^(\d+) blocked$/, '已屏蔽 $1 人'],
    [/^([\d,.]+) seed$/, '种子分 $1'],
    [/^([\d,.]+) total$/, '合计 $1'],
    [/^(\d+) spots? open$/, '$1 个空位'],
    [/^(.+), (\d+) spots? open$/, function (unit, n) { return (zhEmbed(unit) || unit) + '，' + n + ' 个空位'; }],
    [/^(\d+) in the pool(?:, (\d+) excluded)?$/, function (n, ex) {
      return '地图池中有 ' + n + ' 张' + (ex ? '，已排除 ' + ex + ' 张' : '');
    }],
    [/^(.+\.) (Your team bans .+)$/, function (a, b) { return (zhEmbed(a) || a) + ' ' + (zhEmbed(b) || b); }],
    [/^at random$/, '随机'],
    [/^Unexpected value (.+)$/, '意外的值：$1'],
    [/^Unknown seat: (.+)$/, '未知座位：$1'],
    [/^The last match closed without a result\.(?: (.+))?$/, function (r) {
      return '上一场对局无结果结束。' + (r ? ' ' + (zhEmbed(r) || r) + ' ' : '');
    }],
    // ---- 排位 / FIDR（RankedView）----
    [/^Your in-game party stays, because a player of your new party is in it\.$/, '你的游戏内小队会保留，因为新小队中有成员正在其中。'],
    [/^(.+) won (\d+):(\d+)$/, '$1 以 $2:$3 获胜'],
    [/^(\d+) online$/, '$1 人在线'],
    [/^(\d+) copied$/, '已复制 $1 项'],
    [/^Win rate, last (\d+) matches\.$/, '最近 $1 场胜率。'],
    [/^Expires in (\d+) s$/, '$1 秒后过期'],
    [/^The rating graph shows on Profile after (\d+) matches?\.$/, '评分图表将在 $1 场对局后显示在资料页。'],
    [/^Rating graph: (\d+) rated match(?:es)?, from (.+) to (.+) RS$/, '评分图表：$1 场计入评分的对局，从 $2 到 $3 RS'],
    [/^(\d+) of (\d+) rated matches$/, '$1 / $2 场计入评分的对局'],
    [/^(.+)’s turn$/, '轮到 $1'],
    [/^(.+) bans: (\d+) of 2$/, '$1 禁用：$2 / 2'],
    [/^Your vote$/, '你的投票'],
    [/^\(you\)$/, '（你）'],
    [/^Your party from your game$/, '你的小队（来自你的游戏）'],
    [/^(\d+) in the lobby$/, '$1 人在大厅'],
    [/^(\d+) test players$/, '$1 名测试玩家'],
    [/^Lobby attempt (\d+)$/, '大厅尝试第 $1 次'],
    [/^(\d+) of (\d+) players? seen in the lobby(.*)$/, function (a, b, tail) { return '大厅中看到 ' + a + ' / ' + b + ' 名玩家' + (zhEmbed(tail) || tail); }],
    [/^(\d+) of (\d+) pulled into the match$/, '已将 $1 / $2 拉入对局'],
    [/^(\d+) ticks$/, '$1 次刷新'],
    [/^(\d+) votes? left$/, '剩余 $1 票'],

    // ---- v2.8.2：测试版切换 / 大厅附加模式 / 计分板上传 ----
    [/^Downloading the beta, (\d+)%$/, '正在下载测试版，$1%'],
    [/^(\d+) teams? of (\d+) players?$/, '$1 支队伍，每队 $2 人'],
    [/^Ping, ([\d.]+)% lost$/, '延迟，丢包 $1%'],
    [/^\[\s*\] beside a team's rank score is its (.+?) total: each player's final leaderboard score, or the score of their last ranked tournament we saw that season\.$/,
      function (season) { return '队伍排位分旁的 [ ] 表示该队的' + (zhEmbed(season) || season) + '总分：即每位玩家的最终排行榜得分，或我们记录的该赛季其最后一场排位锦标赛的得分。'; }],
    [/^(.+) The timeline comes from the match events\.$/, function (base) { var b = zhEmbed(base) || base; return b + (/[。！？.!?]$/.test(b) ? '' : ' ') + '时间线来自对局事件。'; }],
    [/^(\d+) rounds? won$/, '$1 回合胜利'],
    [/^(.+) played$/, function (d) { return '已游玩 ' + (zhEmbed(d) || d); }],

    // ---- 会话摘要窗口 ----
    [/^(Ranked|Casual|Quick Cash|Power Shift|Team Deathmatch|Point Break|Heavy Hitters|Bots|Solos|Trios) (\d+)$/,
      function (mode, n) { return (DICT[mode] || mode) + ' ' + n + ' 场'; }],
    [/^Matches, oldest first: (\d+) wins?, (\d+) losses?$/, '对局（最早在前）：$1 胜 $2 负'],
    [/^(\d+)(?:st|nd|rd|th) place, (.+)$/, '第 $1 名，$2'],
    [/^(Win|Loss), (.+)$/, function (r, m) { return (r === 'Win' ? '胜利' : '失败') + '，' + m; }],
    [/^(\d+) more items?$/, '还有 $1 项'],
    [/^All (\d+) items$/, '全部 $1 项'],

    // ---- 设置 / 外观 / 布局 ----
    [/^Move (.+) (earlier|later)$/, function (name, dir) {
      return (dir === 'earlier' ? '上移 ' : '下移 ') + (DICT[name] || name);
    }],
    [/^(.+) tab$/, function (name) { return (DICT[name] || name) + '标签页'; }],
    [/^(.+) map card$/, function (name) { return (DICT[name] || name) + '地图卡片'; }],
    [/^(.+) color picker$/, function (name) { return (DICT[name] || name) + '颜色选择器'; }],
    [/^(.+) hex$/, function (name) { return (DICT[name] || name) + '十六进制色值'; }],
    [/^(Body text|Headings|Big numbers) font$/, function (name) { return (DICT[name] || name) + '字体'; }],
    [/^(Headings|Big numbers) size$/, function (name) { return (DICT[name] || name) + '字号'; }],
    [/^Contrast: (.+?) ([\d.]+):1 \(needs ([\d.]+):1\)\. (.+)$/, function (label, ratio, need, verdict) {
      return '对比度：' + (DICT[label] || label) + ' ' + ratio + ':1（需 ' + need + ':1）。' +
        (/^Meets/i.test(verdict) ? '符合 WCAG AA 正文标准。' : '未达到 WCAG AA 正文标准。');
    }],

    // ---- FIDR 排位（懒加载 RankedView） ----
    [/^([\d.]+) s$/, '$1 秒'],
    [/^([\d.]+) ms$/, '$1 毫秒'],
    [/^(\d+) minutes?$/, '$1 分钟'],
    [/^(\d+) h (\d+) min$/, '$1 小时 $2 分'],
    [/^(\d+) min (\d+) s$/, '$1 分 $2 秒'],
    [/^(\d+) seconds? left to join the lobby$/, '剩余 $1 秒加入大厅'],
    [/^(\d+) seconds? left to accept$/, '剩余 $1 秒接受'],
    [/^(\d+) s to accept$/, '$1 秒内接受'],
    [/^(\d+) seconds? left$/, '剩余 $1 秒'],
    [/^(.+) sigil$/, '$1 徽记'],
    [/^(.+) left to upload$/, '上传剩余 $1'],
    [/^(.+) left to submit, time added$/, '提交剩余 $1（已增加时间）'],
    [/^(.+) left to submit$/, '提交剩余 $1'],
    [/^left$/, '剩余'],
    [/^(\d+) uploads?$/, '$1 次上传'],
    [/^(\d+) attempts?$/, '$1 次尝试'],
    [/^(\d+) of (\d+) failed$/, '$1 / $2 项失败'],
    [/^(\d+) failed$/, '失败 $1 项'],
    [/^(\d+) of (\d+) test players listed$/, '$1 / $2 名测试玩家已列出'],
    [/^(\d+) of (\d+) players accepted$/, '已接受 $1 / $2 名玩家'],
    [/^(\d+) of (\d+) accepted$/, '已接受 $1 / $2'],
    [/^(\d+) invites? out$/, '已发出 $1 个邀请'],
    [/^(\d+) unread$/, '$1 条未读'],
    [/^(\d+) win streak$/, '$1 连胜'],
    [/^(\d+) wins in a row$/, '$1 连胜'],
    [/^(\d+) of 4$/, '$1 / 4'],
    [/^Ban (\d+) of 4, ?$/, '禁用 $1 / 4，'],
    [/^Ban (\d+) of 4$/, '禁用 $1 / 4'],
    [/^(.+) invited you to a party$/, '$1 邀请你加入小队'],
    [/^(.+) invited you$/, '$1 邀请了你'],
    [/^(.+) after the call$/, '$1（调用后）'],
    [/^(.+) after the step before$/, '$1（较上一步）'],
    [/^(.+) from the start$/, '$1（自开始）'],
    [/^(.+): Ready$/, '$1：已准备'],
    [/^(.+): Not ready$/, '$1：未准备'],
    [/^(.+): accepted$/, '$1：已接受'],
    [/^(.+): waiting$/, '$1：等待中'],
    [/^(.+) is the host$/, '$1 是房主'],
    [/^,\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec), (\d{1,2}:\d{2}) to (\d{1,2}:\d{2}), (.+)$/, function (wd, d, mon, t1, t2, dur) {
      var wdZh = { Mon: '周一', Tue: '周二', Wed: '周三', Thu: '周四', Fri: '周五', Sat: '周六', Sun: '周日' }[wd];
      var durZh = zhEmbed(dur) || dur;
      return '，' + MONTHS[mon] + '月' + parseInt(d, 10) + '日 ' + wdZh + '，' + t1 + ' 至 ' + t2 + '，' + durZh;
    }],
    [/^(.+) is the map$/, '地图为 $1'],
    [/^You joined the party of (.+)$/, '你加入了 $1 的小队'],
    [/^Your party, (\d+) of (\d+)$/, '你的小队，$1 / $2'],
    [/^Their party: (.+), and your spot$/, '他们的小队：$1，以及你的位置'],
    [/^Accept the invite from (.+)$/, '接受来自 $1 的邀请'],
    [/^Decline the invite from (.+)$/, '拒绝来自 $1 的邀请'],
    [/^Cancel the invite to (.+)$/, '取消对 $1 的邀请'],
    [/^Invite to (.+) expires in (\d+) seconds$/, '给 $1 的邀请将在 $2 秒后过期'],
    [/^Did not answer in (\d+) s$/, '$1 秒内未应答'],
    [/^Couldn’t copy the (.+)\. Select it and copy it by hand\.$/, '无法复制$1。请手动选中并复制。'],
    [/^Cash (.+) and (.+)$/, '现金 $1 比 $2'],
    [/^Cashouts (.+) to (.+)$/, '提现比分 $1 比 $2'],
    [/^No winner (.+):(.+)$/, '无胜者 $1:$2'],
    [/^Elapsed time (.+)$/, '已用时间 $1'],
    [/^HTTP (\d+)$/, 'HTTP 状态 $1'],
    [/^Last (\d+) results, oldest first$/, '最近 $1 场结果（最早在前）'],
    [/^No ranked RS found\. The maximum start is (.+)$/, '未找到排位 RS，初始上限为 $1'],
    [/^Starting rating (.+) of the (.+) maximum$/, '初始评分 $1（上限 $2）'],
    [/^Time in queue (.+)$/, '排队时间 $1'],
    [/^Type the full Embark ID, for example (.+)#1234\.$/, '请输入完整的 Embark ID，例如 $1#1234。'],
    [/^Upload #(\d+)$/, '上传 #$1'],
    [/^Upload (.+)$/, '上传 $1'],
    [/^Win rate, last (\d+)$/, '胜率，最近 $1 场'],
    [/^Show all (\d+)$/, '显示全部 $1 项'],
    [/^Player …(.+)$/, '玩家 …$1'],
    [/^Series (\d+)$/, '连续 $1 场'],
    [/^Ready, (.+)$/, '已准备，$1'],
    [/^(.+) read differently$/, '$1 的读取结果不同'],
    [/^(\d+) more voters?$/, '还有 $1 名投票者'],
    [/^(.+): in one read only$/, '$1：仅在一次读取中出现'],
    [/^Team ([A-Za-z0-9]+) admin$/, '$1 队管理员'],
    [/^Team ([A-Za-z0-9]+)$/, '$1 队'],
    [/^Your vote, (\d+)$/, '你的投票，$1'],
    [/^Copy (.+)$/, '复制 $1'],
    [/^(\d+) of (\d+) bans made$/, '已禁用 $1 / $2'],
    [/^(.+), ban (\d+) of (\d+)$/, '$1，禁用 $2 / $3'],
    [/^(.+), bans done$/, '$1，禁用完成'],
    [/^(.+), (\d+) votes?, your vote, change your vote$/, '$1，$2 票，你的投票，点击更改投票'],
    [/^(.+), (\d+) votes?, your vote$/, '$1，$2 票，你的投票'],
    [/^(.+), (\d+) votes?$/, '$1，$2 票'],
    [/^([^.]+)\. Ban (\d+), (.+)\. Your vote$/, function (map, n, rest) { return map + '。禁用第 ' + n + ' 轮，' + (zhEmbed(rest) || rest) + '。你的投票'; }],
    [/^([^.]+)\. Ban (\d+), (.+)$/, function (map, n, rest) { return map + '。禁用第 ' + n + ' 轮，' + (zhEmbed(rest) || rest); }],
    [/^([^.]+)\. (.+)\. Your vote$/, function (map, rest) { return map + '。' + (zhEmbed(rest) || rest) + '。你的投票'; }],
    [/^([^.]+)\. Available$/, '$1。可用'],
    [/^([^.]+)\. (\d+) votes?$/, '$1。$2 票'],
    [/^The check took (.+) on average\.$/, '检查平均耗时 $1。'],
    [/^(\d+) uploads?: (.+)\. The check took (.+) on average\.$/, function (n, list, t) { return n + ' 次上传：' + zhUploadList(list) + '。检查平均耗时 ' + t + '。'; }],
    [/^(\d+) uploads?: (.+)\.$/, function (n, list) { return n + ' 次上传：' + zhUploadList(list) + '。'; }],
    [/^(.+), banned by (.+)$/, '$1，由 $2 禁用'],
    [/^(.+), (\d+) maps\. The map with the most votes wins\. A tie picks one of the tied maps at random\.$/, function (mode, n) {
      var m = zhEmbed(mode);
      return (m || mode) + '，共 ' + n + ' 张地图。票数最多的地图获胜；平票时从并列地图中随机选择一张。';
    }],
    [/^(.+) (is|are) banning$/, function (who, be) {
      return (who === 'A team' ? '一支队伍' : who) + (be === 'are' ? '正在禁用' : '正在禁用');
    }],
    [/^A team is banning$/, '一支队伍正在禁用'],
    [/^Your team bans next\.$/, '你的队伍接下来禁用。'],
    [/^Your team bans in (\d+) turns?\.$/, '你的队伍将在 $1 回合后禁用。'],
    [/^(.+), used by (.+)$/, '$1，使用者：$2'],
    [/^(\d+) of (\d+) maps?$/, '$1 / $2 张地图'],

    // ---- FIDR 私人大厅（懒加载 LobbyHost） ----
    [/^(.+) banned it at random$/, function (who) { return (zhEmbed(who) || who) + ' 随机禁用了它'; }],
    [/^(.+) banned it$/, function (who) { return (zhEmbed(who) || who) + ' 禁用了它'; }],
    [/^(\d+) teams?$/, '$1 支队伍'],
    [/^(\d+) maps?$/, '$1 张地图'],
    [/^(\d+) players?$/, '$1 名玩家'],
    [/^(\d+) spectators?$/, '$1 名观战者'],
    [/^(\d+) spots?$/, '$1 个位置'],
    [/^Actions for (.+)$/, '$1 的操作'],
    [/^Colour of (.+)$/, '$1 的颜色'],
    [/^Spectator colour of (.+)$/, '$1 的观战颜色'],
    [/^Name of (.+)$/, '$1 的名称'],
    [/^Copy Embark ID (.+)$/, '复制 Embark ID $1'],
    [/^Copy lobby code (.+)$/, '复制大厅代码 $1'],
    [/^Fewer (.+)$/, function (name) {
      return '减少' + (DICT[name] || DICT[name.charAt(0).toUpperCase() + name.slice(1)] || name);
    }],
    [/^More (.+)$/, function (name) {
      return '增加' + (DICT[name] || DICT[name.charAt(0).toUpperCase() + name.slice(1)] || name);
    }],
    [/^Fill (\d+) spectator places\?$/, '填补 $1 个观战位？'],
    [/^Fill 1 spectator place\?$/, '填补 1 个观战位？'],
    [/^Invite a player$/, '邀请玩家'],
    [/^Invite to (.+)$/, function (where) { return '邀请加入' + (zhEmbed(where) || where); }],
    [/^Invite (.+)$/, '邀请 $1'],
    [/^Map: (.+)$/, '地图：$1'],
    [/^Move (.+) to the spectators$/, '将 $1 移至观战席'],
    [/^Move (.+) to the waiting room$/, '将 $1 移至等候室'],
    [/^Move (.+) to (.+)$/, '将 $1 移至 $2'],
    [/^No open place for (.+) in a team$/, '队伍中没有空位可供 $1 加入'],
    [/^No open place for (.+) in another team$/, '其他队伍中没有空位可供 $1 加入'],
    [/^Open spot in (.+)$/, '$1 有空位'],
    [/^Pick captain for (.+)$/, '为 $1 选择队长'],
    [/^Picked at random from the (\d+) maps left\.$/, '从剩余 $1 张地图中随机选择。'],
    [/^Remove captain of (.+)$/, '移除 $1 的队长'],
    [/^Reset (.+)$/, '重置 $1'],
    [/^Search (\d+) blocked players$/, '搜索 $1 名已拉黑玩家'],
    [/^Search (.+) blocked players$/, '搜索已拉黑玩家'],
    [/^Showing (\d+) of (\d+)$/, '显示 $1 / $2'],
    [/^Unblock (.+)$/, '取消拉黑 $1'],
    [/^Voters: (.+)$/, '投票者：$1'],
    [/^(\d+) teams have a captain$/, '$1 支队伍已有队长'],
    [/^(\d+) of (\d+) teams have a captain$/, '$1 / $2 支队伍已有队长'],
    [/^(\d+) maps in the pool$/, '地图池中有 $1 张地图'],
    [/^in the pool$/, '在地图池中'],

    /* ================= v2.7.0 补漏：动态模板 / 好友 / 主题 / 排位 ================= */
    // ---- 好友 / 小队 ----
    [/^(\d+) friends? found$/, '找到 $1 位好友'],
    [/^No friend matches "(.+)"$/, '没有与“$1”匹配的好友'],
    [/^Your party, from your in-game party$/, '你的小队（来自游戏内小队）'],
    [/^Your party, (\d+) of (\d+)$/, '你的小队，$1 / $2'],
    [/^Remove (.+) from the party\?$/, '将 $1 移出小队？'],
    [/^Remove (.+) from the party$/, '将 $1 移出小队'],
    [/^Your vote, (\d+)$/, '你的投票，$1'],
    [/^Cash of team ([A-Z])$/, '$1 队现金'],
    [/^Team name of team ([A-Z])$/, '$1 队队名'],
    [/^(.+) invites out$/, '已发出 $1 个邀请'],

    // ---- 对局 / 排位 / 组队提示 ----
    [/^Your matches did not load\.$/, '你的对局加载失败。'],
    [/^The older matches did not load\. Try again\.$/, '更早的对局加载失败，请重试。'],
    [/^Finals\.ID did not start the test\. The other player must be a current site admin with a linked Embark account\.$/, 'Finals.ID 未开始测试。对方必须是已绑定 Embark 账号的现任站点管理员。'],
    [/^(.+) won (\d+):(\d+)$/, '$1 以 $2:$3 获胜'],
    [/^No cashout (.+):(.+)$/, '无提现 $1:$2'],
    [/^Win (\d+:\d+)$/, '胜 $1'],
    [/^Loss (\d+:\d+)$/, '负 $1'],
    [/^(\d+) of (\d+) players? (?:was|were) seen in the lobby\.(?: (\d+) of (\d+) (?:was|were) pulled into the match\.)?$/, function (a, b, c, d) {
      var r = '大厅中看到 ' + a + ' / ' + b + ' 名玩家。';
      if (c != null) r += ' ' + c + ' / ' + d + ' 名已拉入对局。';
      return r;
    }],
    [/^(\d+) of (\d+) (?:was|were) pulled into the match\.$/, '$1 / $2 名已拉入对局。'],
    [/^(\d+) teams? of (\d+)$/, '$1 支队伍，每队 $2 人'],
    [/^(.+) bans: (\d+) of (\d+)$/, '$1 禁用：$2 / $3'],
    [/^Lobby attempt (\d+)$/, '大厅尝试第 $1 次'],
    [/^Did not answer in (\d+) s$/, '$1 秒内未应答'],
    [/^(.+?)\. The invite waits (\d+) s\.$/, function (pre, n) { return zhEmbed(pre) + '。邀请等待 ' + n + ' 秒。'; }],
    [/^New (team|global) message from (.+?): (.*)\. Open match chat$/, function (kind, who, body) {
      return '新的' + (kind === 'team' ? '队伍' : '全局') + '消息，来自 ' + who + '：' + body + '。打开对局聊天';
    }],
    [/^(.+)\. Open match chat$/, '$1。打开对局聊天'],
    [/^The last match closed without a result\.(?: (.+))?$/, function (r) { return '上一场对局已关闭，没有结果。' + (r ? ' ' + zhEmbed(r) : ''); }],
    [/^The last match was voided\.(?: (.+))? No rating changed\.$/, function (r) { return '上一场对局已作废。' + (r ? ' ' + zhEmbed(r) + ' ' : '') + '评分未变化。'; }],
    [/^Rating graph: (\d+) rated matches, from (.+) to (.+) RS$/, '评分图表：$1 场计入评分的对局，从 $2 到 $3 RS'],
    [/^(\d+) rated match(?:es)? ago$/, '$1 场计入评分的对局前'],
    [/^(\d+) rated match(?:es)?$/, '$1 场计入评分的对局'],
    [/^in the last (\d+) rated matches$/, '最近 $1 场计入评分的对局'],
    [/^(\d+) of (\d+) with a winner$/, '$1 / $2 场有胜者'],
    [/^In the last (\d+) matches$/, '最近 $1 场对局中'],
    [/^Ahead of (.+)% of players$/, '领先 $1% 的玩家'],
    [/^Projected cutoff (.+)$/, '预计分数线 $1'],
    [/^Projected final cutoff (.+?), range (.+) to (.+)\. You are (.+) RS (above|below) it\.(?: (.+))?$/, function (c, lo, hi, d, side, tail) {
      return '预计最终分数线 ' + c + '（区间 ' + lo + ' 至 ' + hi + '）。你' + (side === 'above' ? '高出' : '低于') + '该线 ' + d + ' RS。' + (tail ? ' ' + zhEmbed(tail) : '');
    }],
    [/^Projected final cutoff (.+?)\. You are (.+) RS (above|below) it\.(?: (.+))?$/, function (c, d, side, tail) {
      return '预计最终分数线 ' + c + '。你' + (side === 'above' ? '高出' : '低于') + '该线 ' + d + ' RS。' + (tail ? ' ' + zhEmbed(tail) : '');
    }],
    [/^Projected final cutoff (.+?), range (.+) to (.+)\.$/, '预计最终分数线 $1（区间 $2 至 $3）。'],
    [/^Projected final cutoff (.+?)\.$/, '预计最终分数线 $1。'],
    [/^Stay in the top (\d+) to keep Ruby$/, '保持前 $1 名以保住红宝石'],
    [/^Ruby needs top (\d+), (.+) places to go$/, '红宝石段位需进入前 $1，还差 $2 名'],
    [/^Ruby needs top (\d+)$/, '红宝石段位需进入前 $1'],
    [/^Ready for (Bronze|Silver|Gold|Platinum|Diamond|Ruby|Master)$/, function (t) { return '已满足晋级' + (TIERS[t] || t) + '的条件'; }],

    // ---- 主题编辑器 / 导入导出 ----
    [/^Delete “(.+?)”\? This cannot be undone\.$/, function (n) { return '删除“' + (n === 'this theme' ? '此主题' : n) + '”？此操作无法撤销。'; }],
    [/^Delete “(.+?)”\? (.+) will use (.+) instead\. This cannot be undone\.$/, '删除“$1”？$2 将改用 $3。此操作无法撤销。'],
    [/^Delete (.+)$/, '删除 $1'],
    [/^Rename (.+)$/, '重命名 $1'],
    [/^Editing (.+)\. Changes save as you make them\.$/, '正在编辑 $1。更改会自动保存。'],
    [/^Unsaved draft from (.+)\. Save it as a custom theme or discard it\.$/, '来自 $1 的未保存草稿。将其保存为自定义主题或丢弃。'],
    [/^(.+) is read-only\. Your first change starts a draft\.$/, '$1 为只读。首次更改将创建草稿。'],
    [/^(.+) is larger than 64 KB, so it is not a theme file\. The theme did not change\.$/, '$1 超过 64 KB，不是主题文件。主题未更改。'],
    [/^Couldn't read (.+)\. The theme did not change\.$/, '无法读取 $1。主题未更改。'],
    [/^Not a theme: (.+)\. The theme did not change\.$/, '不是主题文件：$1。主题未更改。'],
    [/^Imported (.+)\.$/, '已导入 $1。'],
    [/^Couldn't save the file: (.+)$/, '无法保存文件：$1'],
    [/^Couldn't (enable|disable) autostart\.$/, function (w) { return '无法' + (w === 'enable' ? '启用' : '禁用') + '开机自启。'; }],
    [/^Saved to (.+)$/, '已保存到 $1'],
    [/^Wait (\d+)s$/, '等待 $1 秒'],
    [/^Switched to (.+)$/, '已切换到 $1'],
    [/^(.+) saturation and brightness$/, '$1 饱和度与亮度'],
    [/^Saturation (\d+)%, brightness (\d+)%$/, '饱和度 $1%，亮度 $2%'],
    [/^All (\d+) colors$/, '全部 $1 种颜色'],
    [/^Unknown theme (.+), the (.+) style uses the shared theme$/, '未知主题 $1，$2 样式使用共享主题'],
    [/^Unknown theme (.+), using Ruby$/, '未知主题 $1，改用红宝石'],
    [/^Unknown preset (.+), using Ruby$/, '未知预设 $1，改用红宝石'],
    [/^Unknown font for (.+), using the default$/, '无法识别 $1 的字体，改用默认字体'],
    [/^Unknown style (.+), ignoring its theme$/, '未知样式 $1，已忽略其主题'],
    [/^Unknown typography style (.+), ignored$/, '未知排版样式 $1，已忽略'],
    [/^Unknown map level (.+)$/, '未知地图名称 $1'],
    [/^Unknown seed preset (.+)$/, '未知种子预设 $1'],
    [/^Unnamed (.+) (\d+)$/, '未命名$1 $2'],
    [/^Invalid (.+), using 100%$/, '无效的 $1，改用 100%'],
    [/^Invalid color (.+), using the preset color$/, '无效颜色 $1，改用预设颜色'],
    [/^Invalid custom theme (.+), skipping it$/, '无效的自定义主题 $1，已跳过'],
    [/^Invalid name for custom theme (.+), using Custom theme$/, '自定义主题名称 $1 无效，改用“Custom theme”'],
    [/^Invalid overlay (.+), using the default$/, '无效叠加层 $1，改用默认值'],
    [/^Invalid text role (.+), ignored$/, '无效文本角色 $1，已忽略'],
    [/^Invalid text roles for (.+), using default text$/, '$1 的文本角色无效，改用默认文本'],
    [/^Invalid typography for (.+), using default text$/, '$1 的排版无效，改用默认文本'],
    [/^(.+) \((invalid color|invalid value|unknown key)\)$/, function (k, t) {
      return k + '（' + ({ 'invalid color': '无效颜色', 'invalid value': '无效数值', 'unknown key': '未知键' }[t] || t) + '）';
    }],
    [/^Name this (.+)$/, function (rest) {
      var m = /^(.+? )?(skin|animation|charm|sticker|spray|outfit|emote|card|picture)$/.exec(rest);
      if (!m) return '为此' + rest + '命名';
      var noun = { skin: '皮肤', animation: '动画', charm: '挂件', sticker: '贴纸', spray: '喷漆', outfit: '套装', emote: '表情', card: '卡片', picture: '图片' }[m[2]];
      return '为此 ' + (m[1] || '') + noun + '命名';
    }],
    [/^No pictures for this weapon yet\.$/, '该武器还没有图片。'],
    [/^No (skin|charm|sticker|spray|outfit|animation|picture) pictures yet\.$/, function (n) {
      return '还没有' + ({ skin: '皮肤', charm: '挂件', sticker: '贴纸', spray: '喷漆', outfit: '套装', animation: '动画', picture: '图片' }[n] || n) + '图片。';
    }],
    [/^Cosmetics for (.+)$/, '$1 的外观'],

    // ---- 武器 / 统计 / 延迟 ----
    [/^Kills by mode: (.+)\.$/, '各模式击杀：$1。'],
    [/^Mostly (.+): (\d+)% of the XP$/, function (cls, pct) { return '主要使用 ' + (DICT[cls] || cls) + '：占经验的 ' + pct + '%'; }],
    [/^All of it as (.+)$/, function (cls) { return '全部使用 ' + (DICT[cls] || cls); }],
    [/^Also used (.+) and (\d+) more$/, function (list, n) { return '还使用了 ' + list.replace(/, /g, '、') + ' 及另外 ' + n + ' 项'; }],
    [/^Also used (.+)$/, function (list) { return '还使用了 ' + list.replace(/, /g, '、'); }],
    [/^(\d+) ms average$/, '平均 $1 ms'],
    [/^(\d+) ms lowest$/, '最低 $1 ms'],
    [/^(\d+) ms highest$/, '最高 $1 ms'],
    [/^(\d+) ms 95th percentile$/, '95 百分位 $1 ms'],
    [/^(\d+) of (\d+) pings lost$/, '$1 / $2 个延迟数据包丢失'],
    [/^(\d+) pings lost$/, '$1 个延迟数据包丢失'],
    [/^(\d+) pings dropped$/, '$1 个数据包丢失'],
    [/^Ping over the match: all (\d+) pings lost\.$/, '整场对局延迟：全部 $1 个延迟数据包丢失。'],
    [/^Ping over the match: no reading\.$/, '整场对局延迟：无数据。'],
    [/^Ping over the match: (.+)\.$/, function (list) {
      return '整场对局延迟：' + list.split(', ').map(function (x) { return zhEmbed(x); }).join('，') + '。';
    }],

    // ---- 地图轮换 / 排队窗口 ----
    [/^Map not recorded\. (.+)\.$/, function (r) { return '地图未记录。' + zhEmbed(r) + '。'; }],
    [/^Map unknown\. (.+)$/, function (r) { return '地图未知。' + zhEmbed(r); }],
    [/^Map unknown\.$/, '地图未知。'],
    [/^Estimated from (.+?) \((\d+)% certain\)$/, function (src, pct) { return '根据' + zhEmbed(src) + '估算（' + pct + '% 确定）'; }],
    [/^Likely (.+) \((\d+)%\)$/, '可能是 $1（$2%）'],
    [/^Unknown \(one of (\d+) maps\)$/, '未知（$1 张地图之一）'],
    [/^Possible maps: (.+)\.$/, function (s) { return '可能的地图：' + s.split(', ').join('，') + '。'; }],
    [/^Up next: (.+)\.$/, function (s) { return '接下来：' + zhUpNext(s) + '。'; }],
    [/^Since (.+)$/, '自 $1'],
    [/^No queue window is scheduled for (.+)\.$/, '未排定 $1 的排队窗口。'],
    [/^(.+) has no queue windows now\. New windows show here\.$/, '$1 目前没有排队窗口。新窗口会显示在这里。'],
    [/^(.+) has no queue windows in (.+) now\. New windows show here\.$/, '$1 目前在 $2 没有排队窗口。新窗口会显示在这里。'],
    [/^The queue opens at (.+?)\.$/, function (t) { return '排队将在 ' + zhTime(t) + ' 开启。'; }],
    [/^The queue is going to open at (.+?)\.$/, function (t) { return '排队将在 ' + zhTime(t) + ' 开启。'; }],
    [/^Next queue window starts at (.+?)\.$/, function (t) { return '下一个排队窗口将在 ' + zhTime(t) + ' 开始。'; }],
    [/^(.+) opens soon$/, '$1 即将开放'],
    [/^(.+) opens at (.+)$/, function (w, t) { return w + ' 将于 ' + zhTime(t) + ' 开放'; }],

    // ---- 邀请 / 准备 ----
    [/^The invite from (.+) expired\.$/, '来自 $1 的邀请已过期。'],
    [/^(.+) cancelled the invite\.$/, '$1 取消了邀请。'],
    [/^You declined the invite from (.+)\.$/, '你拒绝了来自 $1 的邀请。'],
    [/^Another invite in (\d+) s$/, '下一份邀请将在 $1 秒后'],
    [/^Another invite in (\d+) (?:second|seconds)$/, '下一份邀请将在 $1 秒后'],
    [/^The invite waits (\d+) s\.$/, '邀请等待 $1 秒。'],
    [/^Two invites are out\.$/, '已发出两份邀请。'],
    [/^Two invites are out\. If you press Find game now, you queue alone\.$/, '已发出两份邀请。如果现在点击寻找对局，你将会单人排队。'],
    [/^If you press Find game now, you queue alone\.$/, '如果现在点击寻找对局，你将会单人排队。'],
    [/^Press Find game to queue again in Solos\.$/, '点击寻找对局即可再次单人排队。'],
    [/^Solos only meet Solos\. (.+)$/, function (r) { return '单人只匹配单人。' + zhEmbed(r); }],
    [/^You play alone now\. (.+)$/, function (r) { return '你现在独自游戏。' + zhEmbed(r); }],
    [/^You queue in Solos in (.+?)\.$/, function (r) { return '你将在 ' + zhDur(r) + '后开始单人排队。'; }],
    [/^Starting the queue in (.+?)\.$/, function (r) { return '将在 ' + zhDur(r) + '后开始排队。'; }],
    [/^Press Ready\. The party queues when every member is ready in (.+?)\.$/, function (r) { return '请点击准备。所有成员在 ' + zhDur(r) + '准备就绪后，小队将开始排队。'; }],
    [/^You are ready\. The party queues when every member is ready in (.+?)\.$/, function (r) { return '你已准备。所有成员在 ' + zhDur(r) + '准备就绪后，小队将开始排队。'; }],
    [/^You are ready\.$/, '你已准备。'],
    [/^(.+) are ready in (.+?)\.$/, function (who, r) { return who + ' 已在 ' + zhDur(r) + '准备就绪。'; }],
    [/^(.+?) ready in (.+?)\. Pick the same region to queue together\.$/, function (who, r) { return who + ' 已在 ' + r + ' 准备就绪。请选择同一地区以便一起排队。'; }],
    [/^Waiting for (.+) to accept\.$/, '等待 $1 接受。'],
    [/^(.+) has (\d+) s to accept\.$/, '$1 还有 $2 秒接受。'],
    [/^(.+) does not have the Finals\.ID app open\.$/, '$1 没有打开 Finals.ID 应用。'],
    [/^(.+) is not registered in FIDR\. Ask your friend to register\.$/, '$1 尚未注册 FIDR，请让好友先注册。'],
    [/^(.+) left the party\.$/, '$1 离开了小队。'],
    [/^(.+) left\.$/, '$1 离开了。'],
    [/^(.+) until the queue window opens$/, function (d) { return '距排队窗口开启还有 ' + zhDur(d); }],
    [/^(.+) until you can queue again$/, function (d) { return '距可再次排队还有 ' + zhDur(d); }],

    // ---- 申诉 / 封禁 / 截图提示 ----
    [/^FIDR has no placement matches\. Your starting rating is the higher of your ranked RS this season and your highest ranked RS last season, up to a maximum of (.+)\.$/, 'FIDR 没有定级赛。你的初始评分取本赛季排位 RS 与上赛季最高排位 RS 中的较高值，上限为 $1。'],
    [/^Finals\.ID added (.+) to the clock\. If Finals\.ID cannot set the result when the clock ends, each player with no valid screenshot gets a loss\.$/, 'Finals.ID 为倒计时增加了 $1。如果倒计时结束时 Finals.ID 无法判定结果，未提交有效截图的玩家都将判负。'],
    [/^Finals\.ID added time, so the clock shows (.+) again\. This occurs only one time in each match\.$/, 'Finals.ID 增加了时间，因此倒计时重新显示为 $1。每场对局仅会发生一次。'],
    [/^If this continues for (.+) matches in a row, you get a temporary block from matchmaking\. To remove this warning, upload a screenshot after each match\.$/, '如果连续 $1 场都如此，你将被暂时禁止匹配。每场对局后上传截图即可解除此警告。'],
    [/^No screenshots have been submitted in the last (.+) matches\.$/, '最近 $1 场对局均未提交截图。'],
    [/^You missed (.+) ready checks in the last (.+) days\.$/, '你在最近 $2 天内错过了 $1 次准备确认。'],
    [/^At (.+), you get a temporary block from matchmaking\. Each missed ready check leaves the count after (.+) days\.$/, '到 $1 时，你将被暂时禁止匹配。每次错过的准备确认会在 $2 天后从计数中移除。'],
    [/^This is your (.+) block\. The next block (.+)\.$/, function (d, h) { return '这是你的第 ' + d + ' 次封禁。下一次封禁' + zhEmbed(h) + '。'; }],
    [/^You can queue again (.+)\.$/, function (t) { return '你可以再次排队：' + zhTime(t) + '。'; }],
    [/^Choose a screenshot of (\d+) MB or less\.$/, '请选择不超过 $1 MB 的截图。'],
    [/^(\d+) screenshots show a different result$/, '有 $1 张截图显示的结果不同'],
    [/^(.+) missing from (.+)$/, '$1 不在 $2 中'],
    [/^(.+) missing from (\d+) teams$/, '$1 不在 $2 支队伍中'],
    [/^(.+) patches changed it$/, '$1 个补丁改动了它'],

    // ---- 杂项提示 ----
    [/^Connected in (\d+) ms\.(?: (.+))?$/, function (ms, extra) { return '连接耗时 ' + ms + ' 毫秒。' + (extra ? ' ' + zhEmbed(extra) : ''); }],
    [/^Contrast not measured: (.+)\. Use hex colors for the reference contrast check\.$/, '未测量对比度：$1。请使用十六进制颜色进行参考对比度检查。'],
    [/^could not open the privacy page: (.+)$/, '无法打开隐私页面：$1'],
    [/^previous season matches unavailable: (.+)$/, '上一赛季对局不可用：$1'],
    [/^and (\d+) more\. Click the dot to see all\.$/, '以及另外 $1 项。点击圆点查看全部。'],
    [/^(.+), (\d+) maps\. The map with the most votes wins\. A tie picks one of the tied maps at random\.$/, function (mode, n) {
      return (zhEmbed(mode) || mode) + '，' + n + ' 张地图。票数最多的地图获胜。平票时从并列地图中随机抽取一张。';
    }],
    [/^(.+?) You did not submit a valid screenshot, so this match counts as a loss for you\.$/, function (pre) { return zhTime(pre) + ' 你未提交有效截图，因此本场对局判你负。'; }],
    [/^(.+?) You submitted a valid screenshot, so your rating does not change\.$/, function (pre) { return zhTime(pre) + ' 你已提交有效截图，因此评分不变。'; }],
    [/^(.+) is open\. You can queue there by changing your region, but beware of ping issues\.$/, '$1 已开放。你可以切换地区前往排队，但请注意网络延迟问题。'],
    [/^(.+) is open until (.+)\. You can queue there by changing your region, but beware of ping issues\.$/, function (r, t) { return r + ' 开放至 ' + zhTime(t) + '。你可以切换地区前往排队，但请注意网络延迟问题。'; }],
    [/^(.+) Discord did not answer\. Try again\.$/, function (pre) { return zhEmbed(pre) + ' Discord 未响应，请重试。'; }],
    [/^(.+) The bot has no permission in Discord\.$/, function (pre) { return zhEmbed(pre) + ' 机器人在 Discord 中没有权限。'; }],
    [/^(.+) Too many tickets are open\. Try again later\.$/, function (pre) { return zhEmbed(pre) + ' 打开的工单过多，请稍后再试。'; }],
    [/^(.+) Try again\.$/, function (pre) { return zhEmbed(pre) + ' 请重试。'; }],
    [/^(.+), seat (\d+)$/, '$1，座位 $2'],
    [/^(.+), rank compare (.+)$/, function (p, t) { return zhEmbed(p) + '，排名对比 ' + (t === 'on' ? '开启' : t === 'off' ? '关闭' : zhEmbed(t)); }],
    [/^(.+), next (.+)$/, function (s, m) { return zhEmbed(s) + '，下一张 ' + m; }],
    [/^(.+) \(max (.+)\)\.$/, '$1（最大 $2）。'],
    [/^(\d+) maps were left\. The app picked (.+) at random\.$/, '剩余 $1 张地图。应用随机抽取了 $2。'],
    [/^That is about (.+) RS per day until the season ends\.(?: (.+))?$/, function (v, tail) { return '约合赛季结束前每天 ' + v + ' RS。' + (tail ? ' ' + zhEmbed(tail) : ''); }],
    [/^(.+), same day$/, '$1，同一天'],
    [/^(.+) closes in (.+)$/, function (w, d) { return w + '，将在 ' + zhDur(d) + '后关闭'; }],
    [/^(.+) open until (.+)$/, function (w, t) { return w + ' 开放至 ' + zhTime(t); }],
    [/^(.+) per match$/, '每场 $1'],
    [/^(.+) did the most: ([\d,]+) kills, (.+) damage$/, '$1 贡献最多：$2 次击杀，$3 伤害'],
    [/^(.+) tied on (\d+) votes?\. The app picked (.+) at random\.$/, function (names, n, map) { return zhEmbed(names) + ' 以 ' + n + ' 票并列。应用随机抽取了 ' + map + '。'; }],
    [/^(.+) over the limit for (.+)$/, '$1 超出 $2 的上限'],
    [/^(.+)\. Open rank graph$/, '$1。打开排位分图表'],
    [/^(.+?) not tracked between (.+) and (.+)$/, function (w, a, b) { return zhEmbed(w) + ' 未记录（' + zhTime(a) + ' 至 ' + zhTime(b) + ' 之间）'; }],
    [/^Nobody voted\. The app picked (.+) at random\.$/, '无人投票。应用随机抽取了 $1。'],
    [/^Not in the list yet\. Pick its picture from the unnamed (.+)\.$/, function (n) { var zh = { skin: '皮肤', charm: '挂件', sticker: '贴纸', spray: '喷漆', outfit: '套装', animation: '动画', picture: '图片' }[n] || n; return '尚未收录。请从未命名的' + zh + '中选择其图片。'; }],
    [/^Opponent (\d+)$/, '对手 $1'],
    [/^The queue closes at (.+?) in (.+?)\.$/, function (t, d) { return '排队将在 ' + zhDur(d) + '后于 ' + zhTime(t) + ' 关闭。'; }],
    [/^Wait for (.+) to join or the invite to run out\.$/, '等待 $1 加入，或等待邀请过期。'],
    [/^Waiting for (.+?)$/, function (who) { return '等待 ' + zhEmbed(who); }],
    [/^You did not accept the match in time\. (.+)$/, function (r) { return '你未及时接受对局。' + zhEmbed(r); }],
    [/^lasts (.+)$/, function (d) { return '持续 ' + zhDur(d); }],
    [/^The match starts on (.+)\.$/, '对局将在 $1 开始。'],
    [/^Each team bans (\d+) maps? when the match starts\. (\d+) maps? in the pool\.$/, '每支队伍在开局时禁用 $1 张地图。地图池中共 $2 张地图。'],
    [/^(.+) is the map$/, '地图为 $1'],
    [/^(.+) are banning$/, '$1 正在禁用'],
    [/^(.+) is banning$/, '$1 正在禁用'],
    // 「离开期间的变化」摘要：多段统计以逗号拼接
    [/^((?:\d+ (?:kills?|match(?:es)?|rounds? won?)|[\d.,]+[kKmM]? damage|.+? played)(?:, (?:\d+ (?:kills?|match(?:es)?|rounds? won?)|[\d.,]+[kKmM]? damage|.+? played))*)$/, function (all) {
      var parts = all.split(/,\s+/), out = [];
      for (var i = 0; i < parts.length; i++) {
        var p = zhEmbed(parts[i]);
        out.push(p === null ? parts[i] : p);
      }
      return out.join('，');
    }]
  ];

  /* ------------------------- 翻译核心 ------------------------- */
  function translateCore(core) {
    if (PROTECT.has(core)) return null;
    if (Object.prototype.hasOwnProperty.call(DICT, core)) return DICT[core];
    // 界面文案里偶尔带不换行空格（&nbsp;），归一化后再查词典与规则
    if (core.indexOf('\u00a0') !== -1) {
      core = core.replace(/\u00a0/g, ' ');
      if (Object.prototype.hasOwnProperty.call(DICT, core)) return DICT[core];
    }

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
  var UNIT_ZH = {
    match: '场对局', matches: '场对局', '对局': '场对局',
    use: '次使用', uses: '次使用', dmg: '伤害', round: '回合', rounds: '回合',
    kill: '次击杀', kills: '次击杀', win: '胜', wins: '胜', loss: '负', losses: '负',
    item: '项', items: '项', day: '天', days: '天', xp: '经验'
  };

  function translateTextNode(node) {
    if (applied.get(node) === node.nodeValue) return;
    var parent = node.parentElement;
    if (!parent || isBlocked(parent)) return;

    var raw = node.nodeValue;
    if (!raw) return;

    // 近期战绩（W/L）单字母：仅在 form/streak 容器内转换
    var trimmed = raw.trim();
    // 表格里的 12 小时制时间被拆成 <span class="rt-clock">8:58</span><span class="rt-mer"> PM</span>
    if ((trimmed === 'AM' || trimmed === 'PM') && parent.classList && parent.classList.contains('rt-mer')) {
      var prev = parent.previousElementSibling;
      var pt = prev ? (prev.textContent || '').trim() : '';
      if (/^\d{1,2}:\d{2}$/.test(pt)) {
        var hm = pt.split(':');
        prev.textContent = to24h(hm[0], hm[1], trimmed);
        node.nodeValue = '';
        return;
      }
    }
    if (trimmed === 'W' || trimmed === 'L') {
      var holder = parent.closest('[class*="form"],[class*="streak"],[class*="Form"],[class*="Streak"]');
      if (holder) {
        var zhLetter = trimmed === 'W' ? '胜' : '负';
        node.nodeValue = raw.replace(trimmed, zhLetter);
        applied.set(node, node.nodeValue);
      }
      return;
    }

    // 计数短语：<b>2</b> Matches / <b>195</b> uses / <b>397k</b> dmg 里的量词单独成节点时，
    // 看前面的兄弟节点是否以数字结尾，再按量词译出；表头里单独出现的 Matches 仍走词典
    var unitKey = trimmed === '对局' ? '对局' : trimmed.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(UNIT_ZH, unitKey)) {
      var acc = '', sib = node.previousSibling, guard = 0;
      while (sib && guard++ < 6 && acc.length < 12) {
        acc = (sib.textContent || '') + acc;
        sib = sib.previousSibling;
      }
      if (/(\d+)\s*$/.test(acc)) {
        node.nodeValue = raw.replace(trimmed, UNIT_ZH[unitKey]);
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

    // 设置页上下文：卡片标题里的 General / Sessions 指设置分组，而非「概览 / 会话记录」；
    // 资料图按钮 Change 应为「更改」（武器补丁类型仍用词典的「变化」）
    var out = null;
    var ctx = null;
    if (trimmed) {
      var titleBox = parent.closest ? parent.closest('.sv-title, .sv-card-head') : null;
      if (titleBox) {
        if (trimmed === 'General') ctx = '通用';
        else if (trimmed === 'Sessions') ctx = '会话';
      } else if (trimmed === 'Change' && parent.tagName === 'BUTTON' &&
                 typeof parent.className === 'string' && /(^|\s)sv-btn(\s|$)/.test(parent.className)) {
        ctx = '更改';
      }
    }
    out = ctx !== null ? raw.replace(trimmed, ctx) : translateString(raw);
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
      '选取率按职业分别统计，而非面向全体玩家：重型武器的选取率，是它在全部重型武器选取中的占比，轻型与中型不计入。'],
    [/The stats show your average compared with every other/,
      '统计数据为你的平均值，对比对象是其他所有 <em>活跃</em> 的 finals.id 用户。'],
    [/^Attribute Finals\.id prominently beside the data and link to/,
      '请将 Finals.id 醒目地标注在数据旁，并链接到 Finals.id。可执行文件的下载只能引导至 finals.id/download。']
  ];

  function tryPhrase(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName !== 'P') return false;
    var txt = (el.textContent || '').trim();
    if (!txt || txt.length > 300) return false;
    // 环境数据物品页空状态：JSX 把句子拆成 "No " + 类别 + " picks in this period."
    var em = /^No ([a-z]+) (picks in this period\.|was played in this mode and period\.|has ([\d,]+) games in this period yet\.)$/.exec(txt);
    if (em) {
      var nouns = { weapon: '武器', gadget: '道具', specialization: '专精', item: '物品' };
      if (nouns[em[1]]) {
        var zhOut;
        if (em[2] === 'picks in this period.') zhOut = '此时间段内没有' + nouns[em[1]] + '选取。';
        else if (em[2] === 'was played in this mode and period.') zhOut = '此模式与时间段内没有' + nouns[em[1]] + '数据。';
        else zhOut = '此时间段内没有' + nouns[em[1]] + '达到 ' + em[3] + ' 场对局。';
        if (el.textContent !== zhOut) el.textContent = zhOut;
        return true;
      }
    }
    for (var i = 0; i < PHRASE_HTML.length; i++) {
      if (!PHRASE_HTML[i][0].test(txt)) continue;
      var want = PHRASE_HTML[i][1];
      if (el.innerHTML !== want) el.innerHTML = want;
      return true;
    }
    return false;
  }

  /* --------- 更新内容弹窗：含 **加粗** / [链接](url) 的条目需按 token 原地翻译 --------- */
  // 日志条目被 Preact 渲染成「文本节点 + <strong>/<a> + 文本节点」的混合结构，
  // 整句无法作为单个文本节点命中词典，故按与客户端相同的 Markdown 规则拆 token，
  // 逐节点写入译文（保留 <strong>/<a> 节点本身，避免破坏 Preact 的节点引用）。
  var MD_RE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
  function mdTokens(s) {
    var out = [], last = 0, m;
    MD_RE.lastIndex = 0;
    while ((m = MD_RE.exec(s))) {
      if (m.index > last) out.push({ kind: 't', text: s.slice(last, m.index) });
      if (m[3] !== undefined) out.push({ kind: 'a', text: m[2], href: m[3] });
      else out.push({ kind: 'b', text: m[1] });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push({ kind: 't', text: s.slice(last) });
    return out;
  }
  function tryChangelogRich(el) {
    if (!el || el.nodeType !== 1 || !el.closest) return false;
    if (!el.closest('.changelog-modal')) return false;
    var nodes = [], plain = '', c, i;
    for (c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { nodes.push(c); plain += c.nodeValue; }
      else if (c.nodeType === 1 && (c.tagName === 'STRONG' || c.tagName === 'A')) {
        nodes.push(c); plain += c.textContent || '';
      } else if (c.nodeType === 1 && c.tagName === 'UL') {
        // 嵌套子列表由它自己的 li 处理
      } else return false;
    }
    if (!nodes.length) return false;
    var zh = null;
    if (Object.prototype.hasOwnProperty.call(DICT, plain)) zh = DICT[plain];
    else {
      var norm = plain.replace(/\s+/g, ' ').trim();
      if (norm !== plain && Object.prototype.hasOwnProperty.call(DICT, norm)) zh = DICT[norm];
    }
    if (typeof zh !== 'string' || !/\*\*|\[[^\]]+\]\(https?:/.test(zh)) return false;
    var want = mdTokens(zh);
    if (want.length !== nodes.length) return false;
    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i], k = want[i].kind;
      if (n.nodeType === 3) { if (k !== 't') return false; }
      else if (n.tagName === 'STRONG') { if (k !== 'b') return false; }
      else if (n.tagName === 'A') { if (k !== 'a') return false; }
    }
    for (i = 0; i < nodes.length; i++) {
      var node = nodes[i], tok = want[i];
      if (node.nodeType === 3) {
        node.nodeValue = tok.text;
        applied.set(node, tok.text);
      } else {
        var tn = node.firstChild;
        if (!tn || tn.nodeType !== 3 || tn.nextSibling) return false;
        tn.nodeValue = tok.text;
        applied.set(tn, tok.text);
      }
    }
    return true;
  }
  function applyChangelog(root) {
    if (!root) return;
    var modal = null;
    if (root.nodeType === 1) {
      if (root.classList && root.classList.contains('changelog-modal')) modal = root;
      else if (root.closest) modal = root.closest('.changelog-modal');
    } else if (root.nodeType === 3 && root.parentElement && root.parentElement.closest) {
      modal = root.parentElement.closest('.changelog-modal');
    }
    if (!modal || !modal.querySelectorAll) return;
    var els = modal.querySelectorAll('.changelog-body li, .changelog-body p');
    for (var i = 0; i < els.length; i++) {
      try { tryChangelogRich(els[i]); } catch (e) { /* 忽略单点失败 */ }
    }
  }

  function applyPhrases(root) {
    if (!root || !root.querySelectorAll) return;
    var els = root.querySelectorAll('p');
    for (var i = 0; i < els.length; i++) {
      try { tryPhrase(els[i]); } catch (e) { /* 忽略单点失败 */ }
    }
  }

  var ATTRS = ['placeholder', 'title', 'aria-label', 'aria-valuetext', 'alt', 'data-tip', 'data-tooltip'];
  var ATTR_SEL = '[placeholder],[title],[aria-label],[aria-valuetext],[alt],[data-tip],[data-tooltip]';

  function translateAttrs(el) {
    // 输入框内容属用户数据不可动，但 placeholder 等属性应翻译
    var isField = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
    // 图表根 <svg> 自带无障碍 aria-label（如排位分走势图），其内部节点仍不碰
    var isSvgRoot = el.tagName && el.tagName.toLowerCase() === 'svg';
    if (!isField && !isSvgRoot && isBlocked(el)) return;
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
    if (root.nodeType === 3) {
      if (root.parentElement && root.parentElement.closest) {
        var cmod = root.parentElement.closest('.changelog-modal');
        if (cmod) { processNode(cmod); return; }
      }
      translateTextNode(root);
      return;
    }
    if (root.nodeType !== 1) return;
    if (root.closest) {
      var cmod2 = root.closest('.changelog-modal');
      if (cmod2 && cmod2 !== root) { processNode(cmod2); return; }
    }
    if (isBlocked(root)) return;

    // 更新内容弹窗的富文本条目优先按 Markdown token 处理，
    // 否则内部文本节点先被逐个翻译会把整句打散
    applyChangelog(root);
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
  // 图表坐标轴里的 "20 Oct" 这类日期标签
  var CANVAS_RULES = [
    [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, function (d, m) {
      return MONTHS[m] + '月' + parseInt(d, 10) + '日';
    }]
  ];

  function installCanvasHook() {
    if (window.__FZ_CANVAS__) return;
    var proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
    if (!proto || !proto.fillText) return;
    var orig = proto.fillText;

    proto.fillText = function (text, x, y) {
      var zh = null;
      if (typeof text === 'string') {
        if (Object.prototype.hasOwnProperty.call(CANVAS_DICT, text)) {
          zh = CANVAS_DICT[text];
        } else {
          for (var i = 0; i < CANVAS_RULES.length; i++) {
            if (CANVAS_RULES[i][0].test(text)) {
              zh = text.replace(CANVAS_RULES[i][0], CANVAS_RULES[i][1]);
              break;
            }
          }
        }
      }
      if (zh !== null && zh !== text) {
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
    while (pending.length) {
      var list = pending;
      pending = [];
      for (var i = 0; i < list.length; i++) {
        try { processNode(list[i]); } catch (e) { /* 单点失败不影响其余 */ }
      }
    }
  }
  function schedule(node) {
    pending.push(node);
    if (scheduled) return;
    scheduled = true;
    // 必须用微任务：客户端隐藏到托盘后页面 visibilityState=hidden，
    // rAF 不再回调、setTimeout 被节流到最长 1 分钟一次；
    // 只有微任务（Promise / queueMicrotask）在隐藏页面里仍立即执行。
    if (typeof queueMicrotask === 'function') queueMicrotask(flush);
    else if (typeof Promise === 'function') Promise.resolve().then(flush);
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
    // 从托盘 / 最小化恢复显示时补扫一遍，兜住隐藏期间可能错过的动态内容
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { try { run(); } catch (e) { /* 忽略 */ } }
    });
    // 调试入口
    window.__FZ_APP__ = { DICT: DICT, PROTECT: PROTECT, RULES: RULES, translateString: translateString, run: run };
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
