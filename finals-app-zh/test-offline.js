/*
 * 离线自测：不启动客户端，直接验证词典与规则
 *   node test-offline.js
 */
const fs = require('fs');
const path = require('path');

global.window = { __FZ_DICT: JSON.parse(fs.readFileSync(path.join(__dirname, 'dict.json'), 'utf8')) };
const eng = require('./engine-app.js');
const t = eng.translateString;

let pass = 0, fail = 0;
function eq(input, expect) {
  const got = t(input);
  if (got === expect) { pass++; return; }
  fail++;
  console.log('  ✗ %j\n      期望 %j\n      实际 %j', input, expect, got);
}
function untouched(input) {
  const got = t(input);
  if (got === null) { pass++; return; }
  fail++;
  console.log('  ✗ %j 不应被翻译，实际 %j', input, got);
}

console.log('[1] 界面标签');
eq('Win rate', '胜率');
eq('Rounds', '回合');
eq('Cashed Out', '提现总额');
eq('Career Over Time', '生涯趋势');
eq('Round win rate by class', '各体型回合胜率');
eq('Most recent tracked match', '最近追踪的对局');
eq('Session active', '会话有效');
eq('Refresh token', '刷新令牌');
eq('Lobby Management', '大厅管理');
eq('Map', '地图');
eq('Last 10', '近 10 场');
eq('All tracked', '全部已追踪');
eq('No trend yet', '暂无趋势');
eq('flat', '平');

console.log('[2] 动态模板');
eq('Until 22:08, next Fortune Stadium', '至 22:08，下一张 Fortune Stadium');
eq('Until 22:06', '至 22:06');
eq('Lvl 165', '165 级');
eq('2 kills', '2 次击杀');
eq('314 dpk', '314 伤害/击杀');
eq('top 8%', '前 8%');
eq('▲ 15.3 pp', '▲ 15.3 个百分点');
eq('8 tracked', '已追踪 8 项');
eq('0 / 10 slots used', '已使用 0 / 10 个名额');
eq('of 10 personal slots', '共 10 个个人名额');
eq('Updated 2m ago', '2 分钟前更新');
eq('Gold 3', '黄金 3');
eq('Unranked', '未定级');
eq('23h 58m', '23 小时 58 分');
eq('72d 0h', '72 天 0 小时');
eq('Dec 10, 10:01 PM', '12月10日 22:01');
eq('Today 9:24 PM', '今天 21:24');
eq('Yesterday 9:24 PM', '昨天 21:24');
eq('Dec 7', '12月7日');
eq('1st', '第 1 名');
eq('Led by TonyaDucKing#2441', '队长：TonyaDucKing#2441');
eq('Bearer minted for C4nnelli4', '已为 C4nnelli4 生成会话令牌');
eq('App, API & Website by', '客户端、API 与网站：');
eq('DevOps by', '运维：');
eq('Logo by', '标志：');

console.log('[3] 道具与专精');
eq('Breach Charge', '破壁炸药');
eq('Defibrillator', '除颤器');
eq('Cloaking Device', '隐形装置');
eq('Healing Beam', '治疗射线');
eq('Mesh Shield', '网格护盾');
eq('Shockwave', '冲击波');
eq('Breach Drill', '破拆钻机');

console.log('[4] 武器名 / 地图名必须保持英文');
['AKM', 'FCAR', 'XP-54', 'M11', 'Lewis Gun', 'Sword', 'Flamethrower', 'MGL32', 'ShAK-50',
 'Bernal', 'Monaco', 'Seoul', 'Skyway Stadium', 'Las Vegas Stadium', 'NOZOMI/CITADEL',
 'SYS$HORIZON', 'Fangwai City', 'Galaxy Estates', 'Fortune Stadium'].forEach(untouched);

console.log('[5] 用户内容与数字不受影响');
['Camellia#1925', 'TonyaDucKing#2441', '[DSG]', '@tyrthurey', '10,385', '42.3%',
 '±0', '—', '5:25', '#104,780'].forEach(untouched);

console.log('[5b] 统计表头应译出');
[['K/D', '击杀/死亡'], ['K / D', '击杀/死亡'], ['W', '胜'], ['L', '负']].forEach(function (p) {
  eq(p[0], p[1]);
});

console.log('[6] 设置页 / 会话记录页 / 数据页');
eq('Launch on startup', '开机时启动');
eq('Close to tray', '关闭时缩到托盘');
eq('Profile privacy', '个人资料隐私');
eq('Rank score', '排位分');
eq('Revoke session token', '吊销会话令牌');
eq('Check for updates', '检查更新');
eq('Refresh sessions', '刷新会话');
eq('Time in game', '游戏时间');
eq('best day', '最佳单日');
eq('played', '已游玩');
eq('Specializations', '专精');
eq('Win Rate by day', '按日胜率');
eq('Class not recorded', '体型未记录');
eq('Hide your loadouts.', '隐藏你的配装。');

console.log('[7] 属性与悬停提示');
eq('Settings', '设置');
eq('Lobby Management', '大厅管理');
eq('Appearance', '外观');

console.log('[8] 无障碍标签 / 悬停提示');
eq('Power Shift. Current map. Skyway Stadium. Until 23:04. 6:33 left.',
   '平台争霸。当前地图 Skyway Stadium，持续至 23:04，剩余 6:33。');
eq('Team Deathmatch. Current map. Monaco. Until 23:00. 2:33 left.',
   '团队死斗。当前地图 Monaco，持续至 23:00，剩余 2:33。');
eq('Running win rate across tracked matches, averaged over the last 10.',
   '最近 10 场被追踪对局的滚动胜率。');
eq('Kills per death, averaged over your last 10 matches.', '最近 10 场对局的场均击杀/死亡比。');
eq('Combat score per match, averaged over your last 10.', '最近 10 场对局的场均战斗分。');
eq('Your rank among tracked players with this weapon', '该武器在已追踪玩家中的排名');
eq('Club tag DSG', '俱乐部标签 DSG');
eq('Match type', '对局类型');
eq('Descending. Switch to ascending', '降序，点击改为升序');
eq('League: All leagues', '联赛：全部联赛');
eq('SH1900, weapon. Total: Kills 308, Damage 99k, Per kill 323, Share of your kills 1%, ' +
   'Share of your damage 1%. #1,377 of 3,480, Ahead of 60% of players.',
   'SH1900（武器）。合计：击杀 308，伤害 99k，每次击杀 323，占你总击杀的 1%，' +
   '占你总伤害的 1%。第 1,377 / 共 3,480 名，领先 60% 的玩家。');
eq('Anti-Gravity Cube, weapon. Total: Kills 1, Damage 0, Per kill 0, Share of your kills 0%. ' +
   '#541 of 877, Ahead of 0% of players.',
   'Anti-Gravity Cube（武器）。合计：击杀 1，伤害 0，每次击杀 0，占你总击杀的 0%。' +
   '第 541 / 共 877 名，领先 0% 的玩家。');
