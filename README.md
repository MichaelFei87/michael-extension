# Michael — 个人全能浏览器扩展

**Michael** 是一个独立的、模块化架构的 Manifest V3 浏览器扩展（支持 Microsoft Edge 与 Google Chrome），用于承载各种个人定制的网页自动化、页面净化与效率增强任务。

## 安装方式（Edge / Chrome）

1. 打开 `edge://extensions` 或 `chrome://extensions`
2. 打开右上角 **开发人员模式（Developer mode）**
3. 点击 **加载解压缩的扩展（Load unpacked）**
4. 选择本仓库根目录 `michael-extension`
5. 建议将 **Michael** 图标固定到工具栏，方便随时查看本页处理数量与切换配置。

---

## 内置模块

### 1. 百度贴吧 · 去除 Inline 广告 (`tieba-ad-cleaner`)

- **适用站点**：`tieba.baidu.com` 及子域名（包含首页推荐流、吧内帖子列表如 `/f?kw=cs赛事&...`、帖子详情页 `/p/...`、搜索页等）
- **三层识别机制**：
  1. **零闪烁 CSS 预拦截（`document_start`）**：在广告渲染前即通过 CSS 隐藏已知新版贴吧（`.virtual-list-item[data-key^="ad__"]`、`.feed-ad-container`、`.ylh-ad-container`、`.pb-ad-wrapper`、`[dsp-data-track]` 等）与旧版贴吧显式广告容器。
  2. **动态 DOM 与 SPA 监听**：通过防抖 `MutationObserver` 与路由变化检测，覆盖无限滚动、后台标签页加载与贴吧 Vue SPA 无刷新切换。
  3. **结构化启发式兜底**：当贴吧改版更换类名时，结合卡片中的精确 `广告` / `商业推广` 角标、`×` 关闭按钮、`查看`/`立即下载` 按钮及广告联盟域名识别卡片外层容器；同时严格排除含正常 `/p/<tid>` 帖子链接、正文、作者昵称及举报/设置弹窗等交互组件，防止误杀。
- **三种处理模式**（可在 Popup 中随时切换）：
  - **静默隐藏（默认推荐）**：零闪烁，不破坏贴吧虚拟列表滚动，且关闭开关可立即恢复显示。
  - **自动点 `×` 关闭（+ 隐藏兜底）**：仅对确认安全的关闭按钮执行点击（严格禁止点击外部推广链接/查看按钮），若弹出“不感兴趣”反馈菜单自动确认，并保留隐藏兜底。
  - **直接移除 DOM 节点**：直接调用 `.remove()` 清理节点。

### 2. 新浪 7x24 · 彻底静音 (`sina-7x24-mute`)

- **适用站点**：`https://finance.sina.com.cn/7x24/` 及子路径（不影响 `finance.sina.com.cn` 其他频道页的正常视频播放）
- **问题根因**：新浪 7x24 页面虽然提供了 `.soundswitch`「声音提醒」复选框，但页面脚本从未读取该复选框状态，每次有新快讯都会无条件调用 `createjs.Sound.play("warnSound")` 播放 `msgcome.wav`。
- **多层彻底静音**：
  1. **浏览器标签页级自动静音**：打开 `finance.sina.com.cn/7x24/` 时由 Service Worker 自动静音该标签页；当该标签页跳转到其他网站、或你在 Popup 关闭模块时自动取消静音。
  2. **页面主世界（MAIN world, `document_start`）音频拦截**：阻断 `createjs.Sound.play`、Web Audio API（`AudioContext` / `AudioScheduledSourceNode.start`）、HTML5 `Audio`/`Video`、`speechSynthesis` 语音播报以及 `Notification` 桌面通知提示音（防止 macOS 语音或通知音效绕过标签页静音）。
  3. **页面 UI 同步**：自动取消页面上原本失效的「声音提醒」勾选状态，保持界面与实际静音状态一致。

### 3. 微博 · 屏蔽 Inline 广告与荐读 (`weibo-ad-cleaner`)

