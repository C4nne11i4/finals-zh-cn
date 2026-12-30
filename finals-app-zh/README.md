# Finals.id Companion App 简体中文汉化

把 finals.id 桌面客户端的界面汉化为简体中文，**不修改官方原件**；守护进程会自动检测官方更新、重建汉化副本并切换到汉化版。

- 官方客户端版本：v2.6.0（Tauri + Preact，WebView2 内核）
- 词典规模：556 条精确词条 + 97 条动态模板规则
- 实测覆盖：10 个界面（9 个标签页 + 设置页）共 1000 条文案，可见文案已全部中文化；外观道具与动作名称、武器名、地图名、品牌与技术署名按设计保留英文

---

## 一、原理

客户端的前端资源经 Brotli 压缩后**编译进 exe**，磁盘上没有可编辑的 HTML/JS，因此无法靠替换文本文件汉化；直接改二进制里的资源块会改变体积、破坏 PE 结构，且每次更新都会失效。

本方案分三层，均为非侵入式：

| 层 | 文件 | 作用 |
| --- | --- | --- |
| ① 副本补丁 | `patch-app.py` | 复制官方 exe 为 `finals-companion.zhcn.exe`，把内嵌浏览器参数常量中的 `--autoplay-policy=no-user-gesture-required`（42 字节）**等长替换**为 `--remote-debugging-port=9222` + 空格填充。字节数不变，节表与体积不变，仅副本生效 |
| ② 注入器 | `inject.py` + `cdp.py` | 通过本地调试端口连接 WebView2，把词典与引擎注入每个窗口，并用 `Page.addScriptToEvaluateOnNewDocument` 保证重载后依然生效 |
| ③ 翻译引擎 | `engine-app.js` + `dict.json` | 在页面内做文本级替换：只改文本节点与 `placeholder/title/aria-label`，不重建 DOM，因此不破坏 Preact 渲染与交互 |

### 引擎如何处理难缠的文本

界面里有几类文本无法逐节点直译，引擎针对它们各有专门处理：

| 情况 | 表现 | 处理 |
| --- | --- | --- |
| 悬停提示 | 文案在 `data-tip` 属性里，不在文本节点 | 属性翻译扩展到 `data-tip` / `data-tooltip` |
| 图表文字 | ECharts 雷达图、日历热力图的标签由 `fillText` 直接画在 canvas 上，不进 DOM | 拦截 `CanvasRenderingContext2D.prototype.fillText`，命中词表则替换，并按宽度比自动缩小字号防叠字；安装后触发一次 `resize` 让 ECharts 重绘 |
| 句子被内联标签切断 | `A <b>session</b> is one sitting…` 拆成三个文本节点，逐段翻译会散架 | 整句替换：匹配到该 `<p>` 后整体写入中文 HTML，保留 `<b>` |
| 短语被拆成多个文本节点 | `" active "` + `"days"`、`"Last "` + `"12 weeks"` | 同元素内相邻文本节点先拼接再翻译，译后写回首个节点 |
| CSS 大写 | `DISCORD 隐私` 这类混排 | 译文含中文时对该元素设 `text-transform: none` |
| 含玩家 ID 的句式 | `Led by TonyaDucKing#2441` 因含 `#2441` 被用户内容保护整体跳过 | 白名单句式：只译 `Led by` 前缀，名字原样保留 |
| 输入框 | `INPUT` 属跳过标签，placeholder 也被跳过 | 输入框只翻属性，内容（用户输入）绝不动 |

**为什么不用改 exe 里的资源**：Tauri 的 `wry` 把浏览器参数拼成一段静态字符串，等长替换即可在保留全部功能的前提下打开调试端口。这是唯一既不动资源块、又能拿到页面控制权的切入点。

---

## 二、使用

### 前置条件

- Windows，已安装 finals.id Companion App（`%LOCALAPPDATA%\Finals.id Companion App`）
- Python 3（已在 PATH 中）

### 一次性安装（推荐）

```bat
python install-autostart.py
```

它会在注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 写入 `FinalsZhDaemon`，登录时以 `pythonw` 无窗口拉起注入器（不建计划任务、不依赖 VBS）。注入器是**常驻守护进程**：