eq('Team Deathmatch. Current map. Monaco. Changing soon. 1:13 left. ' +
   'Map change imminent. Your next match may use the next map.',
   '团队死斗。当前地图 Monaco，即将轮换，剩余 1:13。下一场可能已换图。');
eq('Loading RS history…', '正在加载排名分历史…');
eq('Heavy Hitters', '重装出击');
eq('K/D above your average', 'K/D 高于你的平均');
eq('Below your average', '低于你的平均');
// 地图名、武器名在属性串里也必须原样保留
eq('Point Break. Current map. Starlight Hollow. Until 23:00. 2:33 left.',
   '金爆点。当前地图 Starlight Hollow，持续至 23:00，剩余 2:33。');

console.log('[9] v2.7.0 新增界面');
eq('Map Stats', '地图统计');
eq('Place', '排名');
eq('Last 24 h', '近 24 小时');
eq('4,090 RS to Platinum', '距铂金还差 4,090 RS');
eq('0 RS in 24 h', '24 小时内 0 RS');
eq('Season peak 25,910 RS', '赛季最高 25,910 RS');
eq('Gold 2, place 77,685. Open rank graph', '黄金 2，排名 77,685。打开排位分图表');
eq('Rank graph', '排位分图表');
eq('S12 (current)', 'S12（当前）');
eq('Compare to S11', '对比 S11');
eq('2d ago', '2 天前');
eq('8:58 PM', '20:58');
eq('Until 22:08, next Fortune Stadium', '至 22:08，下一张 Fortune Stadium');
eq('Next', '下一段位');
eq('You', '你');
eq('Average', '平均');
eq('Top 33%', '前 33%');
eq('Bottom 42%', '后 42%');
eq('Best map', '最佳地图');
eq('Worst map', '最差地图');
eq('Few matches', '对局太少');
eq('Play rate', '选取率');
eq('NOZOMI/CITADEL, 34 matches, win rate 47%, average 41%, Top 33%',
   'NOZOMI/CITADEL，34 场对局，胜率 47%，平均 41%，前 33%');
eq('Starlight Hollow, 4 matches, win rate 0%, no comparison: Few matches',
   'Starlight Hollow，4 场对局，胜率 0%，暂不对比：对局太少');
eq('Average of 33,743 games by 1,277 players Players count after 10 games on this map',
   '平均来自 1,277 名玩家的 33,743 场对局；玩家在该地图打满 10 场后计入。');
eq('Sort by pick rate on all maps', '按全地图选取率排序');
eq('Sort by pick rate on Monaco', '按 Monaco 选取率排序');
eq('Open Lewis Gun', '查看 Lewis Gun');
eq('Unknown mode', '未知模式');
eq('Elims', '淘汰');
eq('10 more items', '还有 10 项');
eq('All 16 items', '全部 16 项');
eq('6k dmg', '6k 伤害');
eq('3/9 rounds', '3/9 回合');
eq('K/D over 5', '近 5 场 K/D');
eq('7.87 kills', '7.87 次击杀');
eq('1 patch changed it', '有 1 个补丁改动了它');
eq('Session, Tue 15 Dec, 19:13 to 21:10, 1h 57m', '会话：12月15日 周二，19:13 至 21:10，1 小时 57 分');
eq('Casual 8', '休闲 8 场');
eq('Matches, oldest first: 1 win, 7 losses', '对局（最早在前）：1 胜 7 负');
eq('3rd place, NOZOMI/CITADEL', '第 3 名，NOZOMI/CITADEL');
eq('Loss, Galaxy Estates', '失败，Galaxy Estates');
eq('Weapons and gadgets', '武器与道具');
eq('‹ Sessions', '‹ 会话记录');
eq('Record', '战绩');
eq('RS Δ', '排位分 Δ');
eq('Class split', '体型分布');
eq('Loads as matches arrive…', '随对局到达逐步加载…');
eq('Contrast: Text on background 15.61:1 (needs 4.5:1). Meets WCAG AA body-text threshold.',
   '对比度：背景上的正文 15.61:1（需 4.5:1）。符合 WCAG AA 正文标准。');
eq('Move Match History earlier', '上移 对局记录');
eq('Match History tab', '对局记录标签页');
eq('Ranked map card', '排位地图卡片');
eq('App title and logo', '应用标题与标志');
eq('PROFILE TABS', '资料页标签');
eq('NETWORK', '网络');
eq('API Docs', 'API 文档');
eq('Server peak', null);
eq('Third-party', null);
console.log('[10] 武器/道具统计长说明（aria-label）');
eq('Flamethrower, weapon. Total: Kills 11,678, Damage 3.7M, Share of your kills 24%, Share of your damage 21%. Kills by mode: Ranked 940, Casual 10,738.',
   'Flamethrower（武器）。合计：击杀 11,678，伤害 3.7M，占你总击杀的 24%，占你总伤害的 21%。各模式击杀：排位 940，休闲 10,738。');
eq('C4, weapon. Total: Kills 106, Damage 33k, Share of your kills 0%, Share of your damage 0%. Kills by mode: Ranked 53, Casual 53.',
   'C4（武器）。合计：击杀 106，伤害 33k，占你总击杀的 0%，占你总伤害的 0%。各模式击杀：排位 53，休闲 53。');
eq('Anti-Gravity Cube, weapon. Total: Kills 1, Damage 0, Share of your kills 0%.',
   'Anti-Gravity Cube（武器）。合计：击杀 1，伤害 0，占你总击杀的 0%。');
eq('Goo Grenade, gadget. This match: Kills 1, Damage 50, XP 100. Total: Kills 10, Damage 500.',
   'Goo Grenade（道具）。本场对局：击杀 1，伤害 50，经验 100。合计：击杀 10，伤害 500。');
eq('SH1900, weapon. Ranked: Kills 20, Damage 1k. #12 of 300, Ahead of 96% of players.',
   'SH1900（武器）。排位：击杀 20，伤害 1k。第 12 / 共 300 名，领先 96% 的玩家。');
eq('Kills 49,173. Counts only kills credited to a known weapon, so it can be lower than your career kills. Kills by the environment and by unidentified items are not in the weapon list.',
   '击杀 49,173。仅统计归属于已知武器的击杀，因此可能低于你的生涯击杀数。环境与未识别物品造成的击杀不计入武器列表。');
eq('2,447 XP', '2,447 经验');
eq('Current season', '当前赛季');
eq('QC', '快速提现');
eq('PS', '平台争霸');
eq('TDM', '团队死斗');
eq('PB', '金爆点');
eq('Point Break', '金爆点');
eq('Head 2 Head', '硬碰硬');
eq('HH', '重装出击');
eq('Ranked, Cashout & Quick Cash. Current map. Skyway Stadium. Until 22:16, next SYS$HORIZON. ' +
   '4:07 left. Up next: SYS$HORIZON in 5 min, NOZOMI/CITADEL in 13 min, Fangwai City in 21 min, Bernal in 29 min.',
   '排位、提现与快速提现。当前地图 Skyway Stadium，持续至 22:16，下一张 SYS$HORIZON，剩余 4:07。' +
   '接下来：SYS$HORIZON（5 分钟后），NOZOMI/CITADEL（13 分钟后），Fangwai City（21 分钟后），Bernal（29 分钟后）。');
