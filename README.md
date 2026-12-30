# Finals.id Companion App 简体中文汉化

[finals.id](https://finals.id) 官方桌面伴侣客户端（Finals.id Companion App）的简体中文补丁。

**不修改任何官方文件，不包含任何游戏素材。** 汉化只在本地生效，官方程序保持原样，随时可回退。守护进程会自动检测官方更新、重建汉化副本并切换到汉化版，日常无需手动操作。

更新记录见 **[CHANGELOG.md](CHANGELOG.md)**（先写功能，再写实现方法）。

---

## 免责声明

本仓库是一个非官方界面翻译项目，与 Embark Studios、THE FINALS / 终极角逐、finals.id 及其作者均无关联。

- 不包含游戏本体、游戏素材、官方客户端二进制或任何被修改的官方程序。
- 不修改、不替换、不重新分发官方文件。本方案生成的是独立副本。
- 仅供个人学习与界面本地化便利使用。请自行遵守游戏与网站的服务条款。

如果官方提供正式中文界面，请优先使用官方版本，本项目即失去意义。

---

## 使用

### 前提

- Windows，已安装官方客户端（`%LOCALAPPDATA%\Finals.id Companion App`）
- Python 3 已在 PATH 中

### 一次性安装（推荐）

```cmd
python finals-app-zh\install-autostart.py --run
```

它把守护进程写进 `HKCU\...\Run`（值名 `FinalsZhDaemon`），登录后以 `pythonw` 无窗口启动；同时立即拉起一次。守护进程长期驻留，客户端每次启动、重启、刷新页面都会在 2 秒内自动补注入，并监视官方原件的内容哈希：官方更新后自动重建汉化副本，若正在运行原版则自动切换到汉化副本（每个新版一次），被改回的自启项也会自动纠正——**装一次之后不用再运行任何脚本，也无需关心小版本更新**。

### 一键启动（兜底）

先完全退出官方客户端（Tauri 单实例机制，否则新进程会直接退到已有窗口），然后：

```cmd
finals-app-zh\start-zh.cmd
```

启动器依次执行：生成汉化副本 → 注册自启并拉起守护 → 启动副本。

### 回退

- 只停守护：任务管理器结束 `pythonw.exe`，或 `python finals-app-zh\install-autostart.py --uninstall`
- 彻底还原：删除 `%LOCALAPPDATA%\Finals.id Companion App\finals-companion.zhcn.exe`，或执行 `python finals-app-zh\patch-app.py --revert`。官方原件从未被触碰。

---

## 原理

客户端为 Tauri（wry）+ Preact + WebView2 应用，前端资源经 Brotli 压缩后嵌在 exe 内，磁盘上没有可编辑的 HTML / JS。因此**不改 exe 内嵌资源**（改体积必然破坏 PE 结构，且每次官方更新失效），而是打开 WebView2 的本地调试端口，通过 CDP 注入翻译引擎。

wry 把浏览器启动参数写死为一段静态字符串，其中 `--autoplay-policy=no-user-gesture-required` 恰好 42 字节。补丁把它**等长替换**为 `--remote-debugging-port=9222` 加空格填充：

- 文件体积完全不变（22,726,144 字节，与原件逐字节同长）
- PE 结构、节表、校验和全部不变
- 唯一效果是 WebView2 监听一个本地回环调试端口

随后 `inject.py` 通过该端口用 CDP 向页面注入 `engine-app.js`：翻译只发生在渲染层，页面重载后自动重新注入（内容哈希作为版本戳）。

引擎需对付几类不走寻常路的文本：悬停提示藏在 `title` / `aria-label` / `data-tip` 属性，且会被框架每秒重写，需监听属性变更；图表标签由 ECharts 直接 `fillText` 画在 canvas 上，须拦截绘制调用；`A <b>session</b> is one sitting…` 这类句子被内联标签切断，逐段翻译会散架，改用整句替换；`" active "` + `"days"` 这类短语被拆成多个文本节点，先拼接再翻译。细节见 [`finals-app-zh/README.md`](finals-app-zh/README.md)。

### 安全边界

调试端口绑定 `127.0.0.1`，不对局域网或公网开放。但本机任意进程在理论上都能连接它——这是该方案能生效的前提，也是唯一代价。**不用时请退出汉化副本。**

---

## 译名口径

- **道具、专精**参考官方中文（国服官网与官方更新公告；国际服中文与国服基本一致）：隐形装置、闪避冲刺、爪钩、治疗射线、护卫炮塔、斥候直觉、物质虚化器、冲撞与砸击、粘胶枪、网格护盾、绞盘铁爪、球形护盾、破壁炸药、匿踪炸弹、声呐手榴弹、除颤器、跳板、反重力立方体等。
- **游戏展事件与地图变数以官方中文名为准**：虚空噬灭（The Dead Go Boom）、陨石雨（Meteor Showers）、超量伤害（Mega Damage）、异形入侵（Alien Invasion）、低重力（Low Gravity）、死斗（Death Match）、轨道激光（Orbital Lasers）；地图变数：标准配备、施工重地、移动平台、悬空建筑、卧倒隐蔽、全方位立体作战、高层建筑、沙尘暴。国服未上线的新事件（如 Retro Invasion 82、Dragon Fly、Emote Cash Zones）暂无官方词条，保留社区译名。
- **武器名、地图名一律保持英文**，这是刻意设计。实现上是双重保护：既不写入词表，另有 `PROTECT` 白名单（38 个武器 + 11 个地图及 Stadium / City 变体）拦截，即使日后误加词条也会被挡下。
- **玩家 ID、俱乐部标签、纯数字、比分、时间戳**不翻译。
- 少数尚无官方中文名的条目采用社区译名，并在 `dict.json` 中标注（如第 12 赛季新专精 `True Sight` → 真实视觉）。

---

## 覆盖范围

客户端 10 个界面（9 个标签页 + 设置页）、外观主题编辑器、对局/会话详情、桌面小组件、会话摘要窗口、武器详情的环境数据子页，以及懒加载的 FIDR 排位 / 私人大厅界面文案均已中文化（动态文案由引擎规则实时拼接翻译）；更新内容窗口（What's new / 更新日志弹窗）已整体汉化：内置 24 个版本（2.0.0–2.8.5）的标题、副标题、章节标题、条目、段落、图片说明与替代文本均由 dict-changelog.json 覆盖，含加粗/链接的富文本条目由引擎按节点原地更新；环境数据-武器/道具/专精详情的「补丁」子页正文已由补丁词表（dict-patches.json，1483 条）逐条精翻，武器/地图/未译道具名保留英文。v2.8.0 新增的设置页「账号 / Twitch 扩展 / Discord 与分享卡片 / 使用情况遥测与崩溃分析 / 全部设备退出登录 / 显卡与网络」等区块，以及排队窗口、名次区间、日期时长模板、地图统计详情页（套装 / 对局结果 / 趋势 / 对局）、环境数据胜率视图与物品详情子页、私人大厅管理深层界面均已覆盖。v2.8.1 / v2.8.2 新增的设置页「finals.id 测试版」切换卡片与进度/错误提示、计分板隐藏提示、概览页地图轮换卡及悬停提示（当前/下一张地图、轮换倒计时、概率估算、后续轮换列表）、大厅附加模式与管理员选项、地图变数 / 天气 / 演出 / 装饰名称、锦标赛排位分说明等也已纳入。v2.8.3 / v2.8.4 新增的延迟估算说明（Estimate. This server does not answer pings.）已补入词表；v2.8.5 新增的设置-外观「动效」卡片（减少动效：关闭/开启/跟随系统、动画速度）、会话详情「打开摘要」按钮，以及更新日志 2.8.5 条目（23 → 24 个版本）均已纳入。以下内容按设计保留英文：

| 类别 | 示例 |
| --- | --- |
| 外观 / 动作名称 | Bling Bling、Bat-tle Shell Nama、Charge 'N' Slam、Animation 3 |
| 地图名 | Bernal、Monaco、Seoul、Skyway Stadium、SYS$HORIZON、NOZOMI/CITADEL |
| 武器名 | Sword、M11、XP-54、Flamethrower |
| 品牌与版本 | Finals.id、finals.id/download、v2.6.0 |
| 技术署名 | Tauri + Preact + Typescript |

**一处已知限制**：日历热力图的星期列头是单字母 `S M T W T F S`，英文里 Sunday 与 Saturday 同为 `S`、Tuesday 与 Thursday 同为 `T`，无法按字母可靠映射到中文，故保持原样。其余图表文字（月份、雷达图五轴）均已汉化。

---

## 目录结构

```
finals-app-zh/                客户端汉化
  patch-app.py                等长补丁，生成汉化副本
  inject.py                   CDP 注入器（守护模式、内容哈希去重、单实例锁）
  install-autostart.py        注册开机自启 / 拉起守护（HKCU Run）
  cdp.py                      零依赖 WebSocket + CDP 客户端
  engine-app.js               翻译引擎（DOM 层 + 规则层）
  build-dict.py               词典生成：base-dict.json + APP_DICT
  base-dict.json              基础界面词表（280 条）
  dict-270.json               v2.7.0 新增界面词表（含 FIDR 排位 / 私人大厅）
  dict-280.json               v2.8.x 新增界面词表（账号 / Twitch 扩展 / 分享卡片 / 诊断 / 退出登录 / 地图统计 / 环境数据 / 大厅管理 / 测试版切换 / 大厅附加模式）
  dict-patches.json           物品补丁正文词表（1483 条，逐条精翻）
  dict-changelog.json         更新内容窗口词表（更新日志弹窗 24 个版本，204 条）
  dict.json                   生成产物，4433 条
  collect-strings.py          遍历标签页采集真实文案
  verify.py                   在线自检
  test-offline.js             离线自测（637 项断言）
  start-zh.cmd                一键启动器
  README.md                   原理、风险与维护说明
```

---

## 常见问题

**启动客户端后认证失败，界面停在「认证失败」**
`%LOCALAPPDATA%\id.finals.companion\logs\finals-companion.log` 中出现 `ticket child exited 5` 表示 Steam 票据获取失败——客户端需要从 Steam 侧取票据，游戏未运行或 Steam 未就绪时会失败。这与补丁无关，启动游戏后点「重试」即可。

**点了 start-zh.cmd 没反应**
官方客户端仍在运行。Tauri 的单实例机制会把新进程导向已有窗口，先完全退出再试。

**开机后或关掉客户端再打开，又变回英文**
旧版注入器在客户端退出 30 秒后会自行结束，且没有自启机制。现在的版本是常驻守护进程并通过 `HKCU\...\Run` 登录自启，正常不会复现。若仍出现，依次检查：`python finals-app-zh\install-autostart.py --status` 是否「运行中」；`inject.log` 末尾是「守护中」还是「客户端未运行（或未打补丁）」；注册表 `Finals.id Companion App` 项的路径是否仍以 `finals-companion.zhcn.exe` 结尾。

**官方更新后怎么办**
一般无需操作。守护进程会按原件内容哈希检测新版：自动重建汉化副本；若官方更新后启动的是原版 `finals-companion.exe`，会自动关闭它并经资源管理器拉起汉化副本（每个新版只切换一次）；自启项被改回时也会自动纠正。自动适配只覆盖程序结构，**新版若新增界面文案仍会短暂显示英文**，需补词表后热重载。不想自动切换可在 `finals-app-zh` 下新建空文件 `no-autorestart.flag`，或手动运行 `python finals-app-zh\patch-app.py`。

**为什么汉化副本 exe 不在仓库里**
那是本地生成物，体积 22 MB，且每次官方更新都会重建，不应分发。

---

## 开发

```bash
# 客户端自测（不需要启动客户端）
cd finals-app-zh && node test-offline.js

# 修改译名后重建词典
cd finals-app-zh && python build-dict.py
```

改译名只需编辑 `finals-app-zh/build-dict.py` 里的 `APP_DICT` 或 `base-dict.json`，然后重跑 `build-dict.py`。

---

## License

代码以 MIT 协议发布，详见 [LICENSE](LICENSE)。游戏名称、道具名称、商标归各自权利人所有。
