# THE FINALS 战绩工具中文化（finals.id）

[finals.id](https://finals.id) 及其官方伴侣客户端（Finals.id Companion App）的简体中文汉化补丁。

**不修改任何官方文件，不包含任何游戏素材。** 网站端是浏览器用户脚本；客户端是一个仅在本地生效的注入方案，官方程序保持原样，随时可回退。

---

## 免责声明

本仓库是一个非官方界面翻译项目，与 Embark Studios、THE FINALS / 终极角逐、finals.id 及其作者均无关联。

- 不包含游戏本体、游戏素材、官方客户端二进制或任何被修改的官方程序。
- 不修改、不替换、不重新分发官方文件。客户端方案生成的是独立副本。
- 仅供个人学习与界面本地化便利使用。请自行遵守游戏与网站的服务条款。

如果官方提供正式中文界面，请优先使用官方版本，本项目即失去意义。

---

## 两个组件

| 组件 | 对象 | 交付形式 | 侵入性 |
| --- | --- | --- | --- |
| [`finals-id-zh/`](finals-id-zh/) | 网站 finals.id | Tampermonkey / Violentmonkey 用户脚本 | 无，纯页面级文本替换 |
| [`finals-app-zh/`](finals-app-zh/) | 桌面伴侣客户端 | 等长字节补丁 + CDP 注入 | 生成独立副本，原件不动 |

两端共用同一套译名口径，词典由网站脚本的 `DICT` 与客户端的 `APP_DICT` 合并生成，保证同一术语在两处一致。

---

## 一、网站汉化

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)（Edge / Chrome / Firefox 均可）。
2. 把 `finals-id-zh/finals-id-zh.user.js` 拖进浏览器窗口，确认安装。
   若拖拽被拦截：Tampermonkey 面板 → 添加新脚本 → 清空模板 → 粘贴全文 → `Ctrl+S`。
3. 打开 https://finals.id ，界面即为中文。

脚本菜单提供「关闭汉化」，随时切回英文。想启用限时活动模式（Bank It、Cash Point 等）的译名，把脚本内 `CONFIG.optionalEvents` 改为 `true`。

**为什么不用重建 DOM 的方式**：站点是 Astro + Server Islands 架构，个人页首屏只有骨架屏，真实数据异步注入。脚本用 `MutationObserver` 跟随注入，因此概览、对局记录、榜单分区等后加载区块同样会被翻译。

---

## 二、桌面客户端汉化

### 前提

- 客户端为 Tauri（wry）+ Preact + WebView2 应用。前端资源经 Brotli 压缩后嵌在 exe 内，磁盘上没有可编辑的 HTML / JS。
- 因此**不改 exe 内嵌资源**（改体积必然破坏 PE 结构，且每次官方更新失效），而是打开 WebView2 的本地调试端口，通过 CDP 注入翻译引擎。

### 使用

```cmd
:: 先完全退出官方客户端（单实例机制，否则会直接退到已有窗口）
finals-app-zh\start-zh.cmd
```

启动器依次执行：生成汉化副本 → 后台启动注入器 → 启动副本。

回退：退出副本，删除 `%LOCALAPPDATA%\Finals.id Companion App\finals-companion.zhcn.exe` 即可，官方原件从未被触碰。

### 原理

wry 把浏览器启动参数写死为一段静态字符串，其中 `--autoplay-policy=no-user-gesture-required` 恰好 42 字节。补丁把它**等长替换**为 `--remote-debugging-port=9222` 加空格填充：

- 文件体积完全不变（22,726,144 字节，与原件逐字节同长）
- PE 结构、节表、校验和全部不变
- 唯一效果是 WebView2 监听一个本地回环调试端口

随后 `inject.py` 通过该端口用 CDP 向页面注入 `engine-app.js`：翻译只发生在渲染层，页面重载后自动重新注入（内容哈希作为版本戳）。

引擎需对付几类不走寻常路的文本：悬停提示藏在 `data-tip` 属性；图表标签由 ECharts 直接 `fillText` 画在 canvas 上，须拦截绘制调用；`A <b>session</b> is one sitting…` 这类句子被内联标签切断，逐段翻译会散架，改用整句替换；`" active "` + `"days"` 这类短语被拆成多个文本节点，先拼接再翻译。细节见 [`finals-app-zh/README.md`](finals-app-zh/README.md)。

### 安全边界

调试端口绑定 `127.0.0.1`，不对局域网或公网开放。但本机任意进程在理论上都能连接它——这是该方案能生效的前提，也是唯一代价。**不用时请退出汉化副本。**