eq('Refresh loadouts from the server', '从服务器刷新配装');
eq('Cosmetic not yet identified', '尚未识别的外观');
eq('dmg', '伤害');
eq('ends in', '剩余');
eq('3 min', '3 分钟');
eq('1 h 30 min', '1 小时 30 分');
eq('Unknown item', '未知物品');
eq('Refreshing…', '正在刷新…');
eq("Charge 'N' Slam, specialization. This match: Kills 4, Damage 444, Share of your kills 40%, Share of your damage 17%. Total: Kills 2,486, Damage 936k. #88 of 3,758, Ahead of 98% of players.",
   "Charge 'N' Slam（专精）。本场对局：击杀 4，伤害 444，占你总击杀的 40%，占你总伤害的 17%。合计：击杀 2,486，伤害 936k。第 88 / 共 3,758 名，领先 98% 的玩家。");
eq('XP', '经验');
eq('Presets', '预设');
eq("You're not in a private game", '你不在私人对局中');
eq('Checking for a private game', '正在检查私人对局');
console.log('[11] 环境数据：武器详情子页（随时间变化 / 补丁 / 地图 / 联赛 / 玩家）');
eq('By map', '按地图');
eq('By league', '按联赛');
eq('Who uses it', '使用者');
eq('Uses', '使用次数');
eq('Share of all uses', '占全部使用次数');
eq('Period', '区间');
eq('Period start', '区间起点');
eq('Period end', '区间终点');
eq('What use rate means', '使用率说明');
eq('What win rate means', '胜率说明');
eq('Fix', '修复');
eq('LEWIS GUN views', 'LEWIS GUN 视图');
eq('20 Oct', '10月20日');
eq('20 Oct 2026', '2026年10月20日');
eq('Period: 20 Oct to 15 Dec 2026', '区间：2026年10月20日至12月15日');
eq('Show Season 11 from 19 Sep to 20 Oct 2026', '查看第 11 赛季（2026年9月19日至10月20日）');
eq('20 Oct to 15 Dec 2026. Arrow keys move the period one day, seven with Shift.',
   '2026年10月20日至12月15日。方向键每次移动一天，按住 Shift 移动七天。');
eq('20 Oct 2026. Arrow keys move it one day, seven with Shift. Dragging snaps to patches.',
   '2026年10月20日。方向键每次移动一天，按住 Shift 移动七天。拖动会对齐到补丁日期。');
eq('Use rate of the Lewis Gun among Heavy picks, 20 Oct to 15 Dec 2026. Whole period 29.8%.',
   'Lewis Gun 在壮硕选取中的使用率，2026年10月20日至12月15日。全期 29.8%。');
eq('Win rate of the Lewis Gun with a 95 percent range, and the heavy average as a dashed line, 20 Oct to 15 Dec 2026. Whole period 52.0%.',
   'Lewis Gun 的胜率（95% 区间，虚线为壮硕平均），2026年10月20日至12月15日。全期 52.0%。');
eq('Kills per use of the Lewis Gun, 20 Oct to 15 Dec 2026. Whole period 7.87.',
   'Lewis Gun 每次使用的击杀数，2026年10月20日至12月15日。全期 7.87。');
eq('Kyoto: pick rate 39.68 percent, all maps 34.26 percent.', 'Kyoto：选取率 39.68%，全地图 34.26%。');
eq('Kyoto: win rate 55.6 percent, range 52.6 to 58.6 percent, everyone 45.7 percent.',
   'Kyoto：胜率 55.6%，区间 52.6%–58.6%，所有人 45.7%。');
eq('Las Vegas: win rate –, everyone 22.2 percent.', 'Las Vegas：胜率 –，所有人 22.2%。');
eq('All leagues: use rate 34.4 percent, all leagues 34.4 percent.', '全部联赛：使用率 34.4%，全部联赛 34.4%。');
eq('Ruby: win rate 73.4 percent, range 70.8 to 75.9 percent, Heavy average 69.1 percent.',
   '红宝石：胜率 73.4%，区间 70.8%–75.9%，壮硕平均 69.1%。');
eq('share of 壮硕 picks', '占壮硕选取');
eq('4 players, few', '4 名玩家，样本不足');
eq('League is known for Ranked only. 358 uses where the league was not known are left out. Fewer than 10 players in a league is flagged: those numbers describe a few people.',
   '联赛仅记录排位对局，另有 358 次使用因联赛未知未计入。联赛内玩家少于 10 人时会标注为样本不足：这些数据只代表少数玩家。');
eq('Use rate: Share of picks among items of the same kind and class. For a Heavy weapon, its share of all Heavy weapon picks. A gadget that two classes can use is counted across both classes combined. Win rate: Share of tournaments won outright: the team won the final. Reaching the final or winning a round does not count as a win.',
   '使用率：在同类型、同职业的物品中被选取的比例。对壮硕武器而言，即占全部壮硕武器选取的比例；两个职业都可使用的道具会合并计入这两个职业。胜率：直接赢得锦标赛的比例，即队伍赢下决赛；仅进入决赛或赢下某一回合不计为胜场。');
eq('Changes in 12.0.0', '12.0.0 改动');
eq('Via New Weapon System', '来源：新武器系统');

