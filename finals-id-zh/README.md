# finals.id 简体中文汉化

面向 [finals.id](https://finals.id)（THE FINALS /《终极角逐》数据站）的界面汉化脚本。

- 汉化范围：导航、排行榜、环境数据（Meta）、俱乐部、个人页五个标签、服务器状态、下载页、登录页
- **武器名与地图名不翻译**，保留英文原文（脚本内另有白名单强制保护，防止误伤）
- 道具、专精、模式采用《终极角逐》国服译名；国服暂无译名的条目按社区通行说法处理，并在文末标注

---

## 一、安装

### 1. 先装脚本管理器（二选一）

| 浏览器 | 推荐扩展 |
| --- | --- |
| Chrome / Edge / Brave | Tampermonkey（篡改猴） |
| Firefox | Violentmonkey（暴力猴）或 Tampermonkey |

### 2. 导入脚本

1. 打开脚本管理器面板 → 「添加新脚本」
2. 删除编辑器里的默认模板，把 `finals-id-zh.user.js` 的全部内容粘贴进去
3. `Ctrl + S` 保存，确认脚本处于「已启用」状态
4. 打开 https://finals.id 刷新即可

> 也可以用浏览器直接打开本地的 `finals-id-zh.user.js` 文件，脚本管理器会弹出安装界面。

### 3. 开关

脚本管理器面板中点击菜单项「关闭汉化（刷新后生效）」即可切回英文；再次点击「启用汉化」恢复。

---

## 二、生效范围说明

| 页面 | 汉化内容 |
| --- | --- |
| 全站 | 顶部导航、页脚、Cookie 提示、页面标题、无障碍标签（alt / title / aria-label） |
| 首页 | 标语、说明文案、排行榜表头（玩家 / 击杀 / 伤害） |
| 排行榜 | 等级 / 击杀 / 武器 / 时长 / 赛季最佳，官方榜单说明 |
| 环境数据 | 筛选器（模式、联赛、体型、类别、时间范围）、选取率 / 胜率、地图排序说明 |
| 俱乐部 | 全部筛选器与指标列（综合 RS、场均战斗 / 支援 / 目标、胜率、样本口径说明） |
| 个人页 | 概览、对局记录、武器、配装、其他五个标签；生涯数据、榜单分区、最近对局、名称记录 |
| 服务器状态 | 延迟测试、在线率、抖动、区域名、在线 / 离线 |
| 下载 / 登录 | 全部说明段落与按钮 |

不汉化：玩家 ID、俱乐部标签、搜索结果、用户输入内容、武器名、地图名、数值与日期格式外的原始数据。

---

## 三、术语对照表

### 3.1 专精（Specialization）

| 英文 | 中文 |
| --- | --- |
| Cloaking Device | 隐形装置 |
| Evasive Dash | 闪避冲刺 |
| Grappling Hook | 爪钩 |
| True Sight | 真实视觉 ※ |
| Healing Beam | 治疗射线 |
| Guardian Turret | 护卫炮塔 |
| Recon Senses | 斥候直觉 |
| Dematerializer | 物质虚化器 |
| Charge'N'Slam | 冲撞与砸击 |
| Goo Gun | 粘胶枪 |
| Mesh Shield | 网格护盾 |
| Winch Claw | 铰链铁爪 |

### 3.2 道具（Gadget）

| 英文 | 中文 | 英文 | 中文 |
| --- | --- | --- | --- |
| Defibrillator | 除颤器 | Dome Shield | 球形护盾 |
| Jump Pad | 跳板 | Breach Charge | 破壁炸药 |
| Vanishing Bomb | 匿踪炸弹 | Sonar Grenade | 声呐手榴弹 |
| Glitch Trap | 紊乱陷阱 | Glitch Grenade | 紊乱手榴弹 |
| Explosive Mine | 爆炸地雷 | Gas Mine | 毒气地雷 |
| Pyro Mine | 燃烧地雷 | Frag Grenade | 破片手榴弹 |
| Pyro Grenade | 燃烧手榴弹 | Gas Grenade | 毒气手榴弹 |
| Smoke Grenade | 烟雾手榴弹 | Flashbang | 闪光手榴弹 |
| Goo Grenade | 粘胶手榴弹 | Anti-Gravity Cube | 反重力立方体 |
| Gateway | 传送门 | Translocator | 传送器 ※ |
| Tracking Dart | 追踪飞镖 | Proximity Sensor | 接近传感器 |
| Thermal Bore | 热能钻孔器 | Nullifier | 无效化器 |
| Mimic Device | 拟态装置 ※ | Data Reshaper | 数据重塑器 |
| H+ Infuser | H+ 灌注器 | Healing Emitter | 治疗放射器 |
| Barricade | 路障 | Gravity Vortex | 重力漩涡 |
| Lockbolt Launcher | 锁链弩发射器 | Thermal Vision | 热成像仪 |

### 3.3 模式与体型

| 英文 | 中文 | 说明 |
| --- | --- | --- |
| Light / Medium / Heavy | 轻巧 / 中等 / 壮硕 | 三种体型 |
| Ranked | 排位 | |
| Cashout | 提现 | |
| Casual | 休闲 | |
| Quick Cash | 快速提现 | |
| Power Shift | 平台争霸 | 国服公告用词 |
| Team Deathmatch | 团队死斗 | |
| World Tour | 世界巡回赛 | 旧赛季模式 |

### 3.4 保留英文（按你的要求）

- 武器：AKM、FCAR、XP-54、Lewis Gun、Sledgehammer、MGL32、SR-84、R .357、Pike-556、Cerberus 12GA 等全部武器
- 地图：Bernal、Fangwai、Fortune、Galaxy、Kyoto、Las Vegas、Monaco、Nozomi、Horizon、Seoul、Skyway 及带 Stadium / City 后缀的变体

> 这些名称同时写进了脚本的 `PROTECT` 白名单：即使日后误把某个武器名加进词典，也会被拦下、保持英文。

---

## 四、待确认项（※ 标记）

| 条目 | 当前处理 | 说明 |
| --- | --- | --- |
| True Sight | 真实视觉 | 第 12 赛季新专精，国服版本尚未上线，无官方中文名；由 Thermal Vision（热成像仪）改造而来 |
| Translocator / Mimic Device | 传送器 / 拟态装置 | 同属第 12 赛季新道具，社区译名 |
| Bank It / Cash Ball / Point Break / Ghoul Rush 等 | 默认不翻译 | 限时活动模式，无稳定译名。需要时把脚本内 `CONFIG.optionalEvents` 改为 `true` 即可启用这批可选译名 |

若国服后续公布正式译名，直接改脚本里 `DICT` 对应的值即可，无需其他改动。

---

## 五、维护与二次修改

脚本结构（`finals-id-zh.user.js`）：

1. `DICT` —— 精确匹配词典，一行一条：`'英文原文': '中文'`
2. `OPTIONAL_DICT` —— 默认关闭的可选词条（限时活动模式）
3. `PROTECT` —— 永不翻译的白名单（武器、地图）
4. `RULES` —— 正则模板，处理带数字/日期的动态文案，如 `Level 242`、`4,130 players`、`Oct 17`
5. `TITLE_RULES` —— 浏览器标签页标题
6. `ATTRS` —— 需要翻译的属性：`placeholder`、`title`、`aria-label`、`alt`

### 站点改版后新增文案怎么办

1. 在页面上右键「检查」，复制那一段英文原文
2. 在 `DICT` 里加一行；若整段文本被拆成多段，就分别添加
3. 保存后刷新页面

### 数字型文案

统一用 `RULES` 的模板，例如新增「共 12 场」这类：

```js
[/^([\d,]+) matches$/, '$1 场'],
```

### 自测

目录内附带 `test-translate.js`（纯词条与模板的单元测试，不依赖浏览器）：

```bash
node test-translate.js
```

当前状态：69 项断言全部通过，词条 280 条。

---

## 六、已知限制

1. **翻译是文本级替换**，不改变排版。中文比英文短，个别按钮会略微变窄，属正常现象。
2. 站点是 Astro + Server Islands 架构，区块是异步注入的；脚本已用 MutationObserver 跟随，但极少数在阴影 DOM（Shadow DOM）内的文案不会被处理。
3. 站点若引入带 `data-i18n="off"` 的元素，该元素会被跳过（这是留给站点自身的标记位）。
4. 排行榜、个人页的表格数据由接口实时拉取，网速慢时会出现「加载中…」的中文提示，属预期行为。
5. 脚本只作用于 `https://finals.id/*`，不影响游戏本体，也不读取任何账号数据。
