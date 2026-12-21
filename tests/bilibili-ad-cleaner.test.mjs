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

// 1. Validate manifest.json Bilibili permissions & content script registration
const manifest = JSON.parse(fs.readFileSync(path.join(EXT_ROOT, 'manifest.json'), 'utf8'));
assert.ok(manifest.host_permissions.includes('*://bilibili.com/*'));
assert.ok(manifest.host_permissions.includes('*://*.bilibili.com/*'));
const biliCs = manifest.content_scripts.find(
  (cs) => Array.isArray(cs.js) && cs.js.includes('modules/bilibili-ad-cleaner/index.js')
);
assert.ok(biliCs, 'manifest.json must register modules/bilibili-ad-cleaner/index.js');
assert.equal(biliCs.run_at, 'document_start');
assert.deepEqual(biliCs.matches, ['*://bilibili.com/*', '*://*.bilibili.com/*']);

// 2. Load core + bilibili-ad-cleaner in clean VM sandbox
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
loadScriptIntoContext('modules/bilibili-ad-cleaner/index.js', ctx);

const { MichaelExt } = sandbox;
const biliMeta = MichaelExt.getModuleMeta('bilibili-ad-cleaner');
assert.ok(biliMeta, 'bilibili-ad-cleaner metadata should exist');
assert.equal(MichaelExt.VERSION, manifest.version, 'VERSION should stay in sync with manifest.json');

// 3. URL matching checks
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://www.bilibili.com/'), true);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://www.bilibili.com/video/BV1xx411c7mD'), true);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://search.bilibili.com/all?keyword=test'), true);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://t.bilibili.com/'), true);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://bilibili.com/'), true);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://evil-bilibili.com/'), false);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'https://bilibili.com.attacker.test/'), false);
assert.equal(MichaelExt.matchesUrl(biliMeta, 'chrome://extensions'), false);

// 4. Config default & normalization checks
const defaultCfg = MichaelExt.buildDefaultConfig();
const biliDefaults = defaultCfg.modules['bilibili-ad-cleaner'];
assert.equal(biliDefaults.enabled, true);
assert.equal(biliDefaults.options.mode, 'hide');
assert.equal(biliDefaults.options.hideAfterDislike, true);
assert.equal(biliDefaults.options.cleanFeedGridAds, true);
assert.equal(biliDefaults.options.cleanPageBannerAndSidebarAds, true);
assert.equal(biliDefaults.options.enableHeuristics, true);
assert.equal(biliDefaults.options.debugLog, false);

const normalized = MichaelExt.normalizeConfig({
  modules: {
    'bilibili-ad-cleaner': {
      options: { mode: 'dislike_and_hide', hideAfterDislike: false },
    },
  },
});
assert.equal(normalized.modules['bilibili-ad-cleaner'].enabled, true);
assert.equal(normalized.modules['bilibili-ad-cleaner'].options.mode, 'dislike_and_hide');
assert.equal(normalized.modules['bilibili-ad-cleaner'].options.hideAfterDislike, false);
assert.equal(normalized.modules['bilibili-ad-cleaner'].options.cleanFeedGridAds, true);

// 5. Strict ad-network hostname checks (must NOT false-positive on suffix collisions!)
const api = MichaelExt.BilibiliAdCleaner;
assert.equal(api.matchesAdDomain('https://cm.bilibili.com/cm/api/fees/pc'), true);
assert.equal(api.matchesAdDomain('//cm.bilibili.com/cm/api/fees/pc'), true);
assert.equal(api.matchesAdDomain('https://ad.bilibili.com/promo'), true);
assert.equal(api.matchesAdDomain('https://e.qq.com/click'), true);
assert.equal(api.matchesAdDomain('https://www.bilibili.com/video/BV123'), false);
assert.equal(api.matchesAdDomain('https://space.bilibili.com/12345'), false);
assert.equal(api.matchesAdDomain('https://read.bilibili.com/article'), false);
assert.equal(api.matchesAdDomain('https://finance.qq.com/a/123'), false);
assert.equal(api.matchesAdDomain('https://game.qq.com/news'), false);

// 6. Stylesheet output checks:
//    - Must NOT target `a[href*="cm.bilibili.com"]` directly (avoids Bilibili's isAdBlockExtensionExist bait!)
//    - Must include pre-hide selectors in hide mode, and defer grid card pre-hide in dislike_and_hide mode
const hideCss = api.buildStylesheetText(biliDefaults.options);
assert.ok(hideCss.includes('[data-michael-bili-hidden="1"]'));
assert.ok(hideCss.includes('.feed-card:has(.bili-video-card__info--rcmd-text)'));
assert.ok(hideCss.includes('.feed-card:has(.bili-video-card__stats > .bili-video-card__stats--icon)'));
assert.ok(!hideCss.includes('cm.bilibili.com'), 'CSS MUST NEVER hide a[href*="cm.bilibili.com"] directly');

const dislikeCss = api.buildStylesheetText({ ...biliDefaults.options, mode: 'dislike_and_hide' });
assert.ok(dislikeCss.includes('[data-michael-bili-pending="1"]'));
assert.ok(dislikeCss.includes('html[data-michael-bili-auto-menu="1"] .bili-video-card__info--popover'));
assert.ok(
  !dislikeCss.includes('.feed-card:has(.bili-video-card__info--rcmd-text)'),
  'dislike_and_hide mode must keep grid ad cards measurable until the ... popover runs'
);

console.log('✅ bilibili-ad-cleaner.test.mjs: all manifest, URL, config, domain, and CSS checks passed!');