console.log('[12] 动态模板补漏：好友 / 主题编辑 / 排位提示 / 组队状态');
eq('0 friends found', '找到 0 位好友');
eq('1 friend found', '找到 1 位好友');
eq('No friend matches "abc"', '没有与“abc”匹配的好友');
eq('Your party, from your in-game party', '你的小队（来自游戏内小队）');
eq('Remove Alice from the party?', '将 Alice 移出小队？');
eq('Remove Alice from the party', '将 Alice 移出小队');
eq('Your matches did not load.', '你的对局加载失败。');
eq('The older matches did not load. Try again.', '更早的对局加载失败，请重试。');
eq('Team A won 3:2', 'Team A 以 3:2 获胜');
eq('Win 3:2', '胜 3:2');
eq('Loss 1:2', '负 1:2');
eq('No cashout 0:0', '无提现 0:0');
eq('2 of 3 players were seen in the lobby. 1 of 3 was pulled into the match.', '大厅中看到 2 / 3 名玩家。 1 / 3 名已拉入对局。');
eq('Lobby attempt 2', '大厅尝试第 2 次');
eq('Online. The invite waits 300 s.', '在线。邀请等待 300 秒。');
eq('New team message from Alice: hi. Open match chat', '新的队伍消息，来自 Alice：hi。打开对局聊天');
eq('Rating graph: 3 rated matches, from 1,000 to 1,200 RS', '评分图表：3 场计入评分的对局，从 1,000 到 1,200 RS');
eq('1 rated match', '1 场计入评分的对局');
eq('5 rated matches', '5 场计入评分的对局');
eq('in the last 3 rated matches', '最近 3 场计入评分的对局');
eq('In the last 10 matches', '最近 10 场对局中');
eq('Ahead of 95% of players', '领先 95% 的玩家');
eq('Projected cutoff 1,000', '预计分数线 1,000');
eq('Projected final cutoff 1,000. You are 50 RS below it.', '预计最终分数线 1,000。你低于该线 50 RS。');
eq('Stay in the top 500 to keep Ruby', '保持前 500 名以保住红宝石');
eq('Ruby needs top 500, 20 places to go', '红宝石段位需进入前 500，还差 20 名');
eq('Ready for Diamond', '已满足晋级钻石的条件');
eq('Delete “MyTheme”? This cannot be undone.', '删除“MyTheme”？此操作无法撤销。');
eq('Delete “MyTheme”? 2 colors and 1 shade value will use Ruby instead. This cannot be undone.', '删除“MyTheme”？2 colors and 1 shade value 将改用 Ruby。此操作无法撤销。');
eq('Delete MyTheme', '删除 MyTheme');
eq('Rename MyTheme', '重命名 MyTheme');
eq('Editing MyTheme. Changes save as you make them.', '正在编辑 MyTheme。更改会自动保存。');
eq('Unsaved draft from Old. Save it as a custom theme or discard it.', '来自 Old 的未保存草稿。将其保存为自定义主题或丢弃。');
eq('MyTheme is larger than 64 KB, so it is not a theme file. The theme did not change.', 'MyTheme 超过 64 KB，不是主题文件。主题未更改。');
eq("Couldn't enable autostart.", '无法启用开机自启。');
eq('Saved to file.json', '已保存到 file.json');
eq('Wait 5s', '等待 5 秒');
eq('Saturation 50%, brightness 60%', '饱和度 50%，亮度 60%');
eq('All 12 colors', '全部 12 种颜色');
eq('Name this skin', '为此 皮肤命名');
eq('Name this AKM skin', '为此 AKM 皮肤命名');
eq('No pictures for this weapon yet.', '该武器还没有图片。');
eq('No skin pictures yet.', '还没有皮肤图片。');
eq('Cosmetics for AKM', 'AKM 的外观');
eq('Mostly Light: 50% of the XP', '主要使用 轻巧：占经验的 50%');
eq('All of it as Heavy', '全部使用 壮硕');
eq('Also used AKM, FCAR and 2 more', '还使用了 AKM、FCAR 及另外 2 项');
eq('20 ms average', '平均 20 ms');
eq('25 ms 95th percentile', '95 百分位 25 ms');
eq('3 of 5 pings lost', '3 / 5 个延迟数据包丢失');
eq('Ping over the match: all 3 pings lost.', '整场对局延迟：全部 3 个延迟数据包丢失。');
eq('Ping over the match: 20 ms average, 10 ms lowest.', '整场对局延迟：平均 20 ms，最低 10 ms。');
eq('Map not recorded. Estimated from the map rotation.', '地图未记录。根据地图轮换估算。');
eq('Likely Monaco (80%)', '可能是 Monaco（80%）');
eq('Unknown (one of 3 maps)', '未知（3 张地图之一）');
eq('Possible maps: Monaco 50%, Las Vegas 50%.', '可能的地图：Monaco 50%，Las Vegas 50%。');
eq('Up next: Monaco in 5 min.', '接下来：Monaco（5 分钟后）。');
eq('No queue window is scheduled for Ranked.', '未排定排位的排队窗口。');
eq('The queue opens at 2:30 PM.', '排队将在 14:30 开启。');
eq('The invite from Alice expired.', '来自 Alice 的邀请已过期。');
eq('You declined the invite from Alice.', '你拒绝了来自 Alice 的邀请。');
eq('Another invite in 10 s', '下一份邀请将在 10 秒后');
eq('Two invites are out. If you press Find game now, you queue alone.', '已发出两份邀请。如果现在点击寻找对局，你将会单人排队。');
eq('You queue in Solos in 5 minutes.', '你将在 5 分钟后开始单人排队。');
eq('Press Ready. The party queues when every member is ready in EU.', '请点击准备。所有成员在 EU准备就绪后，小队将开始排队。');
eq('Alice and Bob are ready in EU.', 'Alice and Bob 已在 EU准备就绪。');
eq('Waiting for Alice to accept.', '等待 Alice 接受。');
eq('Alice has 30 s to accept.', 'Alice 还有 30 秒接受。');
eq('Alice does not have the Finals.ID app open.', 'Alice 没有打开 Finals.ID 应用。');
eq('Alice left the party.', 'Alice 离开了小队。');
eq('Choose a screenshot of 2 MB or less.', '请选择不超过 2 MB 的截图。');
eq('Connected in 120 ms.', '连接耗时 120 毫秒。');
eq('Private match, 5 maps. The map with the most votes wins. A tie picks one of the tied maps at random.', '私人对局，共 5 张地图。票数最多的地图获胜；平票时从并列地图中随机选择一张。');
eq('The match starts on Monaco.', '对局将在 Monaco 开始。');
eq('Each team bans 2 maps when the match starts. 6 maps in the pool.', '每支队伍在开局时禁用 2 张地图。地图池中共 6 张地图。');
eq(', Tue 15 Dec, 19:13 to 21:10, 1h 57m', '，12月15日 周二，19:13 至 21:10，1 小时 57 分');
eq('Weapon kills', '武器击杀');
eq('Submit', '提交');
eq('Name it', '命名');
eq('All other modes', '其他所有模式');
eq('Live Game', '实时对局');
eq('Mythic', '神话');
eq('Epic', '史诗');
eq('game lobby code', '游戏大厅代码');
console.log('[13] v2.8.0 新增界面');
// 排队窗口 / 地区
eq('Open now until 8:40 PM', '现在开放至 20:40');
eq('Open now', '现在开放');
eq('Solos closed', '单人已关闭');
eq('Queue closed', '排队已关闭');
eq('Solos opens soon', '单人即将开放');
eq('Trios opens at 8:40 PM.', '三人将于20:40开放。');
eq('Trios opens at 8:40 PM tomorrow.', '三人将于明天 20:40开放。');
eq('Trios opens at 8:40 PM on Monday 22 Dec.', '三人将于12月22日 周一 20:40开放。');
eq('The queue opens at 8:40 PM on Monday 22 Dec.', '排队将在 12月22日 周一 20:40 开启。');
eq('The queue is going to open at 8:40 PM tomorrow.', '排队将在 明天 20:40 开启。');
eq('Next queue window starts at 8:40 PM.', '下一个排队窗口将于20:40开始。');
eq('The next Solos queue window opens in 2 hours at 8:45 PM.', '下一个单人排队窗口将于2 小时后 20:45开启。');
eq('Solos in EU', '单人（EU）');
eq('Trios in Europe', '三人（欧洲）');
eq('Coming Solos queue windows in EU', '即将到来的单人排队窗口（EU）');
eq('Coming queue windows in EU', '即将到来的排队窗口（EU）');
eq('Solos has no queue windows in EU now. New windows show here.', '单人目前在 EU 没有排队窗口。新窗口会显示在这里。');
eq('EU has no queue windows now. New windows show here.', 'EU目前没有排队窗口。新窗口会显示在这里。');
eq('Queue closes in 5 minutes', '排队将在 5 分钟后关闭');
eq('Queue open until 8:40 PM', '排队 开放至 20:40');
eq('Europe is open until 20:40. You can queue there by changing your region, but beware of ping issues.', '欧洲 开放至 20:40。你可以切换地区前往排队，但请注意网络延迟问题。');
eq('North America is open. You can queue there by changing your region, but beware of ping issues.', '北美 已开放。你可以切换地区前往排队，但请注意网络延迟问题。');
eq('Alice is ready in Europe. Pick the same region to queue together.', 'Alice 已在 欧洲 准备就绪。请选择同一地区以便一起排队。');
eq('A player, Bob and Carol are ready in EU. Pick the same region to queue together.', '某玩家, Bob and Carol 已在 EU 准备就绪。请选择同一地区以便一起排队。');
eq('2 of 3 ready', '2 / 3 已准备');
eq('in 2 hours at 20:40', '2 小时后 20:40');
eq('tomorrow at 20:40', '明天 20:40');
eq('on Monday 22 at 20:40', '周一 22日 20:40');
eq('on December 22 at 20:40', '12月22日 20:40');
// 名次与时间
eq('7th-8th', '第 7–8 名');
eq('1st-4th', '第 1–4 名');
eq('17th-24th', '第 17–24 名');
eq('up 120 places in 24 h', '24 小时内上升 120 名');
eq('down 5 places in 24 h', '24 小时内下降 5 名');
eq('no change in 24 h', '24 小时内无变化');
eq('updated 3d ago', '3 天前更新');
eq('updated Dec 15', '12月15日 更新');
eq('Time zone: Europe/Berlin', '时区：Europe/Berlin');
eq('1 hour', '1 小时');
eq('6 hours', '6 小时');
eq('23:00 to 23:59', '23:00 至 23:59');
eq('20 to 30 ms', '20 至 30 毫秒');
eq('2-player party', '2 人小队');
eq('You can change your name again on 22 December.', '你可以在 12月22日 再次更改名字。');
eq('You can change your name again on 22 December 2027.', '你可以在 2027年12月22日 再次更改名字。');
eq('Too many requests. Try again in 30 seconds.', '请求过于频繁，请在 30 秒后重试。');
eq('Likely Kyoto (52.3%)', '可能是 Kyoto（52.3%）');
eq('AKM: win rate 52.4%.', 'AKM：胜率 52.4%。');
// 账号 / 设置页 / 诊断 / 退出
eq('Account', '账号');
eq('Your finals.id profile and the accounts linked to it.', '你的 finals.id 个人资料及关联的账号。');
eq('Profile picture', '头像');
eq('Not set', '未设置');
eq('Edit', '编辑');
eq('Not linked', '未关联');
eq('Link', '关联');
eq('Unlink', '取消关联');
eq('Open in browser', '在浏览器中打开');
eq('Copy to clipboard', '复制到剪贴板');
eq('Waiting for the link in your browser.', '正在等待你在浏览器中完成关联。');
eq('Open the Live Game tab', '打开实时对局标签页');
eq('Open the Live Game tab when a game starts', '游戏开始时打开实时对局标签页');
eq('Linked as Camellia', '已关联为 Camellia');
eq('Link Discord', '关联 Discord');
eq('Link Twitch', '关联 Twitch');
eq("Couldn't sign out. Check your connection and try again.", '无法退出登录，请检查网络连接后重试。');
eq('Signing out…', '正在退出登录…');
eq('Sign out', '退出登录');
eq('Sign out everywhere', '在所有设备退出登录');
eq('Twitch extension', 'Twitch 扩展');
eq('Show my name', '显示我的名字');
eq('Show my club tag', '显示我的俱乐部标签');
eq('Show the #1234 after your name.', '在名字后显示 #1234。');
eq('Your name is hidden, so your global rank is too.', '名字已隐藏，因此全球排名也会隐藏。');
eq('Discord and share cards', 'Discord 与分享卡片');
eq('Discord profile type', 'Discord 资料卡类型');
eq('Link preview type', '链接预览类型');
eq('Overview (compact row)', '概览（紧凑行）');
eq('Summary', '摘要');
eq('Automatic', '自动');
eq('Brand red', '品牌红');
eq('In use', '使用中');
eq('Supporter', '支持者');
eq('Card color', '卡片颜色');
eq('Rank color', '排位颜色');
eq('Graphics card', '显卡');
eq('Restart to apply', '重启后生效');
eq('The app closes and opens again.', '应用会关闭并重新打开。');
eq("Couldn't restart the app.", '无法重启应用。');
eq('How often', '发送频率');
eq('Every session', '每场会话');
eq('Every few hours', '每隔几小时');
eq('Daily digest', '每日摘要');
eq('Diagnostics', '诊断');
eq('Usage Telemetry', '使用情况遥测');
eq('Crash analytics', '崩溃分析');
eq('Send diagnostics', '发送诊断信息');
eq('Sends a detailed log to me.', '向我发送详细日志。');
eq('What went wrong?', '出了什么问题？');
eq('Your code is', '你的代码是');
eq('. The report goes out within a minute.', '。报告将在一分钟内发送。');
eq('The finals.id bot sends each finished play session\'s card to your DMs. Not available yet.', 'finals.id 机器人会将每次完成的游玩会话卡片发送到你的私信。暂不可用。');
eq('Extra colors are for Ko-fi supporters. Link your Discord to your Ko-fi and join the Finals.ID Discord to get your Supporter role.', '额外配色面向 Ko-fi 支持者。将你的 Discord 关联到 Ko-fi 并加入 Finals.ID Discord 即可获得支持者身份。');
eq('Built-in themes stay as they are, so your changes are a draft. Save them as a custom theme or discard them.', '内置主题保持不变，因此你的更改只是草稿。请将其保存为自定义主题或丢弃。');
eq('2 colors and 1 shade value. Save them as a new theme or over one of your custom themes.', '2 种颜色和 1 个色阶。请将其保存为新主题，或覆盖你的某个自定义主题。');
eq('Low contrast: Main text 3.20:1 (needs 4.5:1). Adjust it if it is hard to read.', '低对比度：Main text 3.20:1（需 4.5:1）。如难以辨认请调整。');
eq('Default (Outfit)', '默认（Outfit）');
eq('the Classic style', '经典 样式');
eq('Admin in chat: Bob', '管理员（聊天中）：Bob');
eq('2 missing', '缺少 2 名');