- 端口一出现就注入，不再因客户端退出而结束（旧版会在客户端退出 30 秒后自杀，这是「开机后又变英文」的根因）
- 客户端任意次启动、重启、刷新页面，2 秒内自动补注入
- 单实例锁（本地端口 9321），重复触发不会叠加进程

装完之后：开机 → 客户端自启（其自身写入的 Run 项指向 `finals-companion.zhcn.exe`）→ 守护注入 → 打开即为中文，**不再需要每次运行 .cmd**。

**官方更新自动适配**：守护进程每轮检查原件 `finals-companion.exe` 的内容哈希（不再只依赖 mtime/体积，官方小版本体积经常完全相同）。发现新版后：

1. 2 秒内基于新版原件自动重建 `finals-companion.zhcn.exe`（内容级校验，与原件逐字节对齐才跳过）；
2. 若此时运行的是原版客户端（官方更新后常见），自动关闭它并经资源管理器启动汉化副本（等价于双击，避免继承守护进程的代理等环境变量导致 WebView 白屏）；每个新版只自动切换一次；
3. 官方若把开机自启项改回 `finals-companion.exe`，自动改回汉化副本。

> 自动适配只解决「程序结构 / 注入」层面的更新；新版若**新增界面文案**，仍会先显示英文，需补充词表后热重载生效。不想自动切换（只重建副本）可在 `finals-app-zh` 下新建空文件 `no-autorestart.flag`。

### 一键启动（仍未自启时的手动兜底）

双击 `start-zh.cmd`：生成/更新汉化副本 → 注册自启并拉起守护 → 启动汉化副本。

### 手动三步

```bat
python patch-app.py             :: 生成副本
python install-autostart.py --run :: 注册自启并拉起守护
start "" "%LOCALAPPDATA%\Finals.id Companion App\finals-companion.zhcn.exe"
```

### 关闭 / 还原

- 只停守护：任务管理器结束 `pythonw.exe`（下次登录会自己回来）
- 移除自启：`python install-autostart.py --uninstall`
- 彻底还原：删除 `finals-companion.zhcn.exe`，或执行 `python patch-app.py --revert`。官方原件从头到尾未被改动

---

## 三、汉化范围

已覆盖：窗口标题与外观/设置/大厅管理、会话面板（有效时长、到期时间、刷新令牌）、General/Weapons/Match History/Loadouts/Sessions/Club/Meta/Other/API 九个标签页、仪表盘各卡片（生涯趋势、各体型回合胜率、最近追踪的对局、近期战绩、常用武器、段位历史、各地图数据、俱乐部历史、名称历史）、对局表头、模式轮换条、API 密钥与组织申请表单、认证与错误页、悬浮小窗、页脚署名与免责声明。

**刻意保留英文**

| 类别 | 原因 |
| --- | --- |
| 武器名（AKM、M11、Lewis Gun…） | 按你的要求保留原文 |
| 地图名（Bernal、Monaco、SYS$HORIZON…） | 同上 |
| 玩家名、俱乐部标签（`Camellia#1925`、`[DSG]`） | 用户内容，翻译即错误 |
| 模式缩写（QC / PS / TDM / PB / HH）、`API`、`K/D`、`RS` | 社区通用缩写，硬译反而降低可读性 |
| 品牌与版本（Finals.id、v2.6.0） | 专名 |
| `Tauri + Preact + Typescript` | 官方未替换的占位窗口标题 |

**译名口径**：道具与专精沿用国服官网/更新公告译名（破壁炸药、匿踪炸弹、声呐手榴弹、除颤器、网格护盾、治疗射线、护卫炮塔、斥候直觉…）。`Shockwave → 冲击波`、`Breach Drill → 破拆钻机` 属国服未上线的新条目，采用社区译名。

---

## 四、进度与自检

```bat
node test-offline.js    :: 离线自测，97 项断言，覆盖标签、模板、道具、悬停提示、武器/地图保护、用户内容保护
python verify.py        :: 运行时自检：遍历各标签页收集真实文案，报告未覆盖项
```

`verify.py` 需要客户端已认证并进入主界面；它会自动点击各标签页并汇总结果。

---

## 五、认证失败怎么办

若界面停在「认证失败 / 无法完成认证」，先看客户端自己的日志：

