import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_ROOT = path.resolve(__dirname, '..');

function loadScriptIntoContext(relPath, context) {
  const fullPath = path.join(EXT_ROOT, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  vm.runInContext(code, context, { filename: fullPath });
}

// 1. Validate manifest.json Weibo permissions and content script entry
const manifest = JSON.parse(fs.readFileSync(path.join(EXT_ROOT, 'manifest.json'), 'utf8'));
assert.ok(manifest.host_permissions.includes('*://weibo.com/*'));
assert.ok(manifest.host_permissions.includes('*://*.weibo.com/*'));
const weiboCs = manifest.content_scripts.find(
  (cs) => Array.isArray(cs.js) && cs.js.includes('modules/weibo-ad-cleaner/index.js')
);
assert.ok(weiboCs, 'manifest.json must register modules/weibo-ad-cleaner/index.js');
assert.equal(weiboCs.run_at, 'document_start');
assert.deepEqual(weiboCs.matches, ['*://weibo.com/*', '*://*.weibo.com/*']);

// 2. Load core + weibo-ad-cleaner in VM sandbox
const sandbox = {
  globalThis: null,
  URL,
  structuredClone,
  console,
  setTimeout,
  clearTimeout,
};
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
loadScriptIntoContext('core/modules-meta.js', ctx);
loadScriptIntoContext('core/storage.js', ctx);
loadScriptIntoContext('modules/weibo-ad-cleaner/index.js', ctx);

const { MichaelExt } = sandbox;
const weiboMeta = MichaelExt.getModuleMeta('weibo-ad-cleaner');
assert.ok(weiboMeta, 'weibo-ad-cleaner metadata should exist');
assert.equal(MichaelExt.VERSION, manifest.version, 'VERSION should stay in sync with manifest.json');

// 3. URL matching checks
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://weibo.com/'), true);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://weibo.com/mygroups?gid=11000123456'), true);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://www.weibo.com/home'), true);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://s.weibo.com/weibo?q=test'), true);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://d.weibo.com/'), true);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://evil-weibo.com/'), false);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'https://weibo.com.attacker.test/'), false);
assert.equal(MichaelExt.matchesUrl(weiboMeta, 'chrome://extensions'), false);

// 4. Config default & normalization checks
const defaultCfg = MichaelExt.buildDefaultConfig();
const weiboDefaults = defaultCfg.modules['weibo-ad-cleaner'];
assert.equal(weiboDefaults.enabled, true);
assert.equal(weiboDefaults.options.mode, 'hide');
assert.equal(weiboDefaults.options.cleanFeedInlineAds, true);
assert.equal(weiboDefaults.options.cleanFeedRecommendations, true);
assert.equal(weiboDefaults.options.cleanUnfollowedInFollowingFeed, true);
assert.equal(weiboDefaults.options.cleanAsideAndPromotedHot, true);
assert.equal(weiboDefaults.options.enableHeuristics, true);
assert.equal(weiboDefaults.options.debugLog, false);

const normalized = MichaelExt.normalizeConfig({
  modules: {
    'weibo-ad-cleaner': {
      options: { mode: 'click_and_hide', cleanUnfollowedInFollowingFeed: false },
    },
  },
});
assert.equal(normalized.modules['weibo-ad-cleaner'].enabled, true);
assert.equal(normalized.modules['weibo-ad-cleaner'].options.mode, 'click_and_hide');
assert.equal(normalized.modules['weibo-ad-cleaner'].options.cleanUnfollowedInFollowingFeed, false);
assert.equal(normalized.modules['weibo-ad-cleaner'].options.cleanFeedRecommendations, true);

// 5. Path classification helpers
const api = MichaelExt.WeiboAdCleaner;
assert.equal(api.isFollowingFeedPath('https://weibo.com/'), true);
assert.equal(api.isFollowingFeedPath('https://weibo.com/home'), true);
assert.equal(api.isFollowingFeedPath('https://www.weibo.com/mygroups?gid=11000123'), true);
assert.equal(api.isFollowingFeedPath('https://weibo.com/hot'), false);
assert.equal(api.isFollowingFeedPath('https://weibo.com/hot/weibo/102803'), false);
assert.equal(api.isFollowingFeedPath('https://weibo.com/tv'), false);
assert.equal(api.isFollowingFeedPath('https://weibo.com/u/1301110787'), false);
assert.equal(api.isFollowingFeedPath('https://s.weibo.com/'), false);

assert.equal(api.isDetailPage('https://weibo.com/1301110787/AbCdEf123'), true);
assert.equal(api.isDetailPage('https://weibo.com/status/AbCdEf123'), true);
assert.equal(api.isDetailPage('https://weibo.com/detail/5123456789012345'), true);
assert.equal(api.isDetailPage('https://weibo.com/1301110787/profile'), false);
assert.equal(api.isDetailPage('https://weibo.com/1301110787/fans'), false);
assert.equal(api.isDetailPage('https://weibo.com/1301110787/favorites'), false);
assert.equal(api.isDetailPage('https://weibo.com/'), false);
assert.equal(api.isDetailPage('https://weibo.com/mygroups?gid=11000123'), false);
assert.equal(api.isDetailPage('https://weibo.com/u/1301110787'), false);

// 6. Strict ad-network hostname matching (must NOT false-positive on suffix collisions!)
assert.equal(api.matchesAdDomain('https://e.qq.com/ads', api.AD_DOMAIN_PATTERNS), true);
assert.equal(api.matchesAdDomain('https://cm.e.qq.com/fp', api.AD_DOMAIN_PATTERNS), true);
assert.equal(api.matchesAdDomain('https://ad.weibo.com/promo', api.AD_DOMAIN_PATTERNS), true);
assert.equal(api.matchesAdDomain('https://kadmimage.biz.weibo.com/x.jpg', api.AD_DOMAIN_PATTERNS), true);
assert.equal(api.matchesAdDomain('https://finance.qq.com/a/123', api.AD_DOMAIN_PATTERNS), false);
assert.equal(api.matchesAdDomain('https://game.qq.com/news', api.AD_DOMAIN_PATTERNS), false);
assert.equal(api.matchesAdDomain('https://upload.weibo.com/img.png', api.AD_DOMAIN_PATTERNS), false);
assert.equal(api.matchesAdDomain('https://read.weibo.com/book', api.AD_DOMAIN_PATTERNS), false);

// 7. Stylesheet output includes DynamicScroller 1px collapse (scoped to card hides) and mode behavior
const hideCss = api.buildStylesheetText(weiboDefaults.options);
assert.ok(hideCss.includes('.wbpro-scroller-item:has([data-michael-weibo-hidden="1"][data-michael-weibo-scope="card"])'));
assert.ok(hideCss.includes('min-height: 1px !important'));
assert.ok(hideCss.includes('display: none !important'));
assert.ok(!hideCss.includes('[class*="ad-card" i]'), 'Must use boundary-safe ad-card selectors');

const clickCss = api.buildStylesheetText({ ...weiboDefaults.options, mode: 'click_and_hide' });
assert.ok(clickCss.includes('opacity: 0 !important'));
assert.ok(clickCss.includes('.wbpro-scroller-item:has([data-michael-weibo-hidden="1"][data-michael-weibo-scope="card"])'));

console.log('✅ weibo-ad-cleaner.test.mjs: all manifest, URL, config, path, domain, and CSS checks passed!');