console.log('[14] 地图统计详情 / 环境数据胜率与物品详情 / 大厅管理');
// 地图统计详情
eq('vs 41% average', '平均 41%');
eq('Tournament finishes (7)', '锦标赛成绩（7）');
eq('1st: 1', '第 1 名：1');
eq('5th-8th: 1', '第 5–8 名：1');
eq('39 matches', '39 场对局');
eq('1 match', '1 场对局');
eq('6 matches named no class.', '6 场对局未记录体型。');
eq('1 match named no class.', '1 场对局未记录体型。');
eq('Compared with Everyone, 1,406 players on this map.', '与所有人对比：此地图上有 1,406 名玩家。');
eq('Compared with Everyone in Ranked, Diamond and above, 1,234 players on this map.', '与排位的所有人（钻石及以上）对比：此地图上有 1,234 名玩家。');
eq('A match played with two classes counts for both, so these add up to 52, not 39.', '双体型对局会同时计入两个体型，因此合计为 52，而非 39。');
eq('Play 3 more scored games on this map to compare', '在此地图再打 3 场计分对局即可对比');
eq('Play 2 more games on this map to compare', '在此地图再打 2 场对局即可对比');
eq('reached 3, through 2', '到达 3 次，晋级 2 次');
eq('2.5 kills, 1,200 dmg', '2.5 次击杀，1,200 伤害');
eq('Only 3 players in this pool. Pick a wider league range to compare.', '此范围内仅有 3 名玩家，请扩大联赛范围后再对比。');
eq('No matches in Ranked in Season 12 yet.', '排位模式在第 12 赛季暂无对局。');
eq('No matches in Season 12 yet.', '第 12 赛季暂无对局。');
eq('NOZOMI/CITADEL, 39 matches, win rate 41%, average 41%, Top 46%', 'NOZOMI/CITADEL，39 场对局，胜率 41%，平均 41%，前 46%');
eq('Monaco, 1 match, win rate 38%, no comparison: Few players', 'Monaco，1 场对局，胜率 38%，暂不对比：玩家太少');
eq('Monaco, 39 matches, win rate 38%, no comparison: All time', 'Monaco，39 场对局，胜率 38%，暂不对比：全部时间');
eq('1 run whose finish the stored rounds do not settle.', '1 场对局的名次无法由已存回合判定。');
eq('Light 43%, Medium 33%, Heavy 24%', '轻巧 43%，中等 33%，壮硕 24%');
eq('Tournament finishes and casual rounds', '锦标赛成绩与休闲回合');
eq('Your five item sets', '你的五套配装');
eq('What you carry on this map', '你在此地图上使用的物品');
// 环境数据：胜率视图与物品详情页
eq('Above baseline', '高于基线');
eq('Within noise', '在噪声范围内');
eq('Below baseline', '低于基线');
eq('Near median', '接近中位');
eq('+16 pts', '+16 个百分点');
eq('+12.6 to +17.0', '+12.6 至 +17.0');
eq('−0.9 to +5.9', '−0.9 至 +5.9');
eq('1 weapon under 300 games', '300 场以下的武器：1 个');
eq('2 weapons under 300 games', '300 场以下的武器：2 个');
eq('Gold and above', '黄金及以上');
eq('Diamond and below', '钻石及以下');
eq('No', '否');
eq('Yes', '是');
eq('Las Vegas: win rate 0.0 percent, everyone 22.2 percent.', 'Las Vegas：胜率 0.0%，所有人 22.2%。');
eq('Ruby: win rate 0.0 percent, Heavy average 22.2 percent.', '红宝石：胜率 0.0%，壮硕平均 22.2%。');
eq('Ruby: win rate 0.0 percent, range 1.0 to 2.0 percent, Heavy average 22.2 percent.', '红宝石：胜率 0.0%，区间 1.0%–2.0%，壮硕平均 22.2%。');
eq('Ruby: win rate –, Heavy average 22.2 percent.', '红宝石：胜率 –，壮硕平均 22.2%。');
eq('Ruby: win rate 0.0 percent, Class average 22.2 percent.', '红宝石：胜率 0.0%，体型平均 22.2%。');
eq('Ruby: win rate –.', 'Ruby：胜率 –。');
eq('No uses', '无使用');
eq('1,234 damage', '1,234 伤害');
eq('0.8 damage', '0.8 伤害');
// 榜单 / 俱乐部 / 物品空态 / 其他
eq('Anonymous', '匿名');
eq('None recorded.', '暂无记录。');
eq('All map cards are hidden in Settings.', '所有地图卡片已在设置中隐藏。');
eq('Loading current map…', '正在加载当前地图…');
eq('#3 of 100 players', '第 3 名，共 100 名玩家');
eq('Win rate on this board', '本榜单胜率');
eq('1 member', '1 名成员');
eq('83 members', '83 名成员');
eq('Stats cover 12 tracked members', '统计覆盖已追踪的 12 名成员');
eq('best of 3 weapons', '3 把武器中的最佳');
eq('Zipline', '滑索');
eq('Season 12. Arrow keys move the period one day, seven with Shift.', '第 12 赛季。方向键每次移动一天，按住 Shift 移动七天。');
eq('All time. Arrow keys move it one day, seven with Shift. Dragging snaps to patches.', '全部时间。方向键每次移动一天，按住 Shift 移动七天。拖动会对齐到补丁日期。');
// 大厅管理与私人大厅
eq('Open spot', '空位');
eq('Open spot in Spectators', '观战者有空位');
eq('Open blocked list', '打开已屏蔽列表');
eq('Open match history', '打开对局记录');
eq('Open from any tab', '可从任意标签页打开');
eq('Open the Lobby Manager, private match ABC123', '打开大厅管理，私人对局 ABC123');
eq('Open a map to see more details like the loadout you used, your results, trends and matches.', '打开地图可查看更多详情，例如你使用的配装、战绩、趋势与对局。');
eq('Invite to Spectators', '邀请加入观战者');
eq('Invite a player', '邀请玩家');
eq('Invite Alice#1234', '邀请 Alice#1234');
eq('3 kicked', '已踢出 3 人');
eq('3 blocked', '已屏蔽 3 人');
eq('1,234 seed', '种子分 1,234');
eq('1,234 total', '合计 1,234');
eq('3 spots open', '3 个空位');
eq('12 in the pool, 2 excluded', '地图池中有 12 张，已排除 2 张');
eq('Each team bans 2 maps when the match starts. 5 maps in the pool.', '每支队伍在开局时禁用 2 张地图。地图池中共 5 张地图。');
eq('2 of 6 bans made', '已禁用 2 / 6');
eq('Starting the game from the app is required for functionality like map voting to work.', '需从客户端启动游戏，地图投票等功能才能正常工作。');
eq('Click a player on a team to make them its captain. A captain moves players between teams in the app.', '点击队伍中的玩家可设其为队长。队长可在客户端内调整玩家所属队伍。');
eq('Expires in 20 s', '20 秒后过期');
eq('The rating graph shows on Profile after 10 matches.', '评分图表将在 10 场对局后显示在资料页。');
eq('Your in-game party stays, because a player of your new party is in it.', '你的游戏内小队会保留，因为新小队中有成员正在其中。');
eq('Team A won 3:2', 'Team A 以 3:2 获胜');
eq('3 online', '3 人在线');
// v2.8.1 / v2.8.2：测试版切换、附加模式与计分板
eq('Some scores are hidden', '部分得分被隐藏');
eq('This scoreboard is from before the end of the round. Take the screenshot after the round, when every score shows.', '这张计分板截自回合结束前。请在回合结束后、所有得分都显示时再截图。');
eq('Switch to the beta', '切换到测试版');
eq('Coming Soon', '即将推出');
eq('BETA', '测试版');
eq('finals.id beta', 'finals.id 测试版');
eq('Checking your account', '正在检查账号');
eq('Downloading the beta, 43%', '正在下载测试版，43%');
eq('Installing the beta', '正在安装测试版');
eq('Starting the beta', '正在启动测试版');
eq('A switch is already running.', '已有切换任务正在进行。');
eq('Your account has no beta access.', '你的账号没有测试版权限。');
eq('Sign in to finals.id and try again.', '请登录 finals.id 后重试。');
eq('Could not read your finals.id account. Try again.', '无法读取你的 finals.id 账号，请重试。');
eq('The install did not finish. You stay on v2.', '安装未完成，你将继续使用 v2。');
eq('Join our Discord', '加入我们的 Discord');
eq('Additional Admin Options', '更多管理员选项');
eq('Additional Options', '更多选项');
eq('Disabled by Embark', '已被 Embark 禁用');
eq('Cash Grab', '抢夺现金');
eq('Cashout Bots Solo FTUE', '提现机器人单人（新手）');
eq('Deathmatch Rocket TDM', '死斗火箭团队战');
eq('Deatmatch Horde', '死斗尸潮');
eq('Sphere Hunt Private', '猎球行动（私人）');
eq('12 teams of 1 player', '12 支队伍，每队 1 人');
// v2.8.2 实测补漏：地图卡片 Near median 无障碍标签、会话“显示更早的”、俱乐部模式名
eq('Monaco, 51 matches, win rate 39%, average 41%, Near median', 'Monaco，51 场对局，胜率 39%，平均 41%，接近中位');
eq('Bernal, 43 matches, win rate 28%, average 42%, Top 20%', 'Bernal，43 场对局，胜率 28%，平均 42%，前 20%');
eq('more)', '场）');
eq('Quick Cash Bots', '快速提现机器人');
// v2.8.2 深层补漏：Open Beta/封闭测试、百分点、延迟丢包、FIDR/DOM 新段落
eq('Open Beta', '公开测试');
eq('Open spot', '空位');
eq('Closed Beta 12', '封闭测试 12');
eq('▼ 1.2 pp', '▼ 1.2 个百分点');
eq('+1.2 pp', '+1.2 个百分点');
eq('Ping, 12% lost', '延迟，丢包 12%');
eq('N/A', '暂无');
eq("Share of picks among items of the same kind and class. For a Heavy weapon, its share of all Heavy weapon picks. A gadget that two classes can use is counted across both classes combined.", '选取占比按同类型、同体型的物品分别统计。以壮硕武器为例，是其占全部壮硕武器选取的比例；两个体型共用的道具则合并计入两个体型的合计。');
eq('Share of tournaments won outright: the team won the final. Reaching the final or winning a round does not count as a win.', '锦标赛直接夺冠占比：队伍在决赛中获胜。仅进入决赛或赢下一回合不计为夺冠。');
eq('FIDR needs anti-abuse processing. You asked us to turn it off. To play FIDR again, email us to turn it back on.', 'FIDR 需要反滥用处理，而你要求将其关闭。如需再次游玩 FIDR，请发邮件让我们重新开启。');
eq('Here is what our systems have detected since the last time you logged in!', '以下是自你上次登录以来系统检测到的变化！');
eq('1 kill, 4 kills, 1 match, 60 min played, 1 round won', '1 次击杀，4 次击杀，1 场对局，已游玩 60 分钟，1 回合胜利');
eq('39 matches, 12 kills, 1,234 damage', '39 场对局，12 次击杀，1,234 伤害');
eq('3 uploads: 2 accepted, 1 rejected. The check took 1.2 s on average.', '3 次上传：已接受 2，已拒绝 1。检查平均耗时 1.2 s。');
eq('The check took 1.2 s on average.', '检查平均耗时 1.2 s。');
eq('Monaco. Available', 'Monaco。可用');
eq('Monaco. Ban 1, 3 votes. Your vote', 'Monaco。禁用第 1 轮，3 票。你的投票');
eq('Monaco. 3 votes', 'Monaco。3 票');
eq('Day', '白天');
eq('Fog', '雾天');
eq('Clear Night', '晴朗夜晚');
// 事件 / 地图变数：以官方中文名为准
eq('Standard issue', '标准配备');
eq('Standard Issue', '标准配备');
eq('Under Construction', '施工重地');
eq('Moving Platforms', '移动平台');
eq('Suspended Structures', '悬空建筑');
eq('Duck and Cover', '卧倒隐蔽');
eq('Up Down Left Right', '全方位立体作战');
eq('High Rise', '高层建筑');
eq('Sandstorm', '沙尘暴');
eq('Suspended Sponsor Structures', '悬空赞助商结构');
eq('Meteor Showers', '陨石雨');
eq('Mega Damage', '超量伤害');
eq('The Dead Go Boom', '虚空噬灭');
eq('Alien Invasion', '异形入侵');
eq('Low Gravity', '低重力');
eq('Lower Gravity', '低重力');
eq('Death Match', '死斗');
eq('Meteor Shower', '陨石雨');
eq('Orbital Lasers', '轨道激光');
eq('Game Show events are random events the game rolls mid match, such as Meteor Showers. The answer holds for this lobby.', '游戏秀事件是对局中随机触发的事件（如陨石雨）。本设置仅对当前大厅生效。');
eq('Double Jump', '二段跳');
eq('Emote Cash Zones', '表情提现区');
eq('Lunar New Year', '农历新年');
eq("Valentine's Day", '情人节');
eq('World Tournament', '世界锦标赛');
eq('Ranked Cashout', '排位提现');
eq('Solo Showdown', '单人对决');
eq('Jingle Blast', '铃音爆破');
// v2.8.2 地图轮换卡各状态
eq('Ranked, Cashout & Quick Cash. Current map. Bernal. Changing soon. 0:33 left. Map change imminent. Your next match may use the next map. Up next: Kyoto in 1 min, Las Vegas Stadium in 9 min, Monaco in 17 min, Seoul in 25 min.', '排位、提现与快速提现。当前地图 Bernal，即将轮换，剩余 0:33。下一场可能已换图。接下来：Kyoto（1 分钟后），Las Vegas Stadium（9 分钟后），Monaco（17 分钟后），Seoul（25 分钟后）。');
eq('Ranked, Cashout & Quick Cash. Current map. Next map. Checking….', '排位、提现与快速提现。地图状态：正在检查下一张地图…');
eq('Power Shift. Current map. Map unknown. No timer and no next map. The map shows here as soon as it is known.', '平台争霸。地图未知。无倒计时与下一张地图信息，地图确定后会立即显示在这里。');
eq('12:30 left.', '剩余 12:30。');
eq('ends in 2 h', '2 小时后结束');
eq('ends in 30 min', '30 分钟后结束');
eq('in 2 h', '2 小时后');
eq('Alice left.', 'Alice 离开了。');
eq('New Weapon System', '新武器系统');