```
%LOCALAPPDATA%\id.finals.companion\logs\finals-companion.log
```

出现 `Steam ticket child exited 5` 说明**Steam 票据获取失败**——客户端需要从 Steam 侧取票据，通常要求 Steam 已登录且《终极角逐》可用。处理顺序：

1. 启动《终极角逐》并保持在主菜单，回到客户端点「重试」
2. 或重启 Steam 后再点「重试」
3. 仍失败时，用官方原版客户端验证一次：若原版同样失败，即为环境问题，与本汉化无关

该现象与汉化补丁无关：补丁只改了一个浏览器参数常量，首次启动汉化副本时曾正常完成认证并加载完整仪表盘。

---

## 六、更新维护

| 场景 | 操作 |
| --- | --- |
| 官方客户端升级 | 无需操作：守护进程自动检测原件变化 → 重建汉化副本 → 自动把运行中的原版切换为汉化副本 → 纠正被改回的自启项。若想手动触发，仍可运行 `python patch-app.py`；不想自动切换可新建 `no-autorestart.flag` |
| 想改译名 | 编辑 `build-dict.py` 中的 `APP_DICT` → 跑 `python build-dict.py` → 重启注入器 |
| 想补动态格式 | 编辑 `engine-app.js` 的 `RULES`，用 `node test-offline.js` 验证 |
| 新增未翻译文案 | 先跑 `python verify.py` 拿到清单，再按上一条补词条 |
| 排查是否在跑 | `python install-autostart.py --status`，再看 `inject.log` 末尾是否出现「守护中」 |

> 改了词典或引擎后无需手动重启注入器：守护进程每 2 秒比对一次版本戳，发现新内容会自动重注入。

`dict.json` 是生成物：由 `build-dict.py` 读取同目录的 `base-dict.json`（基础界面词表，280 条），再合并客户端专属条目（`APP_DICT`，276 条），合计 556 条。两个源文件都是纯数据，重建不依赖任何外部脚本。

### 变回英文了怎么查

1. 看 `inject.log` 最后几行。出现「客户端未运行（或未打补丁），等待中」说明守护在跑，但当前客户端没开调试端口——即启动的不是 `finals-companion.zhcn.exe`。
2. 查任务管理器里 `finals-companion.exe` 与 `finals-companion.zhcn.exe` 哪个在跑；只有后者带端口。
3. 查注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 的 `Finals.id Companion App` 项，路径必须以 `finals-companion.zhcn.exe` 结尾。

---

## 七、安全与边界

1. **原件零改动**：`patch-app.py` 只写副本；官方 exe 的字节、签名、自动更新流程均不受影响。
2. **调试端口仅本机**：`127.0.0.1:9222`，不对局域网开放。但它确实允许本机任意进程控制该 WebView——这是本方案的能力来源，也是唯一的安全代价。不需要汉化时请退出副本、删除端口占用进程。
3. **无外部通信**：引擎只在页面内替换文本，不上传数据、不写远端。
4. **可能触发杀软误报**：修改过副本的 exe 与常驻的调试端口都可能被启发式规则注意到。

---

## 八、文件清单

| 文件 | 说明 |
| --- | --- |
| `start-zh.cmd` | 一键启动（GBK 编码，中文提示不乱码） |
| `install-autostart.py` | 注册/移除开机自启（HKCU Run），并可直接拉起守护 |
| `patch-app.py` | 生成/还原汉化副本，等长补丁；按内容哈希判断是否需要重建 |
| `inject.py` | 注入器，守护模式常驻，含单实例锁、版本戳热更新、官方更新自动适配与自动切换 |
| `cdp.py` | 零依赖 CDP/WebSocket 客户端（仅标准库） |
| `engine-app.js` | 页面内翻译引擎与动态模板规则 |
| `dict.json` | 合并后的词典（生成物） |
| `build-dict.py` | 词典构建脚本，含客户端专属词条 |
| `test-offline.js` | 离线自测（115 项） |
| `verify.py` | 运行时覆盖率自检 |
| `collect-strings.py` | 文案采集工具（遍历标签页导出真实文本） |
| `work/live-by-tab.json` | 各标签页真实文案快照，改词条时的参考 |
| `inject.log` | 注入器运行日志 |
