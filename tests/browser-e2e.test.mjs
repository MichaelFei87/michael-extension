import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = path.resolve(__dirname, '..');

const CHROME_CANDIDATES = [
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const CHROME_BIN = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
assert.ok(CHROME_BIN, 'Chrome or Edge binary must be installed to run E2E test');

const TIEBA_FIXTURE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>cs赛事吧 - 百度贴吧 (测试仿真页面)</title>
  <style>
    body { font-family: sans-serif; margin: 0; padding: 20px; background: #f4f5f7; }
    .feed-list { max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    .obf-card, .virtual-list-item { background: #fff; border-radius: 12px; padding: 16px; }
    .card-head { display: flex; align-items: center; justify-content: space-between; }
    .card-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; }
  </style>
</head>
<body>
  <main id="app">
    <!-- New Tieba SPA Virtual List Feed -->
    <div class="feed-list" id="new-tieba-feed">
      <!-- Normal Post 1 -->
      <div class="virtual-list-item" data-key="thread__900112233" id="normal-post-1">
        <div class="card-head">
          <a class="author-name" href="/home/main?id=u1">CS铁粉</a>
        </div>
        <a class="thread-content-link" href="/p/900112233">
          <div class="thread-title">Major 决赛 CS赛事今晚几点开打？</div>
        </a>
        <div class="thread-text">大家看好哪支战队夺冠？</div>
      </div>

      <!-- Known Selector Ad 1: virtual-list-item[data-key^="ad__"] -->
      <div class="virtual-list-item" data-key="ad__1001" id="ad-known-datakey">
        <div class="ad-inner">某游戏推广 广告 <button>查看</button></div>
      </div>

      <!-- Known Selector Ad 2: .virtual-list-item wrapping .feed-ad-container -->
      <div class="virtual-list-item" data-key="item__2002" id="ad-known-feed-container">
        <div class="feed-ad-container">
          <div>品牌推广</div>
          <div>广告</div>
        </div>
      </div>

      <!-- Known Selector Ad 3: .ylh-ad-container & [dsp-data-track] -->
      <div class="virtual-list-item" data-key="item__2003" id="ad-known-ylh">
        <div class="ylh-ad-container" dsp-data-track="1">优量汇信息流广告</div>
      </div>

      <!-- Normal Post 2: Mentions "广告" in title & body (MUST NOT be hidden!) -->
      <div class="virtual-list-item" data-key="thread__900112234" id="normal-post-mentions-ad">
        <div class="card-head">
          <a class="author-name" href="/home/main?id=u2">老玩家</a>
        </div>
        <a class="thread-content-link" href="/p/900112234">
          <div class="thread-title">贴吧现在的广告也太多了吧，千问广告到处都是</div>
        </a>
        <div class="thread-text">刷 CS赛事吧 每隔几条就是广告，真的服了</div>
      </div>

      <!-- Normal Post 3: Thread title is literally "广告" (MUST NOT be hidden!) -->
      <div class="virtual-list-item" data-key="thread__900112235" id="normal-post-exact-title-ad">
        <a class="thread-content-link" href="/p/900112235">广告</a>
        <div class="thread-text">这帖子标题就俩字</div>
      </div>

      <!-- Normal Post 4: Author nickname is literally "广告" (MUST NOT be hidden!) -->
      <div class="virtual-list-item" data-key="thread__900112236" id="normal-post-author-ad">
        <div class="card-head">
          <a class="author-name" href="/home/main?id=u4">广告</a>
        </div>
        <a class="thread-content-link" href="/p/900112236">分享今天比赛的高光集锦</a>
      </div>

      <!-- Post Detail Inline Ad: .pb-ad-wrapper -->
      <div class="virtual-list-item" data-key="pb__3001" id="ad-known-pb">
        <div class="pb-ad-wrapper">贴子楼层间插入广告</div>
      </div>
    </div>

    <!-- Obfuscated New UI Feed (simulates exact screenshot card with completely unknown class names!) -->
    <div class="obf-list" id="obf-feed">
      <div class="obf-card" id="obf-normal-post">
        <a href="/p/900112299">正常 CS 比赛战报贴</a>
        <div class="comment-content">广告</div>
      </div>

      <!-- EXACT SCREENSHOT REPRODUCTION: 千问电脑版 / 广告 / 查看 / 分享 评论 155 × -->
      <div class="obf-card" id="ad-screenshot-qianwen">
        <div class="card-head">
          <div class="x-left">
            <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" width="40" height="40" alt="icon" />
            <div class="x-meta">
              <div class="x-name">千问电脑版</div>
              <div class="x-sub">广告</div>
            </div>
          </div>
          <a class="x-cta" id="qianwen-cta" href="https://example.com/qianwen">查看</a>
        </div>
        <div class="x-body">写总结、做规划、做项目、找工作，现在就用千问 Go！</div>
        <img class="x-banner" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" width="640" height="320" alt="banner" />
        <div class="card-foot">
          <div><span>分享</span> <span>评论</span> <span>155</span></div>
          <span class="x-dismiss" id="qianwen-close-x">×</span>
        </div>
      </div>

      <!-- Image-only Ad without text "广告", identified via strict ad-network URL -->
      <div class="obf-card" id="ad-network-url-only">
        <a href="https://eclick.baidu.com/fp.htm?id=999">
          <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" width="600" height="180" alt="promo" />
        </a>
      </div>

      <!-- Open Shadow DOM Ad Card -->
      <div class="obf-card" id="ad-shadow-host"></div>
    </div>

    <!-- Classic Tieba Thread List & Aside -->
    <ul id="thread_list">
      <li class="j_thread_list" data-tid="888001" id="classic-normal-thread">
        <a href="/p/888001">经典版正常帖子</a>
      </li>
      <li class="forum-notice" id="classic-normal-notice">本吧公告：文明讨论赛事</li>
      <li class="fengchao-wrap-feed" id="classic-ad-fengchao">风巢插入广告</li>
      <li id="classic-ad-dom-img"><div ad-dom-img="true">图片插入广告</div></li>
    </ul>

    <!-- Report modal with "广告" radio option (MUST NEVER be hidden!) -->
    <div role="dialog" class="report-modal" id="normal-report-dialog">
      <form>
        <label><input type="radio" name="reason" value="ad" /><span>广告</span></label>
        <label><input type="radio" name="reason" value="spam" /><span>垃圾信息</span></label>
      </form>
    </div>

    <!-- Standalone non-feed section containing exact "广告" word (MUST NEVER be hidden!) -->
    <div class="help-section" id="normal-help-section">
      <span>广告</span>
      <span>合作与反馈说明</span>
    </div>

    <aside id="aside-ad">侧栏广告模块</aside>
  </main>

  <script>
    // Attach an open Shadow DOM inline ad card
    const shadowHost = document.getElementById('ad-shadow-host');
    const sr = shadowHost.attachShadow({ mode: 'open' });
    sr.innerHTML = '<div><div>影子广告主</div><span>广告</span><button>查看</button><span>×</span></div>';
  </script>
</body>
</html>`;

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForJson(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Page exception: ${res.exceptionDetails.text} ${JSON.stringify(res.exceptionDetails.exception || {})}`
      );
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'michael-ext-e2e-'));
  const debugPort = 9333 + Math.floor(Math.random() * 500);

  // Start local fixture server
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(TIEBA_FIXTURE_HTML);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const fixturePort = server.address().port;
  const fixtureUrl = `http://127.0.0.1:${fixturePort}/f?kw=cs%E8%B5%9B%E4%BA%8B`;

  const chromeProc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      `--disable-extensions-except=${EXT_ROOT}`,
      `--load-extension=${EXT_ROOT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=1280,900',
      fixtureUrl,
    ],
    { stdio: 'ignore' }
  );

  let pageCdp = null;
  let popupCdp = null;

  try {
    const targets = await waitForJson(`http://127.0.0.1:${debugPort}/json/list`);

    // 1. Verify Michael extension loaded in browser by checking manifest.name via CDP on service workers
    let extId = null;
    let michaelSwWsUrl = null;
    for (let i = 0; i < 20 && !extId; i += 1) {
      const list = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
      const swTargets = list.filter(
        (t) =>
          t.type === 'service_worker' &&
          typeof t.url === 'string' &&
          t.url.startsWith('chrome-extension://') &&
          t.url.endsWith('/background.js') &&
          t.webSocketDebuggerUrl
      );
      for (const sw of swTargets) {
        let swCdp = null;
        try {
          swCdp = new CDPClient(sw.webSocketDebuggerUrl);
          await swCdp.send('Runtime.enable');
          const name = await swCdp.evaluate('chrome.runtime.getManifest().name');
          if (name === 'Michael') {
            extId = new URL(sw.url).hostname;
            michaelSwWsUrl = sw.webSocketDebuggerUrl;
            break;
          }
        } catch {
          // Ignore non-Michael service workers
        } finally {
          if (swCdp) swCdp.close();
        }
      }
      if (!extId) await sleep(250);
    }
    assert.ok(extId, 'Michael extension service worker should be active in browser');
    console.log(`✅ Loaded Michael extension in real browser (ID: ${extId})`);

    // 2. Open Michael's popup.html directly in a tab and verify zero errors & both modules rendered
    const popupTarget = await fetch(
      `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(`chrome-extension://${extId}/popup/popup.html`)}`,
      { method: 'PUT' }
    ).then((r) => r.json());

    popupCdp = new CDPClient(popupTarget.webSocketDebuggerUrl);
    await popupCdp.send('Runtime.enable');
    await sleep(400);

    const popupCheck = await popupCdp.evaluate(`(() => {
      const title = document.querySelector('h1')?.textContent?.trim();
      const masterChecked = document.querySelector('#master-toggle')?.checked;
      const moduleTitles = Array.from(document.querySelectorAll('.module-title')).map(e => e.textContent.trim());
      const toggleBtns = Array.from(document.querySelectorAll('.options-toggle-btn')).length;
      return { title, masterChecked, moduleTitles, toggleBtns };
    })()`);

    assert.equal(popupCheck.title, 'Michael');
    assert.equal(popupCheck.masterChecked, true);
    assert.deepEqual(popupCheck.moduleTitles, [
      '百度贴吧 · 去除 Inline 广告',
      '新浪 7x24 · 彻底静音',
    ]);
    assert.equal(popupCheck.toggleBtns, 2);
    console.log('✅ Popup UI rendered cleanly with master switch and both modules');

    // 3. Connect to the Tieba fixture page and inject Michael's real content scripts to test DOM engine
    const pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1'));
    assert.ok(pageTarget, 'Fixture page target should exist');

    pageCdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await pageCdp.send('Runtime.enable');
    await sleep(250);

    const scriptFiles = [
      'core/modules-meta.js',
      'core/storage.js',
      'core/content-runtime.js',
      'modules/tieba-ad-cleaner/index.js',
    ];
    for (const rel of scriptFiles) {
      const code = fs.readFileSync(path.join(EXT_ROOT, rel), 'utf8');
      await pageCdp.evaluate(code);
    }

    // 3a. Test default 'hide' mode across all New Tieba, Screenshot Obfuscated, Shadow DOM, and Classic Tieba ads
    const hideResult = await pageCdp.evaluate(`(() => {
      const statsLog = [];
      const cleaner = globalThis.MichaelExt.TiebaAdCleaner.createTiebaAdCleaner({
        moduleId: 'tieba-ad-cleaner',
        log: () => {},
        reportStats: (s) => statsLog.push(s),
      });
      globalThis.__michaelTestCleaner = cleaner;
      cleaner.start({
        mode: 'hide',
        cleanFeedInlineAds: true,
        cleanPostInlineAds: true,
        cleanAsideAndBottomAds: true,
        enableHeuristics: true,
        debugLog: false,
      });

      const isHidden = (id) => {
        const el = document.getElementById(id);
        if (!el) return true;
        const style = getComputedStyle(el);
        return style.display === 'none' || el.getBoundingClientRect().height === 0;
      };

      return {
        // Ads MUST be hidden
        adKnownDatakey: isHidden('ad-known-datakey'),
        adKnownFeed: isHidden('ad-known-feed-container'),
        adKnownYlh: isHidden('ad-known-ylh'),
        adKnownPb: isHidden('ad-known-pb'),
        adScreenshotQianwen: isHidden('ad-screenshot-qianwen'),
        adNetworkUrlOnly: isHidden('ad-network-url-only'),
        adShadowHost: isHidden('ad-shadow-host'),
        classicAdFengchao: isHidden('classic-ad-fengchao'),
        classicAdDomImg: isHidden('classic-ad-dom-img'),
        asideAd: isHidden('aside-ad'),
        // Normal posts MUST stay visible (ZERO false positives!)
        normalPost1: isHidden('normal-post-1'),
        normalPostMentionsAd: isHidden('normal-post-mentions-ad'),
        normalPostExactTitleAd: isHidden('normal-post-exact-title-ad'),
        normalPostAuthorAd: isHidden('normal-post-author-ad'),
        obfNormalPost: isHidden('obf-normal-post'),
        classicNormalThread: isHidden('classic-normal-thread'),
        classicNormalNotice: isHidden('classic-normal-notice'),
        normalReportDialog: isHidden('normal-report-dialog'),
        normalHelpSection: isHidden('normal-help-section'),
        stats: cleaner.getStats(),
      };
    })()`);

    // Assert every single ad was hidden
    assert.equal(hideResult.adKnownDatakey, true, 'virtual-list-item[data-key^="ad__"] should be hidden');
    assert.equal(hideResult.adKnownFeed, true, '.feed-ad-container wrapper should be hidden');
    assert.equal(hideResult.adKnownYlh, true, '.ylh-ad-container wrapper should be hidden');
    assert.equal(hideResult.adKnownPb, true, '.pb-ad-wrapper should be hidden');
    assert.equal(hideResult.adScreenshotQianwen, true, 'Screenshot 千问电脑版 obfuscated inline ad should be hidden');
    assert.equal(hideResult.adNetworkUrlOnly, true, 'Ad-network URL-only card should be hidden');
    assert.equal(hideResult.adShadowHost, true, 'Open Shadow DOM ad card should be hidden');
    assert.equal(hideResult.classicAdFengchao, true, 'Classic Tieba fengchao ad should be hidden');
    assert.equal(hideResult.classicAdDomImg, true, 'Classic Tieba ad-dom-img should be hidden');
    assert.equal(hideResult.asideAd, true, 'Aside ad should be hidden');

    // Assert ZERO normal posts or UI dialogs were touched
    assert.equal(hideResult.normalPost1, false, 'Normal post 1 must remain visible');
    assert.equal(hideResult.normalPostMentionsAd, false, 'Normal post mentioning "广告" must remain visible');
    assert.equal(hideResult.normalPostExactTitleAd, false, 'Normal post titled "广告" must remain visible');
    assert.equal(hideResult.normalPostAuthorAd, false, 'Normal post by user "广告" must remain visible');
    assert.equal(hideResult.obfNormalPost, false, 'Normal post with comment "广告" must remain visible');
    assert.equal(hideResult.classicNormalThread, false, 'Classic normal thread must remain visible');
    assert.equal(hideResult.classicNormalNotice, false, 'Classic forum notice must remain visible');
    assert.equal(hideResult.normalReportDialog, false, 'Report modal with "广告" option must remain visible');
    assert.equal(hideResult.normalHelpSection, false, 'Standalone non-feed section must remain visible');
    assert.equal(hideResult.stats.count, 10, `Expected 10 cleaned ads, got ${hideResult.stats.count}`);
    console.log('✅ Hide mode: all 10 ad types hidden, all 9 normal posts/dialogs untouched');

    // 3b. Test dynamic infinite-scroll MutationObserver injection
    const dynamicResult = await pageCdp.evaluate(`(async () => {
      const card = document.createElement('div');
      card.className = 'obf-card';
      card.id = 'ad-dynamic-scroll';
      card.innerHTML = \`
        <div class="card-head">
          <div><div>动态加载推广</div><div>广告</div></div>
          <button>立即查看</button>
        </div>
        <div>滚动加载出的新广告</div>
        <div class="card-foot"><span>分享</span><span>×</span></div>
      \`;
      document.getElementById('obf-feed').appendChild(card);
      await new Promise((r) => setTimeout(r, 120));
      return {
        hidden: getComputedStyle(card).display === 'none',
        count: globalThis.__michaelTestCleaner.getStats().count,
      };
    })()`);
    assert.equal(dynamicResult.hidden, true, 'Dynamically inserted scroll ad must be hidden automatically');
    assert.equal(dynamicResult.count, 11, 'Count should increment to 11');
    console.log('✅ MutationObserver: dynamically scrolled-in ad hidden automatically');

    // 3c. Test reversible stop() cleanly restores hidden elements and removes style tag
    const stopResult = await pageCdp.evaluate(`(() => {
      globalThis.__michaelTestCleaner.stop();
      const styleGone = !document.getElementById('michael-tieba-ad-style');
      const restored = getComputedStyle(document.getElementById('ad-screenshot-qianwen')).display !== 'none';
      return { styleGone, restored };
    })()`);
    assert.equal(stopResult.styleGone, true, 'Style tag must be removed on stop()');
    assert.equal(stopResult.restored, true, 'Hidden ads must restore cleanly on stop()');
    console.log('✅ Reversible stop(): style removed and hidden elements restored cleanly');

    // 3d. Test 'click_and_hide' mode: clicks ×, NEVER clicks 查看 CTA, auto-confirms "不感兴趣" popover, and falls back to hide
    const clickResult = await pageCdp.evaluate(`(async () => {
      let ctaClicked = 0;
      let closeClicked = 0;
      let feedbackClicked = 0;

      const cta = document.getElementById('qianwen-cta');
      cta.addEventListener('click', (e) => {
        e.preventDefault();
        ctaClicked += 1;
      });

      const closeBtn = document.getElementById('qianwen-close-x');
      closeBtn.addEventListener('click', () => {
        closeClicked += 1;
        // Simulate Tieba spawning a "不感兴趣" feedback popover when × is clicked
        const pop = document.createElement('div');
        pop.className = 'ad-feedback-popover';
        const opt = document.createElement('button');
        opt.textContent = '不感兴趣';
        opt.addEventListener('click', () => {
          feedbackClicked += 1;
          pop.remove();
          document.getElementById('ad-screenshot-qianwen')?.remove();
        });
        pop.appendChild(opt);
        document.body.appendChild(pop);
      });

      globalThis.__michaelTestCleaner.start({
        mode: 'click_and_hide',
        cleanFeedInlineAds: true,
        cleanPostInlineAds: true,
        cleanAsideAndBottomAds: true,
        enableHeuristics: true,
        debugLog: false,
      });

      await new Promise((r) => setTimeout(r, 260));
      return {
        ctaClicked,
        closeClicked,
        feedbackClicked,
        qianwenRemoved: !document.getElementById('ad-screenshot-qianwen'),
        // Card without an × button should still be hidden via fallback!
        datakeyHiddenFallback: getComputedStyle(document.getElementById('ad-known-datakey')).display === 'none',
      };
    })()`);

    assert.equal(clickResult.ctaClicked, 0, 'MUST NEVER click the 查看 CTA ad link!');
    assert.equal(clickResult.closeClicked, 1, 'Should click the × close button exactly once');
    assert.equal(clickResult.feedbackClicked, 1, 'Should auto-click "不感兴趣" feedback option');
    assert.equal(clickResult.qianwenRemoved, true, 'Qianwen ad card should be dismissed by native × flow');
    assert.equal(clickResult.datakeyHiddenFallback, true, 'Ads without × must still be hidden via fallback');
    console.log('✅ Click-× mode: clicked × safely, never touched 查看 link, handled popover, hid fallbacks');

    // 4. Test REAL https://finance.sina.com.cn/7x24/ with Michael loaded:
    //    - Verify zero toolbar badge
    //    - Verify automatic browser-level tab mute
    //    - Verify MAIN-world silencer blocks createjs.Sound.play, WebAudio, HTMLAudio, speechSynthesis, Notification
    //    - Verify .soundswitch checkbox is synced to unchecked
    //    - Verify navigating away from /7x24/ automatically unmutes the tab!
    const sinaTarget = await fetch(
      `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent('https://finance.sina.com.cn/7x24/')}`,
      { method: 'PUT' }
    ).then((r) => r.json());

    const sinaCdp = new CDPClient(sinaTarget.webSocketDebuggerUrl);
    const swCdp = new CDPClient(michaelSwWsUrl);
    try {
      await sinaCdp.send('Runtime.enable');
      await swCdp.send('Runtime.enable');
      await sleep(3000);

      // 4a. Check browser-level tab mute & zero badge from Michael's Service Worker
      const swState = await swCdp.evaluate(`(async () => {
        const tabs = await chrome.tabs.query({ url: '*://finance.sina.com.cn/7x24*' });
        const tab = tabs[0];
        const globalBadge = await chrome.action.getBadgeText({});
        const tabBadge = tab ? await chrome.action.getBadgeText({ tabId: tab.id }) : null;
        return {
          found: Boolean(tab),
          tabId: tab ? tab.id : null,
          muted: Boolean(tab && tab.mutedInfo && tab.mutedInfo.muted),
          muteReason: tab && tab.mutedInfo ? tab.mutedInfo.reason : null,
          globalBadge,
          tabBadge,
        };
      })()`);

      assert.equal(swState.found, true, 'Live Sina 7x24 tab should be found');
      assert.equal(swState.muted, true, 'Live Sina 7x24 tab MUST be muted at browser level');
      assert.equal(swState.globalBadge, '', 'Global extension badge MUST remain empty (silent mode)');
      assert.equal(swState.tabBadge, '', 'Per-tab extension badge MUST remain empty (silent mode)');
      console.log(`✅ Live Sina 7x24 tab auto-muted (reason: ${swState.muteReason}) with empty badge`);

      // 4b. Verify MAIN-world audio/SoundJS/WebAudio/speech/Notification silencer + checkbox sync on live page
      const sinaPageCheck = await sinaCdp.evaluate(`(async () => {
        const events = [];
        window.addEventListener('michael:sina-mute-event', (e) => events.push(e.detail.source));

        const installed = Boolean(window.__MICHAEL_SINA_7X24_SILENCER_INSTALLED__);
        const dataAttr = document.documentElement.dataset.michaelSinaMute;
        const checkbox = document.querySelector('input.soundswitch');
        const checkboxChecked = checkbox ? checkbox.checked : null;

        // Trigger all 5 sound channels
        let soundJsResult = null;
        if (window.createjs && window.createjs.Sound && typeof window.createjs.Sound.play === 'function') {
          soundJsResult = window.createjs.Sound.play('warnSound', { loop: 1, volume: 0.2 });
        }

        const audioEl = new Audio('https://n.sinaimg.cn/finance/cece9e13/20180731/msgcome.wav');
        await audioEl.play();

        const actx = new AudioContext();
        await actx.resume();
        const osc = actx.createOscillator();
        osc.connect(actx.destination);
        osc.start();

        if (window.speechSynthesis && typeof SpeechSynthesisUtterance === 'function') {
          window.speechSynthesis.speak(new SpeechSynthesisUtterance('测试语音提醒'));
        }

        let notifSilent = null;
        if (typeof Notification === 'function') {
          const n = new Notification('新浪7x24测试提醒');
          notifSilent = Boolean(n && n.silent);
        }

        await new Promise((r) => setTimeout(r, 80));
        return {
          installed,
          dataAttr,
          checkboxChecked,
          audioMuted: audioEl.muted,
          audioVolume: audioEl.volume,
          audioPaused: audioEl.paused,
          ctxState: actx.state,
          soundJsMuted: soundJsResult ? Boolean(soundJsResult.muted) : null,
          notifSilent,
          blockedSources: events,
        };
      })()`);

      assert.equal(sinaPageCheck.installed, true, 'MAIN-world page-silencer.js must be installed');
      assert.equal(sinaPageCheck.dataAttr, '1', 'Isolated script must sync data-michael-sina-mute=1');
      assert.equal(sinaPageCheck.checkboxChecked, false, 'Sina .soundswitch checkbox must be unchecked');
      assert.equal(sinaPageCheck.audioMuted, true, 'HTMLAudio must be muted');
      assert.equal(sinaPageCheck.audioVolume, 0, 'HTMLAudio volume must be 0');
      assert.equal(sinaPageCheck.audioPaused, true, 'HTMLAudio must remain paused');
      assert.equal(sinaPageCheck.ctxState, 'suspended', 'AudioContext must remain suspended');
      assert.equal(sinaPageCheck.notifSilent, true, 'Notification must be silenced/stubbed');
      assert.ok(sinaPageCheck.blockedSources.includes('HTMLMediaElement'), 'HTMLMediaElement.play should be intercepted');
      assert.ok(sinaPageCheck.blockedSources.includes('WebAudio.start'), 'WebAudio.start should be intercepted');
      assert.ok(sinaPageCheck.blockedSources.includes('speechSynthesis'), 'speechSynthesis.speak should be intercepted');
      assert.ok(sinaPageCheck.blockedSources.includes('Notification'), 'Notification should be intercepted');
      console.log('✅ Live Sina 7x24 MAIN-world silencer blocked all sound channels:', [...new Set(sinaPageCheck.blockedSources)].join(', '));

      // 4c. Verify navigating away from /7x24/ automatically unmutes the tab
      await swCdp.evaluate(`(async () => {
        await chrome.tabs.update(${swState.tabId}, { url: '${fixtureUrl}' });
      })()`);
      await sleep(1200);
      const afterLeave = await swCdp.evaluate(`(async () => {
        const tab = await chrome.tabs.get(${swState.tabId});
        const tabBadge = await chrome.action.getBadgeText({ tabId: tab.id });
        return { muted: Boolean(tab.mutedInfo && tab.mutedInfo.muted), url: tab.url, tabBadge };
      })()`);
      assert.equal(afterLeave.muted, false, 'Tab MUST automatically unmute after leaving finance.sina.com.cn/7x24/');
      assert.equal(afterLeave.tabBadge, '', 'Badge MUST stay empty after navigation');
      console.log('✅ Leaving Sina 7x24 automatically unmuted the tab cleanly');
    } finally {
      sinaCdp.close();
      swCdp.close();
    }

    console.log('\n🎉 ALL E2E BROWSER TESTS PASSED!');
  } finally {
    if (popupCdp) popupCdp.close();
    if (pageCdp) pageCdp.close();
    chromeProc.kill('SIGTERM');
    server.close();
    await sleep(200);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('❌ E2E test failed:', err);
  process.exit(1);
});
