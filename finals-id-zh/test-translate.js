// 离线自测：直接加载用户脚本的纯函数层，验证词典、模板与保护白名单
const path = require('path');
const mod = require(path.join(process.env.USERPROFILE || '', 'WorkBuddy/2026-12-09-21-41-15/finals-id-zh/finals-id-zh.user.js'));

const { DICT, PROTECT, translateCore, translateString } = mod;

let pass = 0;
const fails = [];

function eq(input, expected) {
  const got = translateCore(input);
  if (got === expected) pass++;
  else fails.push([input, expected, got]);
}

// 导航 / 页面
eq('Leaderboards', '排行榜');
eq('Clubs', '俱乐部');
eq('Meta', '环境数据');
eq('Status', '服务器状态');
eq('Search players', '搜索玩家');
eq('Log in', '登录');
eq('Get the Companion App', '获取桌面伴侣客户端');

// 排行榜
eq('Level Leaderboard', '等级排行榜');
eq('Level', '等级');
eq('Playtime', '游戏时长');
eq('Total', '总计');
eq('Ranked', '排位');
eq('Casual', '休闲');
eq('Damage', '伤害');

// 个人页
eq('Match History', '对局记录');
eq('Loadouts', '配装');
eq('RS change', 'RS 变化');
eq('Placement', '名次');
eq('Cashed Out', '提现金额');
eq('Round win rate by class', '各体型回合胜率');

// 动态模板
eq('4,130 players', '4,130 名玩家');
eq('Level 242', '等级 242');
eq('286 Level', '286 级');
eq('37.2M XP', '37.2M 经验');
eq('Show 74 more', '再显示 74 项');
eq('Page 1', '第 1 页');
eq('1st', '第 1 名');
eq('2nd', '第 2 名');
eq('220d 23h', '220 天 23 小时');
eq('Oct 17', '10月17日');
eq('Jun 27, 2026', '2026年6月27日');
eq('20 Oct – 9 Dec 2026', '2026年10月20日 – 12月9日');
eq('First seen Oct 16, 2026', '首次出现 2026年10月16日');
eq('Roster refreshed Oct 12, 2026, 11:02 PM', '名单更新于 2026年10月12日 下午11:02');
eq('(1 prior season)', '（1 个上赛季）');
eq('90 servers down', '90 台服务器离线');
eq('+9 anonymous', '另有 9 名匿名成员');

// 道具 / 专精（国服译名）
eq('Cloaking Device', '隐形装置');
eq('Evasive Dash', '闪避冲刺');
eq('Grappling Hook', '爪钩');
eq('Healing Beam', '治疗射线');
eq('Guardian Turret', '护卫炮塔');
eq('Dematerializer', '物质虚化器');
eq("Charge'N'Slam", '冲撞与砸击');
eq('Goo Gun', '粘胶枪');
eq('Mesh Shield', '网格护盾');
eq('Winch Claw', '铰链铁爪');
eq('Jump PAD', '跳板');
eq('Defib', '除颤器');
eq('Dome Shield', '球形护盾');
eq('Anti-Gravity Cube', '反重力立方体');
eq('GAS Nade', '毒气手榴弹');

// 保护：武器名 / 地图名必须原样返回 null
const protectedCases = [
  'AKM', 'Sword', 'Sledgehammer', 'MGL32', 'SR 84', 'R .357', 'Pike-556', 'Cerberus 12GA',
  'Bernal', 'Fangwai City', 'Las Vegas Stadium', 'Monaco', 'Skyway Stadium', 'Kyoto', 'Seoul'
];
protectedCases.forEach((s) => {
  if (PROTECT.has(s) && translateCore(s) === null) pass++;
  else fails.push([s, null, translateCore(s)]);
});

// 空白保留
const raw = '  Leaderboards \n';
const gotRaw = translateString(raw);
if (gotRaw === '  排行榜 \n') pass++;
else fails.push([JSON.stringify(raw), '  "  排行榜 \\n"', JSON.stringify(gotRaw)]);

// 词典不应包含受保护名称（防止后续维护时误加）
const conflicts = Object.keys(DICT).filter((k) => PROTECT.has(k));
if (conflicts.length === 0) pass++;
else fails.push(['DICT 与 PROTECT 冲突', [], conflicts]);

console.log(`通过 ${pass} 项，失败 ${fails.length} 项`);
fails.forEach(([i, e, g]) => console.log(`  ✗ 输入=${JSON.stringify(i)} 期望=${JSON.stringify(e)} 实际=${JSON.stringify(g)}`));
console.log(`词条数：${Object.keys(DICT).length}`);
process.exit(fails.length ? 1 : 0);