// 环境数据-武器/道具/专精详情的「补丁」子页：补丁正文词表（dict-patches.json）
eq('Decreased ammo from 36 to 34', '弹药从 36 减少至 34');
eq('Increased rate of fire from 500 RPM to 520 RPM', '射速从 500 RPM 提高至 520 RPM');
eq('Increased damage from 22 to 23', '伤害从 22 提高至 23');
// 补丁精翻回归：长句与术语一致性
eq('Glitch trap now has a line-of-sight application. If an enemy player stands within range and in line-of-sight to the trap it will attach a tether to them. Tethered players have the Glitch effect applied to them, preventing them from using Specializations and Gadgets, and disrupting their HUD. Players will need to break the line of sight to the trap, destroy it, or get out of range of it, to remove the effect.',
   '紊乱陷阱现在采用视线触发机制。若敌方玩家处于范围内且在陷阱视线内，陷阱会向其附着一条束缚链。被束缚的玩家会承受紊乱效果，无法使用专精和道具，且 HUD 会受到干扰。玩家需要挡住与陷阱之间的视线、摧毁陷阱或脱离其范围，才能解除效果');
eq('Fixed an issue where players revived with the Defibrillator during Point Break phase transitions could respawn in the wrong area',
   '修复了在金爆点阶段转换期间被除颤器复活的玩家可能重生在错误区域的问题');