- **适用站点**：`weibo.com` 及子域名（含首页全部关注、`/mygroups` 最新微博与分组、`/hot` 热门发现、`s.weibo.com` 搜索页等）
- **核心识别与防误杀机制**：
  1. **广告与商业推广识别**：拦截带 `data-ad` / `data-adid` / `title_source` 元数据、头部 `广告`/`推广`/`热推`/`粉丝头条` 等角标、图片混淆广告标签（`.wbpro-tag img[src^="data:image/"]`）、商业域名（`biz.weibo.com` / `kadmimage.biz.weibo.com`）以及 `TipsAd` 与首页商业横幅。
  2. **“荐读/推荐”与未关注强插推荐屏蔽**：精准识别带 `荐读` / `推荐` / `热门内容` / `猜你喜欢` 等标签或顶部推荐理由栏的卡片；并在已登录的关注流（首页 `/`、`/home`、`/mygroups`）中屏蔽强行插入的未关注 `+关注` 推荐卡片（严格限定在关注流，不误伤 `/hot`、搜索页、博主主页、单条微博详情页及转发原文）。
  3. **侧栏推荐与热搜推广位**：隐藏右侧栏“你可能感兴趣的人”/“关注推荐”模块，并仅过滤热搜榜中的广告/推广/推荐条目，保留正常自然热搜。
  4. **虚拟滚动（`vue-recycle-scroller`）零空白与防复用串号**：通过独立 `data-michael-weibo-hidden` 属性隐藏 `<article>` 并将 `.wbpro-scroller-item` 折叠为 `1px`（让 `DynamicScroller` 的 `ResizeObserver` 立即重排后续卡片，避免大块空白），同时在每次 DOM 变更时执行无状态对账，节点被虚拟列表复用为正常关注微博时自动恢复显示。
  5. **严格内容隔离**：标签扫描严格排除正文区、转发区、评论区、作者昵称、超话名与弹窗表单，正文或评论讨论“广告/荐读”绝不误杀。

### 静默工作模式
- 扩展图标**不显示任何数字或状态 Badge**，所有模块静默运行；需要核查某页具体清理或拦截了哪些内容时，点击工具栏 **Michael** 图标即可在 Popup 的「本页清理记录」中随时查看。

---

## 目录结构与扩展开发指南

```text
michael-extension/
├── manifest.json                 # MV3 清单
├── background.js                 # Service Worker：角标计数、标签页状态缓存
├── core/
│   ├── modules-meta.js           # 所有模块的元数据、URL 匹配规则与 Popup 配置 Schema
│   ├── storage.js                # chrome.storage.local 配置读写与变更监听
│   └── content-runtime.js        # 通用内容脚本生命周期、SPA 监听与消息桥接
├── modules/
│   ├── tieba-ad-cleaner/
│   │   └── index.js              # 模块 #1：百度贴吧 Inline 广告清理
│   ├── sina-7x24-mute/
│   │   ├── page-silencer.js      # 模块 #2 (MAIN world)：拦截 SoundJS/WebAudio/Audio/语音/通知
│   │   └── index.js              # 模块 #2 (ISOLATED)：同步配置、静音 DOM 媒体与 UI 状态
│   └── weibo-ad-cleaner/
│       └── index.js              # 模块 #3：微博 Inline 广告、荐读与未关注强插推荐清理
├── content/
│   └── bootstrap.js              # 内容脚本启动入口
├── popup/                        # 自动根据 modules-meta.js 渲染的统一控制面板
├── icons/                        # 扩展图标（SVG + 16/32/48/128/256 PNG）
└── tests/                        # 自动化单元测试与真实 Chrome 扩展端到端测试
```

### 如何添加下一个个人任务模块？

1. 在 `modules/<new-module-id>/index.js` 中实现模块工厂，并通过 `MichaelExt.Runtime.registerModule('<new-module-id>', factory)` 注册（实现 `start(options)`、`stop()`、`scan()`、`updateOptions(options)`）。
2. 在 `core/modules-meta.js` 的 `MODULES_META` 中添加模块元数据和 `optionSchema` —— Popup 面板会自动生成该模块的开关和设置项，无需手改 Popup 代码。
3. 在 `manifest.json` 的 `content_scripts`（以及需要时的 `host_permissions`）中添加目标网站和模块脚本路径。

---

## 运行测试

```bash
node tests/tieba-ad-cleaner.test.mjs
node tests/weibo-ad-cleaner.test.mjs
node tests/browser-e2e.test.mjs
```
