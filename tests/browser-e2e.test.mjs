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

const WEIBO_FIXTURE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>微博 - 随时随地发现新鲜事 (测试仿真页面)</title>
  <style>
    body { font-family: sans-serif; margin: 0; padding: 16px; background: #f2f2f5; }
    .wbpro-scroller-item { margin-bottom: 10px; }
    article.woo-panel-main { background: #fff; border-radius: 10px; padding: 14px; min-height: 120px; }
    .card-wrap { background: #fff; border-radius: 10px; padding: 14px; margin-bottom: 10px; }
    .wbpro-side { background: #fff; border-radius: 10px; padding: 12px; margin-bottom: 10px; }
  </style>
</head>
<body>
  <nav role="navigation">
    <a href="/" title="首页">首页</a>
    <a href="/hot">推荐</a>
    <a href="/u/99887766"><img alt="profile" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" /></a>
  </nav>

  <main id="app">
    <div id="homeWrap">
      <!-- Standalone commercial feed banner -->
      <div id="wb-ad-home-banner">
        <div class="woo-picture-main">
          <img src="https://kadmimage.biz.weibo.com/banner-promo.jpg" alt="commercial" width="600" height="80" />
        </div>
      </div>

      <!-- Standalone TipsAd banner -->
      <div class="TipsAd_wrap_abc" id="wb-ad-tips">顶部商业推广横幅</div>

      <!-- New Weibo Vue 3 Virtual Scroller -->
      <div id="scroller" class="vue-recycle-scroller ready direction-vertical">
        <div class="vue-recycle-scroller__item-wrapper">
          <!-- 1. Normal Followed Post (Screenshot #2 reproduction: -江琪- with dropdown chevron and 专属 video ribbon) -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-normal-1">
              <article class="woo-panel-main" mid="5100000001" id="wb-normal-followed">
                <div class="Feed_body_abc">
                  <header>
                    <a href="/u/1301110787" usercard="1301110787" class="_name_123"><span>-江琪-</span></a>
                    <div class="head-info_info_123">
                      <a class="_time_123" href="/1301110787/NormalPost1">5小时前</a>
                      <span class="_source_123">来自 微博视频号</span>
                    </div>
                    <button class="woo-font--angleDown" aria-label="更多">⌄</button>
                  </header>
                  <div class="wbpro-feed-content">
                    <span>12月21日午评</span>
                    <div class="video-box"><span>专属</span><span>18:21</span></div>
                  </div>
                  <footer><span>转发</span><span>11</span><span>31</span></footer>
                </div>
              </article>
            </div>
          </div>

          <!-- 2. EXACT SCREENSHOT #1 REPRODUCTION: LadySweets / [荐读] / +关注 / × -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-jiandu">
              <article class="woo-panel-main" mid="5100000002" id="wb-ad-screenshot-jiandu">
                <div class="Feed_body_abc">
                  <header>
                    <div class="head-left">
                      <a href="/u/220001" usercard="220001" class="_name_123"><span>LadySweets</span></a>
                      <a href="https://huati.weibo.com/k/时光代理人" class="superText">时光代理人超话</a>
                    </div>
                    <div class="head-right">
                      <button type="button" class="follow-btn" id="jiandu-follow-btn">+关注</button>
                      <i class="_cross_1v5ao_55 woo-font woo-font--cross" id="jiandu-close-x" title="不感兴趣">×</i>
                    </div>
                    <div class="head-info_info_123">
                      <span class="head-info_tag_3iMJw">荐读</span>
                      <a class="_time_123" href="/220001/JianDuPost1">12-19 18:54</a>
                      <span class="_source_123">来自 微博仅供参考 已编辑</span>
                    </div>
                  </header>
                  <div class="wbpro-feed-content">又是竹马又是天降，制作组让我嗑的太香了 #时光代理人超话#</div>
                  <footer><span>2</span><span>10</span><span>95</span></footer>
                </div>
              </article>
            </div>
          </div>

          <!-- 3. Explicit data-adid metadata feed ad -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-data-ad">
              <article class="woo-panel-main" data-adid="ad_9991" mid="5100000003" id="wb-ad-metadata">
                <header><a href="/u/330001">品牌官方</a></header>
                <div class="wbpro-feed-content">限时优惠促销</div>
              </article>
            </div>
          </div>

          <!-- 4. Obfuscated image ad tag inside .wbpro-tag -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-img-tag">
              <article class="woo-panel-main" mid="5100000004" id="wb-ad-img-tag">
                <header>
                  <a href="/u/330002">某品牌</a>
                  <span class="wbpro-tag"><img src="data:image/png;base64,iVBORw0KGgo=" alt="" /></span>
                  <a class="_time_123" href="/330002/ImgAdPost">10分钟前</a>
                </header>
                <div class="wbpro-feed-content">图片混淆广告角标卡片</div>
              </article>
            </div>
          </div>

          <!-- 5. Top reason bar recommendation card ("为你推荐") -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-title-rec">
              <article class="woo-panel-main" mid="5100000005" id="wb-ad-title-rec">
                <div class="Title_tit_999">热门内容 · 为你推荐</div>
                <header>
                  <a href="/u/330003">陌生博主A</a>
                  <a class="_time_123" href="/330003/TitleRecPost">1小时前</a>
                </header>
                <div class="wbpro-feed-content">强行塞进关注流的推荐微博</div>
              </article>
            </div>
          </div>

          <!-- 6. Unbadged unfollowed injected recommendation in Following feed (+关注 + ×) -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-unfollowed">
              <article class="woo-panel-main" mid="5100000006" id="wb-ad-unfollowed-inject">
                <header>
                  <a href="/u/330004" usercard="330004">完全不想关注的账号</a>
                  <button type="button" class="woo-button-main">+关注</button>
                  <span class="_cross_abc">×</span>
                  <a class="_time_123" href="/330004/Unfollowed1">20分钟前</a>
                </header>
                <div class="wbpro-feed-content">没有贴“荐读”标签但在关注页硬塞的未关注内容</div>
              </article>
            </div>
          </div>

          <!-- 7. Obfuscated class name badge ("广告") in header (heuristic check) -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-obf-badge">
              <article class="woo-panel-main" mid="5100000007" id="wb-ad-obf-badge">
                <header>
                  <a href="/u/330005">混淆类名推广主</a>
                  <span class="_x9k2_11">广告</span>
                  <a class="_time_123" href="/330005/ObfAd1">30分钟前</a>
                </header>
                <div class="wbpro-feed-content">更换随机类名后依然能识别</div>
              </article>
            </div>
          </div>

          <!-- 8. Inline non-article "你可能感兴趣的人" card inside #scroller -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-inline-interest">
              <div class="woo-panel-main" id="wb-ad-inline-interest">
                <div>你可能感兴趣的人</div>
                <div><span>推荐大V</span><button>+关注</button></div>
              </div>
            </div>
          </div>

          <!-- 9. Normal Followed Post mentioning "广告", "荐读", "推荐" in body & comments (MUST NOT be hidden!) -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-normal-mentions">
              <article class="woo-panel-main" mid="5100000009" id="wb-normal-mentions">
                <header>
                  <a href="/u/440001" usercard="440001" class="_name_123"><span>老朋友</span></a>
                  <a class="_time_123" href="/440001/NormalMentions">1小时前</a>
                </header>
                <div class="wbpro-feed-content">
                  微博现在的<span>荐读</span>和<span>广告</span>和<span>推荐</span>也太多了吧，烦死了！
                </div>
                <div class="wbpro-list">
                  <div class="item1"><div class="con1"><div class="text"><span>广告</span></div></div></div>
                </div>
              </article>
            </div>
          </div>

          <!-- 10. Normal Followed Post whose author nickname is literally "荐读" (MUST NOT be hidden!) -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-normal-author">
              <article class="woo-panel-main" mid="5100000010" id="wb-normal-author-jiandu">
                <header>
                  <a href="/u/440002" usercard="440002" class="_name_123"><span>荐读</span></a>
                  <a class="_time_123" href="/440002/NormalAuthor">2小时前</a>
                </header>
                <div class="wbpro-feed-content">关注的一个昵称就叫“荐读”的书评博主</div>
              </article>
            </div>
          </div>

          <!-- 11. Normal Followed Post reposting an unfollowed user's post (MUST NOT be hidden!) -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-normal-repost">
              <article class="woo-panel-main" mid="5100000011" id="wb-normal-repost">
                <header>
                  <a href="/u/440003" usercard="440003" class="_name_123"><span>关注的好友</span></a>
                  <a class="_time_123" href="/440003/NormalRepost">3小时前</a>
                </header>
                <div class="wbpro-feed-content">转发收藏一下</div>
                <div class="wbpro-feed-reText retweet">
                  <a href="/u/550001">@原作者</a>
                  <button>+关注</button>
                  <span>这是原微博内容，提到荐读和广告</span>
                </div>
              </article>
            </div>
          </div>

          <!-- 12. Normal Followed Post with v-show="false" hidden +关注, sibling VideoTitle card, read-card class, & embedded data-ad -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-normal-edge">
              <article class="woo-panel-main read-card" mid="5100000012" id="wb-normal-edge">
                <header>
                  <a href="/u/440004" usercard="440004" class="_name_123"><span>财经博主</span></a>
                  <button type="button" style="display: none">+关注</button>
                  <a class="_time_123" href="/440004/NormalEdge">4小时前</a>
                  <a href="https://finance.qq.com/a/20261221">腾讯财经原文</a>
                </header>
                <div class="wbpro-feed-content">
                  正常分析文章
                  <div data-ad="embedded-1" id="wb-embedded-ad-inside-normal">正文内嵌推广卡片</div>
                </div>
                <!-- Sibling video/media card below .wbpro-feed-content (MUST NOT hide parent post!) -->
                <div class="VideoCard_wrap_99">
                  <div class="VideoTitle_abc">为你推荐的2026年度书单</div>
                  <span class="Video_tag_1">推荐</span>
                </div>
              </article>
            </div>
          </div>

          <!-- 13. Wrapped virtual scroller item (.wbpro-scroller-item > div > article) MUST still collapse to 1px -->
          <div class="vue-recycle-scroller__item-view">
            <div class="wbpro-scroller-item" id="wb-slot-wrapped-ad">
              <div class="Feed_wrap_outer">
                <article class="woo-panel-main" mid="5100000013" id="wb-ad-wrapped">
                  <header>
                    <a href="/u/330099">嵌套包装广告主</a>
                    <span class="head-info_tag_wrap">荐读</span>
                  </header>
                  <div class="wbpro-feed-content">多层包装内的荐读卡片</div>
                </article>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Search page (s.weibo.com) cards -->
      <div id="pl_feed_main">
        <div class="card-wrap" action-type="feed_list_item" mid="5200000001" id="wb-search-ad">
          <div class="card-feed">
            <div class="content">
              <div class="info"><a class="name">搜索广告主</a><span class="wbpro-tag">推广</span></div>
              <p node-type="feed_list_content">搜索结果页广告</p>
            </div>
          </div>
        </div>
        <div class="card-wrap" action-type="feed_list_item" mid="5200000002" id="wb-search-normal">
          <div class="card-feed">
            <div class="content">
              <div class="info"><a class="name">正常搜索博主</a><button action-type="userFollow">+关注</button></div>
              <p node-type="feed_list_content">正常搜索结果，聊了聊广告行业</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Sidebar: Interested people + Hot Search (1 organic + 1 promoted) -->
    <aside id="__sidebar">
      <div class="wbpro-side" id="wb-aside-interested">
        <div class="wbpro-side-tit">你可能感兴趣的人</div>
        <div><a href="/u/770001">推荐账号</a><button>+关注</button></div>
      </div>
      <div class="wbpro-side hotBand" id="wb-aside-hotband">
        <div class="wbpro-side-tit">微博热搜</div>
        <div class="wbpro-side-panel" id="wb-hot-organic"><span class="rank">1</span><span>正常热门新闻</span></div>
        <div class="wbpro-side-panel" id="wb-hot-promoted"><span class="rank">•</span><span>品牌推广热搜</span><span class="wbpro-tag">荐</span></div>
      </div>
    </aside>

    <!-- Report dialog containing "广告" option (MUST NEVER be hidden!) -->
    <div role="dialog" class="woo-dialog-main" id="wb-normal-report-dialog">
      <article>
        <header><span>举报原因</span></header>
        <label><input type="radio" name="wb_reason" value="ad" /><span>广告</span></label>
      </article>
    </div>
  </main>
</body>
</html>`;

const BILIBILI_FIXTURE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>哔哩哔哩 (゜-゜)つロ 干杯~-bilibili (测试仿真页面)</title>
  <style>
    body { font-family: sans-serif; margin: 0; padding: 16px; background: #fff; }
    .container.is-version8 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; max-width: 1080px; }
    .feed-card { background: #f6f7f8; border-radius: 8px; padding: 10px; min-height: 180px; position: relative; }
    .bili-video-card__info--no-interest { display: none; cursor: pointer; }
    .bili-video-card__info--popover { position: fixed; right: 20px; top: 20px; background: #fff; border: 1px solid #ddd; padding: 8px; z-index: 99; }
    .ad-report, .video-card-ad-small, .slide-ad-exp, .palette-button-adcard { min-height: 60px; background: #ffe4e6; margin: 8px 0; }
  </style>
</head>
<body>
  <!-- Bilibili's exact isAdBlockExtensionExist bait probe (MUST NEVER get display:none!) -->
  <div id="bili-adblock-bait" style="position:absolute;left:-9999px;">
    <a id="bili-bait-cm-link" href="//cm.bilibili.com/cm/api/fees/pc/bait">bait</a>
  </div>

  <main id="i_cecream">
    <div class="container is-version8" id="bili-feed-grid">
      <!-- 1. Normal Video Card (MUST stay visible!) -->
      <div class="feed-card" id="bili-normal-1">
        <div class="bili-feed-card">
          <div class="bili-video-card is-rcmd enable-no-interest">
            <div class="bili-video-card__wrap">
              <div class="bili-video-card__no-interest" style="display: none;"><span>不感兴趣</span></div>
              <a class="bili-video-card__image--link" href="https://www.bilibili.com/video/BV1Normal001" data-mod="tianma.1-1-1">
                <div class="bili-video-card__image">
                  <div class="bili-video-card__mask">
                    <div class="bili-video-card__stats">
                      <div class="bili-video-card__stats--left">
                        <span class="bili-video-card__stats--item"><svg class="bili-video-card__stats--icon"></svg><span class="bili-video-card__stats--text">95.8万</span></span>
                      </div>
                      <span class="bili-video-card__stats__duration">11:59</span>
                    </div>
                  </div>
                </div>
              </a>
              <div class="bili-video-card__info">
                <div class="bili-video-card__info--right">
                  <div class="bili-video-card__info--no-interest" style="display:none;">⋮</div>
                  <h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1Normal001">正常硬核科普视频</a></h3>
                  <div class="bili-video-card__info--bottom">
                    <div class="bili-video-card__info--icon-text">已关注</div>
                    <a class="bili-video-card__info--owner" href="//space.bilibili.com/10001"><span class="bili-video-card__info--author">科普UP主</span></a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Homepage Grid Standard Ad Card ("广告" in cover stats + cm.bilibili.com + data-mod="extension" + ... menu) -->
      <div class="feed-card" id="bili-ad-grid-standard">
        <div class="bili-feed-card">
          <div class="bili-video-card is-rcmd enable-no-interest" data-mock-ad-panel="1">
            <div class="bili-video-card__wrap">
              <div class="bili-video-card__no-interest" style="display: none;"><span>不感兴趣</span></div>
              <a class="bili-video-card__image--link" id="bili-ad-std-cover-link" href="https://cm.bilibili.com/cm/api/fees/pc?id=101" data-mod="extension">
                <div class="bili-video-card__image">
                  <div class="bili-video-card__mask">
                    <div class="bili-video-card__stats">
                      <div class="bili-video-card__stats--left"></div>
                      <span class="bili-video-card__stats--text">广告</span>
                    </div>
                  </div>
                </div>
              </a>
              <div class="bili-video-card__info">
                <div class="bili-video-card__info--right">
                  <div class="bili-video-card__info--no-interest" id="bili-ad-std-dots" style="display:none;">⋮</div>
                  <h3 class="bili-video-card__info--tit"><a href="https://cm.bilibili.com/cm/api/fees/pc?id=101" data-mod="extension">某手机限时大促广告</a></h3>
                  <div class="bili-video-card__info--bottom">
                    <div class="bili-video-card__info--rcmd-text">广告</div>
                    <a class="bili-video-card__info--owner disable-hover" href="https://cm.bilibili.com/cm/api/fees/pc?id=101"><span class="bili-video-card__info--author">品牌官方</span></a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Creative Ad Card (card_type=82: real BV video link + rocket direct-child stats--icon + orange rcmd-text "创作推广") -->
      <div class="feed-card" id="bili-ad-grid-creative">
        <div class="bili-feed-card">
          <div class="bili-video-card is-rcmd enable-no-interest" data-mock-ad-panel="1">
            <div class="bili-video-card__wrap">
              <div class="bili-video-card__no-interest" style="display: none;"><span>不感兴趣</span></div>
              <a class="bili-video-card__image--link" href="https://www.bilibili.com/video/BV1CreativeAd82" data-mod="extension">
                <div class="bili-video-card__image">
                  <div class="bili-video-card__mask">
                    <div class="bili-video-card__stats">
                      <div class="bili-video-card__stats--left">
                        <span class="bili-video-card__stats--item"><span class="bili-video-card__stats--text">12.3万</span></span>
                      </div>
                      <svg class="bili-video-card__stats--icon" data-icon="homeicon/rocket_flat/1"></svg>
                    </div>
                  </div>
                </div>
              </a>
              <div class="bili-video-card__info">
                <div class="bili-video-card__info--right">
                  <div class="bili-video-card__info--no-interest" id="bili-ad-creative-dots" style="display:none;">⋮</div>
                  <h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1CreativeAd82" data-mod="extension">火箭起飞创作推广视频</a></h3>
                  <div class="bili-video-card__info--bottom">
                    <div class="bili-video-card__info--rcmd-text">创作推广</div>
                    <a class="bili-video-card__info--owner" href="//space.bilibili.com/20002"><span class="bili-video-card__info--author">推广UP主</span></a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 4. Game / MiniProgram Ad Card (div.bili-video-card__image--link + "广告" + 去小程序) -->
      <div class="feed-card" id="bili-ad-grid-game">
        <div class="bili-feed-card">
          <div class="bili-video-card is-rcmd enable-no-interest">
            <div class="bili-video-card__wrap">
              <div class="bili-video-card__image--link">
                <div class="bili-video-card__image">
                  <div class="bili-video-card__mask">
                    <div class="bili-video-card__stats">
                      <div class="bili-video-card__stats--left"></div>
                      <span class="bili-video-card__stats--text">广告</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="bili-video-card__info">
                <div class="bili-video-card__info--right">
                  <h3 class="bili-video-card__info--tit"><a>点开即玩小游戏推广</a></h3>
                  <div class="bili-video-card__info--bottom">
                    <div class="bili-video-card__info--owner disable-hover"><span class="bili-video-card__info--author">去小程序</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 5. Legacy .bili-video-card__info--ad class ad card -->
      <div class="feed-card" id="bili-ad-grid-legacy">
        <div class="bili-video-card">
          <div class="bili-video-card__info">
            <h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1LegacyAd">旧版类名广告</a></h3>
            <div class="bili-video-card__info--bottom">
              <span class="bili-video-card__info--ad">广告</span>
              <a class="bili-video-card__info--owner"><span class="bili-video-card__info--author">旧版广告主</span></a>
            </div>
          </div>
        </div>
      </div>

      <!-- 6. Heuristic obfuscated "商业推广" badge in bottom bar -->
      <div class="feed-card" id="bili-ad-grid-heuristic">
        <div class="bili-video-card">
          <div class="bili-video-card__info">
            <h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1ObfAd">混淆类名推广视频</a></h3>
            <div class="bili-video-card__info--bottom">
              <span class="x-obf-badge">商业推广</span>
              <a class="bili-video-card__info--owner"><span class="bili-video-card__info--author">神秘金主</span></a>
            </div>
          </div>
        </div>
      </div>

      <!-- 7. Normal Video literally titled "广告" & mentioning "创作推广" (MUST NOT be hidden!) -->
      <div class="feed-card" id="bili-normal-title-ad">
        <div class="bili-feed-card">
          <div class="bili-video-card is-rcmd">
            <div class="bili-video-card__wrap">
              <a class="bili-video-card__image--link" href="https://www.bilibili.com/video/BV1NormalTitleAd" data-mod="tianma.1-1-2">
                <div class="bili-video-card__mask">
                  <div class="bili-video-card__stats">
                    <div class="bili-video-card__stats--left">
                      <span class="bili-video-card__stats--item"><span class="bili-video-card__stats--text">8.1万</span></span>
                    </div>
                    <span class="bili-video-card__stats__duration">08:42</span>
                  </div>
                </div>
              </a>
              <div class="bili-video-card__info">
                <h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1NormalTitleAd">广告</a></h3>
                <div class="bili-video-card__info--bottom">
                  <a class="bili-video-card__info--owner" href="//space.bilibili.com/10002"><span class="bili-video-card__info--author">广告</span></a>
                  <a href="https://finance.qq.com/a/123">参考资料</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Video detail page sidebar & floating ad slots -->
    <aside id="bili-right-sidebar">
      <div class="ad-report video-card-ad-small" id="bili-ad-detail-sidebar">播放页右侧推荐广告</div>
      <div class="slide-ad-exp" id="bili-ad-detail-slide">播放页轮播广告</div>
      <div class="vcd" id="bili-ad-vcd"><a href="https://cm.bilibili.com/vcd">商业横幅</a></div>
      <div class="vcd" id="bili-normal-vcd"><a href="https://www.bilibili.com/blackboard/activity.html">普通非广告板块</a></div>
      <div class="palette-button-adcard" id="bili-ad-palette">首页右下角悬浮广告挂件</div>
    </aside>

    <!-- Dynamic feed (t.bilibili.com) items -->
    <section id="bili-dyn-list">
      <div class="bili-dyn-item" id="bili-ad-dyn">
        <div class="bili-dyn-item__author">商业账号</div>
        <span class="bili-dyn-item__tag">广告</span>
        <div class="bili-dyn-content">动态流推广内容</div>
      </div>
      <div class="bili-dyn-item" id="bili-normal-dyn">
        <div class="bili-dyn-item__author">关注UP主</div>
        <span class="head-tag">原创</span>
        <div class="bili-dyn-content">今天吐槽一下网页上的<span>广告</span>真烦</div>
      </div>
    </section>

    <!-- Operator / game sidebar card whose title is literally "广告" (MUST NOT be hidden!) -->
    <div class="video-page-operator-card-small" id="bili-normal-operator-card">
      <div class="info">
        <p class="title">广告</p>
        <div class="upname">广告</div>
      </div>
    </div>

    <!-- Report modal containing "广告" (MUST NEVER be hidden!) -->
    <div role="dialog" id="bili-normal-dialog">
      <div class="bili-video-card"><span>广告</span><input type="radio" name="b_reason" /></div>
    </div>
  </main>

  <script>
    // Simulate Bilibili's EXACT Vue 3 hover-to-open VPopover flow on [data-mock-ad-panel="1"] cards
    window.__biliMockStats = {
      adLinksClicked: 0,
      complaintClicked: 0,
      dislikedCards: [],
    };
    document.getElementById('bili-ad-std-cover-link').addEventListener('click', (e) => {
      e.preventDefault();
      window.__biliMockStats.adLinksClicked += 1;
    });

    for (const card of document.querySelectorAll('.bili-video-card[data-mock-ad-panel="1"]')) {
      const wrap = card.querySelector('.bili-video-card__wrap');
      const dots = card.querySelector('.bili-video-card__info--no-interest');
      const mask = card.querySelector('.bili-video-card__no-interest');
      const infoBox = card.querySelector('.bili-video-card__info');
      const feedId = card.closest('.feed-card').id;
      let activePopover = null;

      wrap.addEventListener('mouseenter', () => {
        dots.style.display = 'flex';
      });
      wrap.addEventListener('mouseleave', () => {
        if (!activePopover) dots.style.display = 'none';
      });
      dots.addEventListener('mouseenter', () => {
        if (activePopover) return;
        dots.classList.add('active');
        const pop = document.createElement('div');
        pop.className = 'vui_popover-content bili-video-card__info--popover';
        pop.innerHTML = \`
          <div class="bili-video-card__info--no-interest-panel bili-video-card__info--no-interest-panel--ad">
            <div class="bili-video-card__info--no-interest-panel--ad--item">
              <div class="tips">不想看该内容 <span>选择理由</span></div>
              <div class="btn-wrapper">
                <button type="button" class="btn">内容质量差</button>
                <button type="button" class="btn">不想看该内容</button>
              </div>
            </div>
            <div class="bili-video-card__info--no-interest-panel--ad--item option-style">
              <div class="option"><div class="option__content">投诉该广告</div></div>
            </div>
          </div>
        \`;
        for (const btn of pop.querySelectorAll('.btn-wrapper .btn')) {
          btn.addEventListener('click', () => {
            window.__biliMockStats.dislikedCards.push({ feedId, reason: btn.textContent.trim() });
            mask.style.display = 'block';
            // Match real Bilibili Vue template: v-show="!isNoInterest" hides .bili-video-card__info!
            if (infoBox) infoBox.style.display = 'none';
            dots.classList.remove('active');
            pop.remove();
            activePopover = null;
          });
        }
        pop.querySelector('.option').addEventListener('click', () => {
          window.__biliMockStats.complaintClicked += 1;
        });
        document.body.appendChild(pop);
        activePopover = pop;
      });
    }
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

  // Start local fixture server serving Tieba, Weibo, and Bilibili fixtures
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url && req.url.startsWith('/weibo-fixture')) {
      res.end(WEIBO_FIXTURE_HTML);
      return;
    }
    if (req.url && req.url.startsWith('/bilibili-fixture')) {
      res.end(BILIBILI_FIXTURE_HTML);
      return;
    }
    res.end(TIEBA_FIXTURE_HTML);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const fixturePort = server.address().port;
  const fixtureUrl = `http://127.0.0.1:${fixturePort}/f?kw=cs%E8%B5%9B%E4%BA%8B`;
  const weiboFixtureUrl = `http://127.0.0.1:${fixturePort}/weibo-fixture`;
  const bilibiliFixtureUrl = `http://127.0.0.1:${fixturePort}/bilibili-fixture`;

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

    // 2. Open Michael's simplified popup.html directly in a tab and verify compact minimal UI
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
      const moduleNames = Array.from(document.querySelectorAll('.module-name')).map(e => e.textContent.trim());
      const moduleStates = Array.from(document.querySelectorAll('.module-state')).map(e => e.textContent.trim());
      const moduleSwitches = document.querySelectorAll('.module-row input[type="checkbox"]').length;
      const hasLegacyOptionDrawers = document.querySelectorAll('.options-toggle-btn, .module-desc, #activity-list').length > 0;
      const appHeight = Math.round(document.querySelector('.app')?.getBoundingClientRect().height || 0);
      return { title, masterChecked, moduleNames, moduleStates, moduleSwitches, hasLegacyOptionDrawers, appHeight };
    })()`);

    assert.equal(popupCheck.title, 'Michael');
    assert.equal(popupCheck.masterChecked, true);
    assert.deepEqual(popupCheck.moduleNames, [
      '贴吧去广告',
      '新浪7x24静音',
      '微博去广告',
      'B站去广告',
    ]);
    assert.deepEqual(popupCheck.moduleStates, ['已启用', '已启用', '已启用', '已启用']);
    assert.equal(popupCheck.moduleSwitches, 4);
    assert.equal(popupCheck.hasLegacyOptionDrawers, false, 'Simplified popup must have no option drawers, descriptions, or activity list');
    assert.ok(popupCheck.appHeight > 120 && popupCheck.appHeight < 340, `Popup should stay compact, got ${popupCheck.appHeight}px`);
    console.log(`✅ Simplified Popup UI rendered cleanly (${popupCheck.appHeight}px tall, 4 compact module rows)`);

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

    // 4. Test Weibo Inline Ad & Recommendation Cleaner (weibo-ad-cleaner) in real browser
    const weiboTarget = await fetch(
      `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(weiboFixtureUrl)}`,
      { method: 'PUT' }
    ).then((r) => r.json());

    const weiboCdp = new CDPClient(weiboTarget.webSocketDebuggerUrl);
    try {
      await weiboCdp.send('Runtime.enable');
      await sleep(300);

      for (const rel of [
        'core/modules-meta.js',
        'core/storage.js',
        'core/content-runtime.js',
        'modules/weibo-ad-cleaner/index.js',
      ]) {
        const code = fs.readFileSync(path.join(EXT_ROOT, rel), 'utf8');
        await weiboCdp.evaluate(code);
      }

      // 4a. Following feed ('https://weibo.com/'): verify all ads/荐读/unfollowed-injections hidden,
      //     DynamicScroller 1px collapse works, and ZERO normal posts/dialogs touched!
      const weiboHideRes = await weiboCdp.evaluate(`(() => {
        const cleaner = globalThis.MichaelExt.WeiboAdCleaner.createWeiboAdCleaner({
          moduleId: 'weibo-ad-cleaner',
          log: () => {},
          reportStats: () => {},
        });
        globalThis.__michaelWeiboCleaner = cleaner;
        cleaner.start({
          mode: 'hide',
          cleanFeedInlineAds: true,
          cleanFeedRecommendations: true,
          cleanUnfollowedInFollowingFeed: true,
          cleanAsideAndPromotedHot: true,
          enableHeuristics: true,
          debugLog: false,
        });
        // Run scan explicitly with simulated Following feed URL https://weibo.com/
        cleaner.scan('manual', 'https://weibo.com/');

        const isHidden = (id) => {
          const el = document.getElementById(id);
          if (!el) return true;
          const style = getComputedStyle(el);
          return style.display === 'none' || el.getBoundingClientRect().height === 0;
        };

        return {
          // Ads & recommendations MUST be hidden
          homeBanner: isHidden('wb-ad-home-banner'),
          tipsAd: isHidden('wb-ad-tips'),
          screenshotJiandu: isHidden('wb-ad-screenshot-jiandu'),
          metadataAd: isHidden('wb-ad-metadata'),
          imgTagAd: isHidden('wb-ad-img-tag'),
          titleRec: isHidden('wb-ad-title-rec'),
          unfollowedInject: isHidden('wb-ad-unfollowed-inject'),
          obfBadgeAd: isHidden('wb-ad-obf-badge'),
          inlineInterest: isHidden('wb-ad-inline-interest'),
          searchAd: isHidden('wb-search-ad'),
          asideInterested: isHidden('wb-aside-interested'),
          hotPromoted: isHidden('wb-hot-promoted'),
          // DynamicScroller 1px collapse verification (measurable > 0px, no 120px+ blank gap!)
          jianduSlotHeight: Math.round(document.getElementById('wb-slot-jiandu').getBoundingClientRect().height),
          wrappedAdSlotHeight: Math.round(document.getElementById('wb-slot-wrapped-ad').getBoundingClientRect().height),
          normalSlotHeight: Math.round(document.getElementById('wb-slot-normal-1').getBoundingClientRect().height),
          normalEdgeSlotHeight: Math.round(document.getElementById('wb-slot-normal-edge').getBoundingClientRect().height),
          embeddedAdHidden: isHidden('wb-embedded-ad-inside-normal'),
          wrappedAdHidden: isHidden('wb-ad-wrapped'),
          // Normal posts, organic hot search & dialogs MUST stay visible
          normalFollowed: isHidden('wb-normal-followed'),
          normalMentions: isHidden('wb-normal-mentions'),
          normalAuthorJiandu: isHidden('wb-normal-author-jiandu'),
          normalRepost: isHidden('wb-normal-repost'),
          normalEdge: isHidden('wb-normal-edge'),
          hotOrganic: isHidden('wb-hot-organic'),
          normalReportDialog: isHidden('wb-normal-report-dialog'),
          stats: cleaner.getStats(),
        };
      })()`);

      assert.equal(weiboHideRes.homeBanner, true, 'Weibo commercial home banner must be hidden');
      assert.equal(weiboHideRes.tipsAd, true, 'Weibo TipsAd must be hidden');
      assert.equal(weiboHideRes.screenshotJiandu, true, 'Screenshot LadySweets [荐读] card must be hidden');
      assert.equal(weiboHideRes.metadataAd, true, 'Weibo data-adid card must be hidden');
      assert.equal(weiboHideRes.imgTagAd, true, 'Weibo image-obfuscated .wbpro-tag ad must be hidden');
      assert.equal(weiboHideRes.titleRec, true, 'Weibo top reason bar "为你推荐" card must be hidden');
      assert.equal(weiboHideRes.unfollowedInject, true, 'Unfollowed +关注 card in Following feed must be hidden');
      assert.equal(weiboHideRes.obfBadgeAd, true, 'Obfuscated header "广告" badge card must be hidden');
      assert.equal(weiboHideRes.inlineInterest, true, 'Inline "你可能感兴趣的人" scroller card must be hidden');
      assert.equal(weiboHideRes.searchAd, true, 's.weibo.com search ad card must be hidden');
      assert.equal(weiboHideRes.asideInterested, true, 'Sidebar "你可能感兴趣的人" card must be hidden');
      assert.equal(weiboHideRes.hotPromoted, true, 'Promoted Hot Search row must be hidden');
      assert.equal(weiboHideRes.wrappedAdHidden, true, 'Wrapped [荐读] article must be hidden');
      assert.equal(weiboHideRes.embeddedAdHidden, true, 'Embedded data-ad inside normal post must be hidden');

      // DynamicScroller 1px collapse check (including wrapped article AND ensuring embedded ad does not collapse normal slot)
      assert.equal(weiboHideRes.jianduSlotHeight, 1, 'Hidden virtual scroller item must collapse to exactly 1px');
      assert.equal(weiboHideRes.wrappedAdSlotHeight, 1, 'Wrapped hidden virtual scroller item must collapse to 1px');
      assert.ok(weiboHideRes.normalSlotHeight >= 100, 'Normal post virtual scroller item must retain full height');
      assert.ok(weiboHideRes.normalEdgeSlotHeight >= 100, 'Normal post with embedded ad must NOT collapse its scroller slot');

      // Zero false positives
      assert.equal(weiboHideRes.normalFollowed, false, 'Normal followed post (-江琪- with 专属) must stay visible');
      assert.equal(weiboHideRes.normalMentions, false, 'Normal post mentioning 荐读/广告/推荐 must stay visible');
      assert.equal(weiboHideRes.normalAuthorJiandu, false, 'Normal post by user named "荐读" must stay visible');
      assert.equal(weiboHideRes.normalRepost, false, 'Normal followed post reposting unfollowed user must stay visible');
      assert.equal(weiboHideRes.normalEdge, false, 'Normal post with v-show hidden +关注, finance.qq.com link, read-card class, & sibling VideoTitle must stay visible');
      assert.equal(weiboHideRes.hotOrganic, false, 'Organic numbered Hot Search item must stay visible');
      assert.equal(weiboHideRes.normalReportDialog, false, 'Report modal with "广告" option must stay visible');
      console.log('✅ Weibo hide mode: all 14 ad/recommendation/embedded cases hidden, 1px collapse & edge-case zero false positives verified');

      // 4b. Non-following page protection (/hot, s.weibo.com, detail page, guest home)
      const weiboContextRes = await weiboCdp.evaluate(`(() => {
        const cleaner = globalThis.__michaelWeiboCleaner;
        const isHidden = (id) => getComputedStyle(document.getElementById(id)).display === 'none';

        cleaner.scan('manual', 'https://weibo.com/hot');
        const onHotUnfollowedVisible = !isHidden('wb-ad-unfollowed-inject');
        const onHotJianduHidden = isHidden('wb-ad-screenshot-jiandu');
        const onHotSearchNormalVisible = !isHidden('wb-search-normal');

        cleaner.scan('manual', 'https://s.weibo.com/weibo?q=test');
        const onSearchNormalVisible = !isHidden('wb-search-normal');
        const onSearchAdHidden = isHidden('wb-search-ad');

        const detailArticle = document.createElement('article');
        detailArticle.id = 'wb-detail-primary';
        detailArticle.innerHTML = '<header><a href="/u/888001">某博主</a><button>+关注</button></header><div class="wbpro-feed-content">单条详情页主微博</div>';
        document.getElementById('app').prepend(detailArticle);
        cleaner.scan('manual', 'https://weibo.com/888001/AbCdEf123');
        const onDetailPrimaryVisible = !isHidden('wb-detail-primary');
        detailArticle.remove();

        const nav = document.querySelector('nav');
        const savedNavHtml = nav.innerHTML;
        nav.innerHTML = '<a href="/">首页</a><a href="https://passport.weibo.com/login">登录</a>';
        const guestCheck = globalThis.MichaelExt.WeiboAdCleaner.isVerifiedFollowingFeed(
          document,
          'https://weibo.com/',
          [document.getElementById('wb-ad-unfollowed-inject')]
        );
        nav.innerHTML = savedNavHtml;

        cleaner.scan('manual', 'https://weibo.com/mygroups?gid=1100099887766');
        const onMyGroupsUnfollowedHidden = isHidden('wb-ad-unfollowed-inject');

        return {
          onHotUnfollowedVisible,
          onHotJianduHidden,
          onHotSearchNormalVisible,
          onSearchNormalVisible,
          onSearchAdHidden,
          onDetailPrimaryVisible,
          guestFollowingVerified: guestCheck,
          onMyGroupsUnfollowedHidden,
        };
      })()`);

      assert.equal(weiboContextRes.onHotUnfollowedVisible, true, 'Unfollowed card without ad/rec tag must stay visible on /hot');
      assert.equal(weiboContextRes.onHotJianduHidden, true, '[荐读] card must still be hidden on /hot');
      assert.equal(weiboContextRes.onSearchNormalVisible, true, 'Normal unfollowed search result must stay visible on s.weibo.com');
      assert.equal(weiboContextRes.onSearchAdHidden, true, 'Promoted search card must be hidden on s.weibo.com');
      assert.equal(weiboContextRes.onDetailPrimaryVisible, true, 'Primary article on detail page must NEVER be hidden');
      assert.equal(weiboContextRes.guestFollowingVerified, false, 'Logged-out guest homepage must not be treated as Following feed');
      assert.equal(weiboContextRes.onMyGroupsUnfollowedHidden, true, 'Unfollowed card must be hidden on /mygroups');
      console.log('✅ Weibo route scoping: /hot, s.weibo.com, detail page, guest home, and /mygroups behave accurately');

      // 4c. Automatic MutationObserver test: dynamically scrolled-in [荐读] card hides automatically
      //     AND in-place vue-recycle-scroller DOM recycling unhides normal posts automatically!
      const recycleRes = await weiboCdp.evaluate(`(async () => {
        // 1) Append a brand-new dynamically scrolled-in [荐读] card without manual scan()
        const dynWrap = document.createElement('div');
        dynWrap.className = 'vue-recycle-scroller__item-view';
        dynWrap.innerHTML = \`
          <div class="wbpro-scroller-item" id="wb-slot-dynamic-rec">
            <article class="woo-panel-main" mid="5188888888" id="wb-ad-dynamic-rec">
              <header>
                <a href="/u/660001">动态推荐账号</a>
                <span class="head-info_tag_xyz">荐读</span>
              </header>
              <div class="wbpro-feed-content">无限滚动新加载出的荐读推广</div>
            </article>
          </div>
        \`;
        document.querySelector('#scroller .vue-recycle-scroller__item-wrapper').appendChild(dynWrap);
        await new Promise((r) => setTimeout(r, 120));
        const dynamicRecAutoHidden = getComputedStyle(document.getElementById('wb-ad-dynamic-rec')).display === 'none';

        // 2) Simulate Vue recycling that exact <article> node into a normal followed post (no manual scan!)
        const slot = document.getElementById('wb-ad-dynamic-rec');
        slot.setAttribute('mid', '5199999991');
        slot.innerHTML = \`
          <div class="Feed_body_abc">
            <header>
              <a href="/u/440099" usercard="440099" class="_name_123"><span>复用后的关注好友</span></a>
              <a class="_time_123" href="/440099/RecycledNormal">刚刚</a>
            </header>
            <div class="wbpro-feed-content">虚拟列表复用此节点后的正常关注微博</div>
          </div>
        \`;
        await new Promise((r) => setTimeout(r, 120));
        const visibleAfterRecycleToNormal = getComputedStyle(slot).display !== 'none';
        const slotHeightRestored = document.getElementById('wb-slot-dynamic-rec').getBoundingClientRect().height >= 100;

        // 3) Recycle the same DOM node back into a [荐读] ad (no manual scan!)
        slot.setAttribute('mid', '5199999992');
        slot.innerHTML = \`
          <div class="Feed_body_abc">
            <header>
              <a href="/u/660002">新荐读账号</a>
              <span class="head-info_tag_xyz">荐读</span>
            </header>
            <div class="wbpro-feed-content">再次复用为荐读卡片</div>
          </div>
        \`;
        await new Promise((r) => setTimeout(r, 120));
        const hiddenAfterRecycleToAd = getComputedStyle(slot).display === 'none';

        dynWrap.remove();
        return {
          dynamicRecAutoHidden,
          visibleAfterRecycleToNormal,
          slotHeightRestored,
          hiddenAfterRecycleToAd,
        };
      })()`);

      assert.equal(recycleRes.dynamicRecAutoHidden, true, 'Dynamically scrolled-in [荐读] card MUST hide automatically via MutationObserver');
      assert.equal(recycleRes.visibleAfterRecycleToNormal, true, 'Recycled <article> displaying a normal post MUST become visible automatically');
      assert.equal(recycleRes.slotHeightRestored, true, 'Recycled .wbpro-scroller-item MUST restore full height');
      assert.equal(recycleRes.hiddenAfterRecycleToAd, true, 'Recycled <article> displaying a [荐读] card MUST hide again automatically');
      console.log('✅ Weibo MutationObserver & vue-recycle-scroller recycling: auto-hides new ads and auto-restores recycled normal posts');

      // 4d. Reversible stop() test
      const weiboStopRes = await weiboCdp.evaluate(`(() => {
        globalThis.__michaelWeiboCleaner.stop();
        return {
          styleGone: !document.getElementById('michael-weibo-ad-style'),
          jianduRestored: getComputedStyle(document.getElementById('wb-ad-screenshot-jiandu')).display !== 'none',
        };
      })()`);
      assert.equal(weiboStopRes.styleGone, true, 'Weibo style tag must be removed on stop()');
      assert.equal(weiboStopRes.jianduRestored, true, 'Hidden Weibo cards must restore on stop()');
      console.log('✅ Weibo reversible stop(): style removed and cards restored cleanly');

      // 4e. click_and_hide mode safety test: clicks ×, NEVER clicks +关注, confirms "不感兴趣" popover, hides fallback
      const weiboClickRes = await weiboCdp.evaluate(`(async () => {
        let followClicked = 0;
        let closeClicked = 0;
        let feedbackClicked = 0;

        document.getElementById('jiandu-follow-btn').addEventListener('click', () => {
          followClicked += 1;
        });
        document.getElementById('jiandu-close-x').addEventListener('click', () => {
          closeClicked += 1;
          const pop = document.createElement('div');
          pop.className = 'woo-pop-main';
          const opt = document.createElement('button');
          opt.textContent = '不感兴趣';
          opt.addEventListener('click', () => {
            feedbackClicked += 1;
            pop.remove();
            document.getElementById('wb-ad-screenshot-jiandu')?.remove();
          });
          pop.appendChild(opt);
          document.body.appendChild(pop);
        });

        globalThis.__michaelWeiboCleaner.start({
          mode: 'click_and_hide',
          cleanFeedInlineAds: true,
          cleanFeedRecommendations: true,
          cleanUnfollowedInFollowingFeed: true,
          cleanAsideAndPromotedHot: true,
          enableHeuristics: true,
          debugLog: false,
        });
        globalThis.__michaelWeiboCleaner.scan('manual', 'https://weibo.com/');

        await new Promise((r) => setTimeout(r, 280));
        return {
          followClicked,
          closeClicked,
          feedbackClicked,
          jianduRemoved: !document.getElementById('wb-ad-screenshot-jiandu'),
          metadataFallbackHidden: getComputedStyle(document.getElementById('wb-ad-metadata')).display === 'none',
        };
      })()`);

      assert.equal(weiboClickRes.followClicked, 0, 'MUST NEVER click +关注 button!');
      assert.equal(weiboClickRes.closeClicked, 1, 'Should click × button exactly once');
      assert.equal(weiboClickRes.feedbackClicked, 1, 'Should auto-click "不感兴趣" popover option');
      assert.equal(weiboClickRes.jianduRemoved, true, 'LadySweets [荐读] card should be dismissed via × flow');
      assert.equal(weiboClickRes.metadataFallbackHidden, true, 'Ads without × must still be hidden via fallback');
      console.log('✅ Weibo click-× mode: safely clicked ×, never clicked +关注, confirmed popover, hid fallbacks');
    } finally {
      weiboCdp.close();
    }

    // 5. Test Bilibili Inline Ad Cleaner (bilibili-ad-cleaner) in real browser
    const biliTarget = await fetch(
      `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(bilibiliFixtureUrl)}`,
      { method: 'PUT' }
    ).then((r) => r.json());

    const biliCdp = new CDPClient(biliTarget.webSocketDebuggerUrl);
    try {
      await biliCdp.send('Runtime.enable');
      await sleep(300);

      for (const rel of [
        'core/modules-meta.js',
        'core/storage.js',
        'core/content-runtime.js',
        'modules/bilibili-ad-cleaner/index.js',
      ]) {
        const code = fs.readFileSync(path.join(EXT_ROOT, rel), 'utf8');
        await biliCdp.evaluate(code);
      }

      // 5a. Default 'hide' mode: verify all 10 grid/sidebar/floating/dynamic ads hidden,
      //     Bilibili anti-adblock bait anchor untouched, CSS Grid reflow intact, ZERO false positives!
      const biliHideRes = await biliCdp.evaluate(`(() => {
        const cleaner = globalThis.MichaelExt.BilibiliAdCleaner.createBilibiliAdCleaner({
          moduleId: 'bilibili-ad-cleaner',
          log: () => {},
          reportStats: () => {},
        });
        globalThis.__michaelBiliCleaner = cleaner;
        cleaner.start({
          mode: 'hide',
          hideAfterDislike: true,
          cleanFeedGridAds: true,
          cleanPageBannerAndSidebarAds: true,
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
          adStandard: isHidden('bili-ad-grid-standard'),
          adCreative: isHidden('bili-ad-grid-creative'),
          adGame: isHidden('bili-ad-grid-game'),
          adLegacy: isHidden('bili-ad-grid-legacy'),
          adHeuristic: isHidden('bili-ad-grid-heuristic'),
          adDetailSidebar: isHidden('bili-ad-detail-sidebar'),
          adDetailSlide: isHidden('bili-ad-detail-slide'),
          adVcd: isHidden('bili-ad-vcd'),
          adPalette: isHidden('bili-ad-palette'),
          adDyn: isHidden('bili-ad-dyn'),
          // Bilibili anti-adblock bait probe MUST remain display !== 'none'
          baitDisplay: getComputedStyle(document.getElementById('bili-bait-cm-link')).display,
          // Normal videos, dynamic posts & modals MUST stay visible
          normal1: isHidden('bili-normal-1'),
          normalTitleAd: isHidden('bili-normal-title-ad'),
          normalVcd: isHidden('bili-normal-vcd'),
          normalDyn: isHidden('bili-normal-dyn'),
          normalOperatorCard: isHidden('bili-normal-operator-card'),
          normalDialog: isHidden('bili-normal-dialog'),
          stats: cleaner.getStats(),
        };
      })()`);

      assert.equal(biliHideRes.adStandard, true, 'Bilibili standard grid ad must be hidden');
      assert.equal(biliHideRes.adCreative, true, 'Bilibili rocket creative ad must be hidden');
      assert.equal(biliHideRes.adGame, true, 'Bilibili game/miniprogram ad must be hidden');
      assert.equal(biliHideRes.adLegacy, true, 'Bilibili legacy info--ad card must be hidden');
      assert.equal(biliHideRes.adHeuristic, true, 'Bilibili heuristic 商业推广 card must be hidden');
      assert.equal(biliHideRes.adDetailSidebar, true, 'Bilibili detail sidebar .ad-report must be hidden');
      assert.equal(biliHideRes.adDetailSlide, true, 'Bilibili .slide-ad-exp must be hidden');
      assert.equal(biliHideRes.adVcd, true, 'Bilibili corroborated cm.bilibili.com .vcd must be hidden');
      assert.equal(biliHideRes.adPalette, true, 'Bilibili floating .palette-button-adcard must be hidden');
      assert.equal(biliHideRes.adDyn, true, 'Bilibili dynamic ad item must be hidden');
      assert.notEqual(biliHideRes.baitDisplay, 'none', 'Bilibili isAdBlockExtensionExist bait anchor MUST NOT have display:none');
      assert.equal(biliHideRes.normal1, false, 'Normal Bilibili video must stay visible');
      assert.equal(biliHideRes.normalTitleAd, false, 'Normal video titled "广告" by UP "广告" with finance.qq.com link must stay visible');
      assert.equal(biliHideRes.normalVcd, false, 'Non-ad .vcd block must stay visible');
      assert.equal(biliHideRes.normalDyn, false, 'Normal dynamic post mentioning "广告" with .head-tag must stay visible');
      assert.equal(biliHideRes.normalOperatorCard, false, 'Operator sidebar card titled "广告" must stay visible');
      assert.equal(biliHideRes.normalDialog, false, 'Report modal with "广告" must stay visible');
      assert.equal(biliHideRes.stats.count, 10, `Expected 10 Bilibili ads cleaned, got ${biliHideRes.stats.count}`);

      // Verify SPA onNavigate() re-counts still-connected hidden ads instead of dropping to 0
      const biliNavStats = await biliCdp.evaluate(`(() => {
        globalThis.__michaelBiliCleaner.onNavigate();
        return globalThis.__michaelBiliCleaner.getStats().count;
      })()`);
      assert.equal(biliNavStats, 10, `onNavigate() must recount still-hidden ads, got ${biliNavStats}`);
      console.log('✅ Bilibili hide mode & onNavigate() recount: all 10 ad types hidden, bait untouched, zero false positives');

      // 5b. MutationObserver infinite-scroll ad card + Bilibili "换一换" in-place .feed-card recycling check!
      const biliDynRes = await biliCdp.evaluate(`(async () => {
        const card = document.createElement('div');
        card.className = 'feed-card';
        card.id = 'bili-ad-dynamic-scroll';
        card.innerHTML = \`
          <div class="bili-video-card">
            <div class="bili-video-card__stats"><span class="bili-video-card__stats--text">广告</span></div>
            <div class="bili-video-card__info"><h3 class="bili-video-card__info--tit"><a href="https://cm.bilibili.com/scroll">滚动新广告</a></h3></div>
          </div>
        \`;
        document.getElementById('bili-feed-grid').appendChild(card);
        await new Promise((r) => setTimeout(r, 120));
        const hiddenWhenAd = getComputedStyle(card).display === 'none';

        // Simulate Bilibili "换一换" patching the exact same .feed-card slot into a normal video!
        card.innerHTML = \`
          <div class="bili-video-card is-rcmd">
            <div class="bili-video-card__stats"><span class="bili-video-card__stats__duration">06:30</span></div>
            <div class="bili-video-card__info"><h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1FreshNormal">换一换后的正常视频</a></h3></div>
          </div>
        \`;
        await new Promise((r) => setTimeout(r, 120));
        const restoredAfterRefresh = getComputedStyle(card).display !== 'none';
        card.remove();
        return { hiddenWhenAd, restoredAfterRefresh };
      })()`);
      assert.equal(biliDynRes.hiddenWhenAd, true, 'Dynamically scrolled-in Bilibili ad card must hide automatically');
      assert.equal(biliDynRes.restoredAfterRefresh, true, 'In-place recycled .feed-card ("换一换") displaying a normal video MUST reappear automatically');

      // 5c. Reversible stop() check + mid-flight dislike_and_hide stop()/restart() deadlock regression test
      const biliStopRes = await biliCdp.evaluate(`(async () => {
        globalThis.__michaelBiliCleaner.stop();
        const styleGone = !document.getElementById('michael-bili-ad-style');
        const restored = getComputedStyle(document.getElementById('bili-ad-grid-standard')).display !== 'none';

        // Start dislike_and_hide, immediately stop() mid-flight while waitMs() is pending, then verify queue does not deadlock
        globalThis.__michaelBiliCleaner.start({
          mode: 'dislike_and_hide',
          hideAfterDislike: true,
          cleanFeedGridAds: true,
          cleanPageBannerAndSidebarAds: true,
          enableHeuristics: true,
          debugLog: false,
        });
        await new Promise((r) => setTimeout(r, 35));
        globalThis.__michaelBiliCleaner.stop();
        await new Promise((r) => setTimeout(r, 30));
        const autoMenuClearedMidStop = !document.documentElement.dataset.michaelBiliAutoMenu;
        return { styleGone, restored, autoMenuClearedMidStop };
      })()`);
      assert.equal(biliStopRes.styleGone, true, 'Bilibili style tag must be removed on stop()');
      assert.equal(biliStopRes.restored, true, 'Hidden Bilibili ad cards must restore cleanly on stop()');
      assert.equal(biliStopRes.autoMenuClearedMidStop, true, 'Mid-flight stop() must clear auto-menu flag cleanly');
      console.log('✅ Bilibili MutationObserver, "换一换" recycling recovery, and mid-flight stop() verified');

      // 5d. 'dislike_and_hide' mode: tests exact serialized hover-to-open ... -> "不想看该内容" flow!
      const biliDislikeRes = await biliCdp.evaluate(`(async () => {
        window.__biliMockStats.adLinksClicked = 0;
        window.__biliMockStats.complaintClicked = 0;
        window.__biliMockStats.dislikedCards = [];

        // Also add an info-only-badge ad card (matched solely by .bili-video-card__info--rcmd-text)
        // to verify that when Bilibili hides .bili-video-card__info after dislike, subsequent scan()
        // reconciliation NEVER unhides the card!
        const infoOnlyCard = document.createElement('div');
        infoOnlyCard.className = 'feed-card';
        infoOnlyCard.id = 'bili-ad-info-only';
        infoOnlyCard.innerHTML = \`
          <div class="bili-video-card is-rcmd enable-no-interest">
            <div class="bili-video-card__wrap">
              <div class="bili-video-card__no-interest" style="display: none;"><span>不感兴趣</span></div>
              <a class="bili-video-card__image--link" href="https://www.bilibili.com/video/BV1InfoOnlyAd">
                <div class="bili-video-card__stats"><span class="bili-video-card__stats__duration">03:10</span></div>
              </a>
              <div class="bili-video-card__info">
                <div class="bili-video-card__info--no-interest" style="display:none;">⋮</div>
                <h3 class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV1InfoOnlyAd">仅底栏角标广告</a></h3>
                <div class="bili-video-card__info--bottom"><div class="bili-video-card__info--rcmd-text">广告</div></div>
              </div>
            </div>
          </div>
        \`;
        document.getElementById('bili-feed-grid').appendChild(infoOnlyCard);
        {
          const wrap = infoOnlyCard.querySelector('.bili-video-card__wrap');
          const dots = infoOnlyCard.querySelector('.bili-video-card__info--no-interest');
          const mask = infoOnlyCard.querySelector('.bili-video-card__no-interest');
          const infoBox = infoOnlyCard.querySelector('.bili-video-card__info');
          wrap.addEventListener('mouseenter', () => { dots.style.display = 'flex'; });
          dots.addEventListener('mouseenter', () => {
            const pop = document.createElement('div');
            pop.className = 'vui_popover-content bili-video-card__info--popover';
            pop.innerHTML = '<div class="bili-video-card__info--no-interest-panel"><div class="bili-video-card__info--no-interest-panel--item">不想看此UP主</div><div class="bili-video-card__info--no-interest-panel--item">内容不感兴趣</div></div>';
            for (const item of pop.querySelectorAll('.bili-video-card__info--no-interest-panel--item')) {
              item.addEventListener('click', () => {
                window.__biliMockStats.dislikedCards.push({ feedId: 'bili-ad-info-only', reason: item.textContent.trim() });
                mask.style.display = 'block';
                infoBox.style.display = 'none';
                pop.remove();
              });
            }
            document.body.appendChild(pop);
          });
        }

        globalThis.__michaelBiliCleaner.start({
          mode: 'dislike_and_hide',
          hideAfterDislike: true,
          cleanFeedGridAds: true,
          cleanPageBannerAndSidebarAds: true,
          enableHeuristics: true,
          debugLog: false,
        });

        // Wait for serialized async queue to process all 3 mock-popover ad cards cleanly
        for (let i = 0; i < 60; i += 1) {
          if (
            window.__biliMockStats.dislikedCards.length >= 3 &&
            getComputedStyle(infoOnlyCard).display === 'none'
          ) {
            break;
          }
          await new Promise((r) => setTimeout(r, 100));
        }

        // Force a fresh observer scan AFTER .bili-video-card__info was set display:none by Bilibili!
        globalThis.__michaelBiliCleaner.scan('observer');
        const infoOnlyStillHiddenAfterRescan = getComputedStyle(infoOnlyCard).display === 'none';
        infoOnlyCard.remove();

        return {
          mockStats: window.__biliMockStats,
          stdHidden: getComputedStyle(document.getElementById('bili-ad-grid-standard')).display === 'none',
          creativeHidden: getComputedStyle(document.getElementById('bili-ad-grid-creative')).display === 'none',
          infoOnlyStillHiddenAfterRescan,
          gameFallbackHidden: getComputedStyle(document.getElementById('bili-ad-grid-game')).display === 'none',
          autoMenuAttrCleared: !document.documentElement.dataset.michaelBiliAutoMenu,
          recentActions: globalThis.__michaelBiliCleaner.getStats().recentItems.map((x) => x.action),
        };
      })()`);

      assert.equal(biliDislikeRes.mockStats.adLinksClicked, 0, 'MUST NEVER click ad cover/title link!');
      assert.equal(biliDislikeRes.mockStats.complaintClicked, 0, 'MUST NEVER click "投诉该广告" modal option!');
      assert.equal(biliDislikeRes.mockStats.dislikedCards.length, 3, 'All 3 grid ad cards with ... menu must be disliked sequentially');
      assert.deepEqual(
        biliDislikeRes.mockStats.dislikedCards.map((d) => d.reason),
        ['不想看该内容', '不想看该内容', '内容不感兴趣'],
        'Must pick "不想看该内容" on ad panels and "内容不感兴趣" (NEVER "不想看此UP主") on standard panels'
      );
      assert.equal(biliDislikeRes.stdHidden, true, 'Standard ad card must hide after dislike');
      assert.equal(biliDislikeRes.creativeHidden, true, 'Creative ad card must hide after dislike');
      assert.equal(
        biliDislikeRes.infoOnlyStillHiddenAfterRescan,
        true,
        'Disliked info-only ad card MUST remain hidden on subsequent scans after Bilibili hides .bili-video-card__info'
      );
      assert.equal(biliDislikeRes.gameFallbackHidden, true, 'Game ad without ... menu must hide via fallback');
      assert.equal(biliDislikeRes.autoMenuAttrCleared, true, 'data-michael-bili-auto-menu flag must be cleared after queue drains');
      assert.ok(biliDislikeRes.recentActions.includes('dislike'), 'Stats must record dislike action');
      console.log('✅ Bilibili dislike_and_hide mode: serialized hover -> ... -> "不想看该内容" + hide verified, zero ad/complaint clicks');

      // 5e. Homepage floor-aside grid alignment regression test (real 1440px 5-col -> resize -> 1280px 4-col
      //     with Bilibili's exact :nth-of-type media rules) + search.bilibili.com .col_* column collapse!
      await biliCdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(80);

      const biliLayoutSetup = await biliCdp.evaluate(`(() => {
        globalThis.__michaelBiliCleaner.stop();

        // Inject Bilibili's EXACT production floor-aside responsive CSS rules (5-col >= 1400px, 4-col < 1400px)
        const testStyle = document.createElement('style');
        testStyle.id = 'test-bili-floor-aside-css';
        testStyle.textContent = \`
          .recommended-container_floor-aside .container { display: grid; grid-gap: 20px; position: relative; width: 1200px; }
          .recommended-container_floor-aside .recommended-swipe { grid-column: 1 / 3; grid-row: 1 / 3; height: 340px; background: #cbd5e1; }
          .recommended-container_floor-aside .container .feed-card,
          .recommended-container_floor-aside .container .bili-feed-card,
          .recommended-container_floor-aside .container .floor-single-card { height: 200px; min-height: 200px; box-sizing: border-box; padding: 0; }
          @media (min-width: 1400px) {
            .recommended-container_floor-aside .container { grid-template-columns: repeat(5, 1fr); }
            .recommended-container_floor-aside .container > *:nth-of-type(5),
            .recommended-container_floor-aside .container > *:nth-of-type(6),
            .recommended-container_floor-aside .container > *:nth-of-type(7) { margin-top: 0; }
            .recommended-container_floor-aside .container > *:nth-of-type(n+8) { margin-top: 40px; }
            .recommended-container_floor-aside .container.is-version8 > *:nth-of-type(n+13) { margin-top: 24px; }
            .recommended-container_floor-aside .container .feed-card:nth-of-type(n+12) { display: none; }
            .recommended-container_floor-aside .container .floor-single-card:first-of-type { margin-top: 40px; }
          }
          @media (max-width: 1399.9px) {
            .recommended-container_floor-aside .container { grid-template-columns: repeat(4, 1fr); }
            .recommended-container_floor-aside .container > *:nth-of-type(n+6) { margin-top: 40px; }
            .recommended-container_floor-aside .container.is-version8 > *:nth-of-type(n+13) { margin-top: 22px; }
            .recommended-container_floor-aside .container .feed-card:nth-of-type(n+9) { display: none; }
            .recommended-container_floor-aside .container .floor-single-card:first-of-type { margin-top: 40px; }
          }
        \`;
        document.head.appendChild(testStyle);

        const makeCard = (wrapperCls, idx, isAd) => {
          const el = document.createElement('div');
          el.className = wrapperCls;
          el.id = 'layout-card-' + idx;
          if (wrapperCls === 'floor-single-card') {
            el.textContent = '楼层卡片';
          } else {
            el.innerHTML = isAd
              ? '<div class="bili-video-card"><div class="bili-video-card__info--rcmd-text">广告</div><div class="bili-video-card__info--tit"><a href="https://cm.bilibili.com/' + idx + '">广告' + idx + '</a></div></div>'
              : '<div class="bili-video-card"><div class="bili-video-card__stats"><span class="bili-video-card__stats__duration">05:00</span></div><div class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BV' + idx + '">正常视频' + idx + '</a></div></div>';
          }
          return el;
        };

        const floorAside = document.createElement('div');
        floorAside.id = 'test-bili-floor-aside';
        floorAside.className = 'recommended-container_floor-aside';
        const container = document.createElement('div');
        container.id = 'test-bili-floor-container';
        container.className = 'container is-version8';

        // Child #1: 2x2 hero carousel
        const swipe = document.createElement('div');
        swipe.className = 'recommended-swipe';
        container.appendChild(swipe);

        // Children #2..#11: 10 .feed-card items — place ads at #3 (Row 1) AND #6 (Row 2)!
        for (let i = 2; i <= 11; i += 1) {
          container.appendChild(makeCard('feed-card', i, i === 3 || i === 6));
        }
        // Child #12: first .floor-single-card
        container.appendChild(makeCard('floor-single-card', 12, false));
        // Children #13..#22: Row 4+ .bili-feed-card items (put an ad at #15 too)
        for (let i = 13; i <= 22; i += 1) {
          container.appendChild(makeCard('bili-feed-card', i, i === 15));
        }
        floorAside.appendChild(container);
        document.body.appendChild(floorAside);

        // Search page .video-list.row > .col_3 wrapper test
        const searchRow = document.createElement('div');
        searchRow.id = 'test-bili-search-row';
        searchRow.className = 'video-list row';
        searchRow.style.display = 'flex';
        searchRow.innerHTML = \`
          <div class="col_3 mb_x40" id="search-col-ad"><div class="bili-video-card"><div class="bili-video-card__info--ad">广告</div></div></div>
          <div class="col_3 mb_x40" id="search-col-normal"><div class="bili-video-card"><div class="bili-video-card__info--tit"><a href="https://www.bilibili.com/video/BVSearch1">正常搜索</a></div></div></div>
        \`;
        document.body.appendChild(searchRow);

        globalThis.__measureFloorRows = (cols) => {
          const c = document.getElementById('test-bili-floor-container');
          const vis = Array.from(c.children).filter(
            (el) => !el.classList.contains('recommended-swipe') && getComputedStyle(el).display !== 'none'
          );
          const topPerRow = (start, count) => vis.slice(start, start + count).map((el) => ({
            id: el.id,
            top: Math.round(el.getBoundingClientRect().top),
            marginTop: getComputedStyle(el).marginTop,
            rowAttr: el.getAttribute('data-michael-bili-row'),
          }));
          const perHeroRow = cols - 2;
          return {
            row1: topPerRow(0, perHeroRow),
            row2: topPerRow(perHeroRow, perHeroRow),
            row3: topPerRow(perHeroRow * 2, cols),
            row4: topPerRow(perHeroRow * 2 + cols, cols),
          };
        };

        globalThis.__michaelBiliCleaner.start({
          mode: 'hide',
          cleanFeedGridAds: true,
          cleanPageBannerAndSidebarAds: true,
          enableHeuristics: true,
          debugLog: false,
        });

        return {
          rows5: globalThis.__measureFloorRows(5),
          searchColAdHidden: getComputedStyle(document.getElementById('search-col-ad')).display === 'none',
          searchColNormalVisible: getComputedStyle(document.getElementById('search-col-normal')).display !== 'none',
        };
      })()`);

      // Resize real browser viewport to 1280px (< 1400px -> 4 columns) and verify automatic window resize handler re-aligns!
      await biliCdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(150);

      const biliLayoutAfterResize = await biliCdp.evaluate(`(() => {
        const rows4 = globalThis.__measureFloorRows(4);
        globalThis.__michaelBiliCleaner.stop();
        const container = document.getElementById('test-bili-floor-container');
        const rowAttrsRemainingAfterStop = container.querySelectorAll('[data-michael-bili-row]').length;
        document.getElementById('test-bili-floor-aside')?.remove();
        document.getElementById('test-bili-search-row')?.remove();
        document.getElementById('test-bili-floor-aside-css')?.remove();
        return { rows4, rowAttrsRemainingAfterStop };
      })()`);
      await biliCdp.send('Emulation.clearDeviceMetricsOverride');

      const biliLayoutRes = { ...biliLayoutSetup, ...biliLayoutAfterResize };

      const assertRowAligned = (rowCards, label, expectedMarginTop) => {
        assert.ok(rowCards.length >= 2, `${label} should have multiple visible cards`);
        const tops = new Set(rowCards.map((c) => c.top));
        assert.equal(
          tops.size,
          1,
          `${label} MUST have zero vertical offset across columns! Got: ${JSON.stringify(rowCards)}`
        );
        for (const c of rowCards) {
          assert.equal(c.marginTop, expectedMarginTop, `${label} card ${c.id} margin-top mismatch`);
        }
      };

      assertRowAligned(biliLayoutRes.rows5.row1, '5-col Row 1', '0px');
      assertRowAligned(biliLayoutRes.rows5.row2, '5-col Row 2 (reflowed nth-of-type 8/9)', '0px');
      assertRowAligned(biliLayoutRes.rows5.row3, '5-col Row 3 (reflowed floor-card & nth-of-type 13/14)', '40px');
      assertRowAligned(biliLayoutRes.rows5.row4, '5-col Row 4', '24px');

      assertRowAligned(biliLayoutRes.rows4.row1, '4-col Row 1', '0px');
      assertRowAligned(biliLayoutRes.rows4.row2, '4-col Row 2 (reflowed nth-of-type 6/7)', '0px');
      assertRowAligned(biliLayoutRes.rows4.row3, '4-col Row 3 (backfilled #9/#10 + anchored floor-single-card)', '40px');
      assertRowAligned(biliLayoutRes.rows4.row4, '4-col Row 4', '22px');
      assert.deepEqual(
        biliLayoutRes.rows4.row3.map((c) => c.id),
        ['layout-card-8', 'layout-card-9', 'layout-card-10', 'layout-card-12'],
        '4-col Row 3 MUST backfill spare head-batch .feed-cards (#9, #10) and keep .floor-single-card (#12) on the right edge'
      );

      assert.equal(biliLayoutRes.searchColAdHidden, true, 'Search page .col_3 ad wrapper must collapse cleanly');
      assert.equal(biliLayoutRes.searchColNormalVisible, true, 'Search page .col_3 normal video must stay visible');
      assert.equal(biliLayoutRes.rowAttrsRemainingAfterStop, 0, 'stop() must clean up all data-michael-bili-row attributes');
      console.log('✅ Bilibili grid alignment (1440px 5-col & auto-resize 1280px 4-col zero vertical offset) & search .col_* collapse verified');
    } finally {
      biliCdp.close();
    }

    // 6. Test REAL https://finance.sina.com.cn/7x24/ with Michael loaded:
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
      for (let i = 0; i < 65; i += 1) {
        const ready = await sinaCdp
          .evaluate('Boolean(document.querySelector("input.soundswitch"))')
          .catch(() => false);
        if (ready) break;
        await sleep(300);
      }

      // 6a. Wait briefly for browser-level tab mute & zero badge from Michael's Service Worker
      let swState = null;
      for (let i = 0; i < 20; i += 1) {
        swState = await swCdp.evaluate(`(async () => {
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
        if (swState.found && swState.muted) break;
        await sleep(200);
      }

      assert.equal(swState.found, true, 'Live Sina 7x24 tab should be found');
      assert.equal(swState.muted, true, 'Live Sina 7x24 tab MUST be muted at browser level');
      assert.equal(swState.globalBadge, '', 'Global extension badge MUST remain empty (silent mode)');
      assert.equal(swState.tabBadge, '', 'Per-tab extension badge MUST remain empty (silent mode)');
      console.log(`✅ Live Sina 7x24 tab auto-muted (reason: ${swState.muteReason}) with empty badge`);

      // 5b. Verify MAIN-world audio/SoundJS/WebAudio/speech/Notification silencer + checkbox sync on live page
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
          readyState: document.readyState,
          href: location.href,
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
      assert.equal(
        sinaPageCheck.checkboxChecked,
        false,
        `Sina .soundswitch checkbox must be unchecked (href=${sinaPageCheck.href}, readyState=${sinaPageCheck.readyState})`
      );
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

      // 5c. Verify navigating away from /7x24/ automatically unmutes the tab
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