eq('Increased damage per pellet from 8 to 9, increasing a full shot’s damage from 104 to 117',
   '每颗弹丸伤害从 8 提高至 9，使单次射击总伤害从 104 提高至 117');
eq('Mesh Shield: Decreased Mesh Shield cooldown from 12s to 8s if the shield is damaged when closed',
   '网格护盾：若护盾在关闭时已受损，网格护盾冷却时间从 12 秒缩短至 8 秒');
eq('Fixed an issue where switching from the Lockbolt to the M60 or Lewis Gun caused ADS times to be longer than intended', '修复了从 Lockbolt 切换到 M60 或 Lewis Gun 时 ADS 时间比预期更长的问题');
eq('No patch has changed this item yet.', '暂无补丁改动过该物品。');
// v2.8.3：不响应 ping 探测的服务器显示估算延迟
eq('Estimate. This server does not answer pings.', '估算值。此服务器不响应延迟探测。');

// 更新内容窗口（What's new / 更新日志，dict-changelog.json）
eq('v2.8.1 - Native App Go BRRRRRRR', 'v2.8.1 - 原生应用轰隆隆上线');
eq('v2.8.0 - Account Management Go Brrrrrrrr', 'v2.8.0 - 账号管理火力全开');
eq('v2.7.1 - Bug fixes galore!~', 'v2.7.1 - 大波问题修复！~');
eq("What's new", '更新内容');
eq('‹ Newer', '‹ 较新');
eq('Older ›', '更早 ›');
eq('1 of 4', '1 / 4');
eq('Supporter benefits anyone?~', '支持者福利，谁想要？~');
eq('Account settings', '账号设置');
eq('Signing out', '正在退出登录');
eq('The settings page has also been completely overhauled!', '设置页面也进行了全面改版！');
eq('Relay Grid has been hidden from Map Stats since it no longer is possible to matchmake into it while queuing in any mode.',
   'Relay Grid 已从地图统计中隐藏，因为现在无论排什么模式都无法再匹配到它了。');
