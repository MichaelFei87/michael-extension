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

// 1. Validate manifest.json structure and all referenced files exist
const manifestPath = path.join(EXT_ROOT, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, 'Michael');
assert.ok(fs.existsSync(path.join(EXT_ROOT, manifest.background.service_worker)));
assert.ok(fs.existsSync(path.join(EXT_ROOT, manifest.action.default_popup)));
for (const iconPath of Object.values(manifest.icons)) {
  assert.ok(fs.existsSync(path.join(EXT_ROOT, iconPath)), `Missing icon: ${iconPath}`);
}
for (const cs of manifest.content_scripts) {
  for (const jsPath of cs.js) {
    assert.ok(fs.existsSync(path.join(EXT_ROOT, jsPath)), `Missing content script: ${jsPath}`);
  }
}

// 2. Validate core/modules-meta.js and core/storage.js in a clean VM sandbox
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
loadScriptIntoContext('modules/tieba-ad-cleaner/index.js', ctx);

const { MichaelExt } = sandbox;
assert.ok(MichaelExt, 'MichaelExt namespace should exist');
assert.equal(MichaelExt.MODULES_META.length, 4);

// Enforce SemVer format and version sync across manifest.json, core/modules-meta.js, and popup/popup.html
assert.match(manifest.version, /^\d+\.\d+\.\d+$/, 'manifest.json version must follow SemVer X.Y.Z');
assert.equal(MichaelExt.VERSION, manifest.version, 'core/modules-meta.js VERSION must match manifest.json');
const popupHtml = fs.readFileSync(path.join(EXT_ROOT, 'popup/popup.html'), 'utf8');
assert.ok(
  popupHtml.includes(`>v${manifest.version}<`),
  `popup/popup.html version pill must match v${manifest.version}`
);

// Strict ad-domain matching in tieba-ad-cleaner (no suffix false positives on finance.qq.com / game.qq.com)
assert.equal(MichaelExt.TiebaAdCleaner.matchesAdDomain('https://e.qq.com/click'), true);
assert.equal(MichaelExt.TiebaAdCleaner.matchesAdDomain('https://cm.e.qq.com/click'), true);
assert.equal(MichaelExt.TiebaAdCleaner.matchesAdDomain('https://eclick.baidu.com/fp.htm'), true);
assert.equal(MichaelExt.TiebaAdCleaner.matchesAdDomain('https://finance.qq.com/a/123'), false);
assert.equal(MichaelExt.TiebaAdCleaner.matchesAdDomain('https://game.qq.com/news'), false);
assert.equal(MichaelExt.TiebaAdCleaner.matchesAdDomain('https://live.qq.com/100'), false);

const tiebaMeta = MichaelExt.getModuleMeta('tieba-ad-cleaner');
const sinaMeta = MichaelExt.getModuleMeta('sina-7x24-mute');
assert.ok(tiebaMeta, 'tieba-ad-cleaner module meta should exist');
assert.ok(sinaMeta, 'sina-7x24-mute module meta should exist');

// Verify Tieba URL matching including forum list URLs with svcp_stk query params
const userTiebaUrl =
  'https://tieba.baidu.com/f?kw=cs%E8%B5%9B%E4%BA%8B&ie=utf-8&svcp_stk=1_dummy_test_token_abc123';
assert.equal(MichaelExt.matchesUrl(tiebaMeta, userTiebaUrl), true);
assert.equal(MichaelExt.matchesUrl(tiebaMeta, 'https://tieba.baidu.com/p/9123456789'), true);
assert.equal(MichaelExt.matchesUrl(tiebaMeta, 'https://c.tieba.baidu.com/f?kw=test'), true);
assert.equal(MichaelExt.matchesUrl(tiebaMeta, 'https://www.baidu.com/s?wd=tieba'), false);
assert.equal(MichaelExt.matchesUrl(tiebaMeta, 'https://evil-tieba.baidu.com.attacker.test/'), false);
assert.equal(MichaelExt.matchesUrl(tiebaMeta, 'chrome://extensions'), false);

// Verify Sina 7x24 path-scoped URL matching (must NOT match unrelated Sina Finance pages)
assert.equal(MichaelExt.matchesUrl(sinaMeta, 'https://finance.sina.com.cn/7x24/'), true);
assert.equal(MichaelExt.matchesUrl(sinaMeta, 'https://finance.sina.com.cn/7x24'), true);
assert.equal(MichaelExt.matchesUrl(sinaMeta, 'https://finance.sina.com.cn/7x24/?tag=10'), true);
assert.equal(MichaelExt.matchesUrl(sinaMeta, 'https://finance.sina.com.cn/stock/'), false);
assert.equal(MichaelExt.matchesUrl(sinaMeta, 'https://finance.sina.com.cn/7x24other/'), false);

// Verify config normalization preserves unknown/missing fields safely
const defaultCfg = MichaelExt.buildDefaultConfig();
assert.equal(defaultCfg.enabled, true);
assert.equal(defaultCfg.modules['tieba-ad-cleaner'].enabled, true);
assert.equal(defaultCfg.modules['tieba-ad-cleaner'].options.mode, 'hide');
assert.equal(defaultCfg.modules['sina-7x24-mute'].enabled, true);
assert.equal(defaultCfg.modules['sina-7x24-mute'].options.muteTab, true);
assert.equal(defaultCfg.modules['sina-7x24-mute'].options.blockPageAudio, true);
assert.equal(defaultCfg.modules['sina-7x24-mute'].options.blockNotifications, true);

const partialCfg = MichaelExt.normalizeConfig({
  enabled: false,
  modules: {
    'tieba-ad-cleaner': {
      options: { mode: 'click_and_hide', debugLog: true },
    },
  },
});
assert.equal(partialCfg.enabled, false);
assert.equal(partialCfg.modules['tieba-ad-cleaner'].enabled, true);
assert.equal(partialCfg.modules['tieba-ad-cleaner'].options.mode, 'click_and_hide');
assert.equal(partialCfg.modules['tieba-ad-cleaner'].options.debugLog, true);
assert.equal(partialCfg.modules['tieba-ad-cleaner'].options.enableHeuristics, true);
assert.equal(partialCfg.modules['sina-7x24-mute'].enabled, true);

// 3. Syntax-check every JS file in the extension
const jsFiles = [
  'background.js',
  'core/modules-meta.js',
  'core/storage.js',
  'core/content-runtime.js',
  'modules/tieba-ad-cleaner/index.js',
  'modules/sina-7x24-mute/page-silencer.js',
  'modules/sina-7x24-mute/index.js',
  'modules/weibo-ad-cleaner/index.js',
  'modules/bilibili-ad-cleaner/index.js',
  'content/bootstrap.js',
  'popup/popup.js',
];
for (const rel of jsFiles) {
  const fullPath = path.join(EXT_ROOT, rel);
  const src = fs.readFileSync(fullPath, 'utf8');
  new vm.Script(src, { filename: fullPath });
}

console.log('✅ tieba-ad-cleaner.test.mjs: all manifest, URL matcher, config, and syntax checks passed!');