---

## 译名口径

- **道具、专精**取自国服官网与官方更新公告：隐形装置、闪避冲刺、爪钩、治疗射线、护卫炮塔、斥候直觉、物质虚化器、冲撞与砸击、粘胶枪、网格护盾、铰链铁爪、球形护盾、破壁炸药、匿踪炸弹、声呐手榴弹、除颤器、跳板、反重力立方体等。
- **武器名、地图名一律保持英文**，这是刻意设计。实现上是双重保护：既不写入词表，另有 `PROTECT` 白名单（38 个武器 + 11 个地图及 Stadium / City 变体）拦截，即使日后误加词条也会被挡下。
- **玩家 ID、俱乐部标签、纯数字、比分、时间戳**不翻译。`/player/`、`/club/` 链接与 username 类元素整体跳过。
- 少数尚无官方中文名的条目采用社区译名，并在 `dict.json` 中标注（如第 12 赛季新专精 `True Sight` → 真实视觉）。

---

## 已知未覆盖

客户端 10 个界面（9 个标签页 + 设置页）共 1000 条文案，935 条已译。剩余 65 条均为有意保留：

| 类别 | 示例 |
| --- | --- |
| 外观 / 动作名称 | Bling Bling、Bat-tle Shell Nama、Charge 'N' Slam、Animation 3 |
| 地图名 | Bernal、Monaco、Seoul、Skyway Stadium、SYS$HORIZON、NOZOMI/CITADEL |
| 武器名 | Sword、M11、XP-54、Flamethrower |
| 品牌与版本 | Finals.id、finals.id/download、v2.6.0 |
| 技术署名 | Tauri + Preact + Typescript |

**一处已知限制**：日历热力图的星期列头是单字母 `S M T W T F S`，英文里 Sunday 与 Saturday 同为 `S`、Tuesday 与 Thursday 同为 `T`，无法按字母可靠映射到中文，故保持原样。其余图表文字（月份、雷达图五轴）均已汉化。

## 目录结构

```
finals-id-zh/                 网站汉化
  finals-id-zh.user.js        用户脚本本体
  test-translate.js           离线自测（69 项断言）
  README.md                   安装与术语对照表

finals-app-zh/                客户端汉化
  patch-app.py                等长补丁，生成汉化副本
  inject.py                   CDP 注入器（内容哈希去重、单实例锁）
  cdp.py                      零依赖 WebSocket + CDP 客户端
  engine-app.js               翻译引擎（DOM 层 + 规则层）
  build-dict.py               词典生成：网站 DICT + 客户端 APP_DICT
  dict.json                   生成产物，411 条
  collect-strings.py          遍历标签页采集真实文案
  verify.py                   在线自检
  test-offline.js             离线自测（80 项断言）
  start-zh.cmd                一键启动器
  README.md                   原理、风险与维护说明
```

---

## 常见问题

**启动客户端后认证失败，界面停在「认证失败」**
`%LOCALAPPDATA%\id.finals.companion\logs\finals-companion.log` 中出现 `ticket child exited 5` 表示 Steam 票据获取失败——客户端需要从 Steam 侧取票据，游戏未运行或 Steam 未就绪时会失败。这与补丁无关，启动游戏后点「重试」即可。

**点了 start-zh.cmd 没反应**
官方客户端仍在运行。Tauri 的单实例机制会把新进程导向已有窗口，先完全退出再试。

**官方更新后怎么办**
重跑 `python finals-app-zh\patch-app.py`。脚本是幂等的：副本比原件新时直接跳过；否则自动基于新版重建。词典无需改动。

**为什么 `finals-companion.zh.exe` 不在仓库里**
那是第三方重新打包的产物（体积比原版大 4.5 MB，PE 头第 247 字节即不同），与本项目无关，也不应分发。

---

## 开发

```bash
# 网站端自测
node finals-id-zh/test-translate.js

# 客户端自测（不需要启动客户端）
cd finals-app-zh && node test-offline.js

# 修改译名后重建词典
cd finals-app-zh && python build-dict.py
```

改译名只需编辑 `finals-app-zh/build-dict.py` 里的 `APP_DICT` 或 `finals-id-zh/finals-id-zh.user.js` 里的 `DICT`，然后重跑 `build-dict.py`。

---

## License

代码以 MIT 协议发布，详见 [LICENSE](LICENSE)。游戏名称、道具名称、商标归各自权利人所有。