// 富文本条目（含 **加粗** / [链接](url)）：译文保留 Markdown 标记以对应 DOM 节点
eq('Sort the maps by Win rate or Play rate. Win rate is the default and shows your best map first.',
   '按**胜率**或**选取率**对地图排序。默认按胜率排序，会把你最擅长的地图排在最前面。');
eq('The UI was blocked if you started a private lobby while my Ko-fi reminder was displayed. (You should support me fr)',
   '如果在 Ko-fi 提醒显示期间创建私人房间，界面会被卡住。（说真的，你应该[支持我一下](https://ko-fi.com/tyr)）');
// v2.8.5：设置-外观「动效」卡片、会话详情「打开摘要」按钮、2.8.5 更新日志
eq('Motion', '动效');
eq('Reduced motion', '减少动效');
eq('Animation speed', '动画速度');
eq('Plays every animation this many times as fast.', '所有动画的播放速度将提升至所选倍数。');
eq('Off plays all animations. On turns them off where possible. System follows Windows.',
   '关闭时播放全部动画；开启时尽可能关闭动画；跟随系统时与 Windows 设置保持一致。');
eq('Off plays all animations. On turns them off where possible. System follows your system settings.',
   '关闭时播放全部动画；开启时尽可能关闭动画；跟随系统时与系统设置保持一致。');
eq("Couldn't save the motion setting. It lasts until you close the app.",
   '无法保存动效设置。当前设置在关闭应用前仍然有效。');
eq('System', '跟随系统');
eq('On', '开启');
eq('Open summary', '打开摘要');
eq("Couldn't open the summary. Restart the app and try again.", '无法打开摘要。请重启应用后重试。');
eq('v2.8.5 - Motion Is Nice. I like motion, you like motion, everyone likes motion!!!!',
   'v2.8.5 - 动效真不错。我喜欢动效，你喜欢动效，人人都爱动效！！！！');
eq('Reduced motion is now Off for everyone by default, so if you dont like animations make sure to enable reduced motion in settings!',
   '减少动效现在默认对所有人关闭，所以如果你不喜欢动画，记得在设置里开启减少动效！');
eq('Open a past session and you will now find an Open summary button there. Yippeee! Old session sharing go brrrr.',
   '打开过往会话，现在里面会有一个「打开摘要」按钮。好耶！旧会话分享也能用啦。');

console.log('\n%d 项通过，%d 项失败', pass, fail);
process.exit(fail === 0 ? 0 : 1);
