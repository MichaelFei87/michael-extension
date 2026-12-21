# Michael — Personal Modular Browser Extension

**Michael** is a standalone, modular Manifest V3 browser extension (compatible with Microsoft Edge and Google Chrome) built for silent web page decluttering, ad cleanup, and distraction-free browsing.

## Installation (Edge / Chrome)

1. Open `edge://extensions` or `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the repository root directory (`michael-extension`).
5. Optionally pin the **Michael** icon to the toolbar to check per-module status or toggle modules at a glance.

---

## Built-in Modules

### 1. Baidu Tieba Inline Ad Cleaner (`tieba-ad-cleaner`)

- **Target sites**: `tieba.baidu.com` and subdomains (forum thread lists, home recommendation feeds, post detail pages `/p/...`, search pages).
- **Detection layers**:
  1. **Zero-flash CSS pre-hiding (`document_start`)**: Hides known New Tieba virtual-list ad wrappers (`.virtual-list-item[data-key^="ad__"]`, `.feed-ad-container`, `.ylh-ad-container`, `.pb-ad-wrapper`, `[dsp-data-track]`) and Classic Tieba inline ad containers before first paint.
  2. **Dynamic DOM & SPA tracking**: Uses a debounced `MutationObserver` and SPA route listener to cover infinite scroll, background tab loads, and in-place virtual-list recycling (automatically restoring nodes recycled into normal `/p/<tid>` threads).
  3. **Structured heuristic fallback**: Matches obfuscated inline ad cards via exact `广告` / `商业推广` badges, close buttons, CTA buttons, and strict hostname matching on ad-network domains, while excluding normal `/p/<tid>` threads, post bodies, author names, and interactive dialogs.
- **Supported modes** (default: `hide`): silent hide (zero-flash, reversible), safe `×` click + hide fallback, or direct DOM removal.

### 2. Sina Finance 7x24 Full Mute (`sina-7x24-mute`)

- **Target site**: `https://finance.sina.com.cn/7x24/` and subpaths (does not affect normal media playback on other `finance.sina.com.cn` pages).
- **Root cause**: Sina's 7x24 live feed page includes a `.soundswitch` checkbox that its own scripts ignore, unconditionally calling `createjs.Sound.play("warnSound")` (`msgcome.wav`) on incoming news alerts.
- **Multi-layer silencing**:
  1. **Browser tab-level auto-mute**: Service worker automatically mutes the tab on `/7x24` and automatically unmutes it when navigating away or disabling the module.
  2. **MAIN-world interception (`document_start`)**: Blocks `createjs.Sound.play`, Web Audio API (`AudioContext` / `AudioScheduledSourceNode.start`), HTML5 `<audio>`/`<video>`, `speechSynthesis`, and Web `Notification` chimes (preventing OS-level speech/notification audio from bypassing tab mute).
  3. **UI state sync**: Unchecks the page's `.soundswitch` checkbox so the UI reflects the actual muted state.

### 3. Weibo Inline Ad & Recommendation Cleaner (`weibo-ad-cleaner`)

- **Target sites**: `weibo.com` and subdomains (home following feed, `/mygroups`, `/hot`, `s.weibo.com` search).
- **Detection & false-positive guards**:
  1. **Inline ads & commercial promos**: Matches `data-ad` / `data-adid` / `title_source` metadata, header `广告` / `推广` / `热推` / `粉丝头条` badges, image-obfuscated `.wbpro-tag` labels, strict ad-domain links (`kadmimage.biz.weibo.com`, `biz.weibo.com`, etc.), `TipsAd`, and commercial top banners.
  2. **Recommendations & unfollowed injections**: Removes cards tagged `荐读` / `推荐` / `热门内容` / `猜你喜欢` or carrying recommendation reason bars; on verified logged-in following timelines (`/`, `/home`, `/mygroups`), removes injected unfollowed `+关注` cards while preserving `/hot`, search results, profiles, single-post detail pages, logged-out guest pages, and normal reposts.
  3. **Sidebar & promoted hot search**: Hides sidebar "你可能感兴趣的人" / "关注推荐" modules and promoted/ad hot search rows while keeping organic ranked items intact.
  4. **Virtual-scroller (`vue-recycle-scroller`) safe collapsing**: Uses `data-michael-weibo-hidden="1"` + `data-michael-weibo-scope="card"` to collapse hidden `.wbpro-scroller-item` wrappers to `1px` so `DynamicScroller`'s `ResizeObserver` eliminates blank gaps, with stateless DOM reconciliation to immediately unhide nodes recycled into normal followed posts.
  5. **Strict content isolation**: Excludes post text, reposts, comments, sibling media/video cards below the body, author names, supertopics, and dialogs.

