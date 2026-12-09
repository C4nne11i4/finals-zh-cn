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
eq('flat', '持平');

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
['Camellia#1925', 'TonyaDucKing#2441', '[DSG]', '@tyrthurey', '10,385', '42.3%', '0.33 KD',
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
   '破点。当前地图 Starlight Hollow，持续至 23:00，剩余 2:33。');

console.log('\n%d 项通过，%d 项失败', pass, fail);
process.exit(fail === 0 ? 0 : 1);