### 4. Bilibili Inline Ad Cleaner (`bilibili-ad-cleaner`)

- **Target sites**: `bilibili.com`, `www.bilibili.com` (home recommendation grid, video detail pages, channel pages), `search.bilibili.com`, and `t.bilibili.com` (deliberately excludes `live.bilibili.com`, `passport.bilibili.com`, and `member.bilibili.com`).
- **Detection**:
  1. **Grid & feed ad cards**: Detects standard grid ads (`.bili-video-card__stats > .bili-video-card__stats--text` `"广告"`), rocket-icon creative ads (`.bili-video-card__stats > .bili-video-card__stats--icon` + `.bili-video-card__info--rcmd-text`), mini-program/game ads (`div.bili-video-card__image--link`), legacy `.bili-video-card__info--ad` markers, `data-mod="extension"` ad slots, and strict `cm.bilibili.com` / `ad.bilibili.com` links, while excluding video titles and uploader names.
  2. **Sidebar, banner & floating ads**: Cleans video-page sidebar ad modules (`.ad-report`, `.video-card-ad-small`, `.slide-ad-exp`, `.ad-floor-exp`), corroborated `.vcd` banners, dynamic feed ads, and floating palette ad widgets.
- **Anti-adblock, grid alignment & refresh safety**:
  - Default `hide` mode hides outer `.feed-card` / `.bili-feed-card` / search `.col_*` containers (never targeting `a[href*="cm.bilibili.com"]` directly, avoiding Bilibili's `isAdBlockExtensionExist` bait check).
  - Overrides Bilibili's DOM-index `:nth-of-type` / `:first-of-type` `margin-top` rules on `.recommended-container_floor-aside .container` with visible-slot row tracking (`data-michael-bili-row`, synced on scan and window resize) so reflowed cards never inherit a mismatched row's 40px / 24px / 22px offset.
  - Stateless reconciliation automatically unhides `.feed-card` slots patched in-place with normal videos when clicking Bilibili's "换一换" refresh button.
  - Also supports `dislike_and_hide` mode (serialized hover on `.bili-video-card__wrap` -> hover/open `⋮` `.bili-video-card__info--no-interest` popover -> click safe `"不想看该内容"` / `"不感兴趣"` feedback -> hide card) and `remove` mode.

### Silent Operation & Minimal Popup

- **No toolbar badges**: All modules run silently without displaying numeric or status badges on the extension icon.
- **Minimal Popup UI**: Shows only the global switch, current host status/count, and a compact status row with an on/off toggle for each module.

---

## Project Structure

```text
michael-extension/
├── manifest.json                 # Manifest V3 definition
├── background.js                 # Service worker: silent badges, tab mute sync, per-tab stats cache
├── core/
│   ├── modules-meta.js           # Central module registry, URL matchers, and default options
│   ├── storage.js                # chrome.storage.local config persistence and change listeners
│   └── content-runtime.js        # Shared content-script lifecycle, SPA navigation detection, messaging
├── modules/
│   ├── tieba-ad-cleaner/
│   │   └── index.js              # Module #1: Baidu Tieba inline ad cleaner
│   ├── sina-7x24-mute/
│   │   ├── page-silencer.js      # Module #2 (MAIN world): SoundJS/WebAudio/HTMLMedia/Speech/Notification blocker
│   │   └── index.js              # Module #2 (ISOLATED): config sync, DOM media mute, checkbox sync
│   ├── weibo-ad-cleaner/
│   │   └── index.js              # Module #3: Weibo inline ad, recommendation & following-feed cleaner
│   └── bilibili-ad-cleaner/
│       └── index.js              # Module #4: Bilibili grid/sidebar ad cleaner & optional native dislike
├── content/
│   └── bootstrap.js              # Content script entry point
├── popup/                        # Minimal status & toggle popup UI
├── icons/                        # Extension icons (SVG + 16/32/48/128/256 PNG)
└── tests/                        # Unit tests and headless Chromium/Edge E2E test suite
```

### Adding a New Module

1. Implement a module factory in `modules/<new-module-id>/index.js` implementing `start(options)`, `stop()`, `scan()`, and `updateOptions(options)` (plus optional `onNavigate()`), and register it with `MichaelExt.Runtime.registerModule('<new-module-id>', factory)`.
2. Add its metadata entry (ID, name, site label, URL matcher, default options) to `MODULES_META` in `core/modules-meta.js` — the popup renders it automatically.
3. Add its target URL patterns and content script entry to `manifest.json`.

---

## Running Tests

```bash
node tests/tieba-ad-cleaner.test.mjs
node tests/weibo-ad-cleaner.test.mjs
node tests/bilibili-ad-cleaner.test.mjs
node tests/browser-e2e.test.mjs
```
