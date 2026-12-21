importScripts('core/modules-meta.js', 'core/storage.js');

const { MichaelExt } = globalThis;
const TAB_STATS_SESSION_KEY = 'michael_tab_stats_v1';
const MUTED_TABS_SESSION_KEY = 'michael_muted_tabs_v1';

// In-memory caches backed by chrome.storage.session so state survives service worker restarts.
let tabStatsCache = {};
let mutedTabsCache = {};
let cacheLoaded = false;

async function ensureCacheLoaded() {
  if (cacheLoaded) return;
  try {
    if (chrome.storage && chrome.storage.session) {
      const res = await chrome.storage.session.get([
        TAB_STATS_SESSION_KEY,
        MUTED_TABS_SESSION_KEY,
      ]);
      if (res && res[TAB_STATS_SESSION_KEY] && typeof res[TAB_STATS_SESSION_KEY] === 'object') {
        tabStatsCache = res[TAB_STATS_SESSION_KEY];
      }
      if (res && res[MUTED_TABS_SESSION_KEY] && typeof res[MUTED_TABS_SESSION_KEY] === 'object') {
        mutedTabsCache = res[MUTED_TABS_SESSION_KEY];
      }
    }
  } catch {
    tabStatsCache = {};
    mutedTabsCache = {};
  }
  cacheLoaded = true;
}

async function persistTabStats() {
  try {
    if (chrome.storage && chrome.storage.session) {
      await chrome.storage.session.set({ [TAB_STATS_SESSION_KEY]: tabStatsCache });
    }
  } catch {
    // Non-fatal if session storage is unavailable.
  }
}

async function persistMutedTabs() {
  try {
    if (chrome.storage && chrome.storage.session) {
      await chrome.storage.session.set({ [MUTED_TABS_SESSION_KEY]: mutedTabsCache });
    }
  } catch {
    // Non-fatal if session storage is unavailable.
  }
}

// Michael works silently without showing any toolbar icon badge.
async function clearAllBadges() {
  try {
    await chrome.action.setBadgeText({ text: '' });
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map((tab) =>
        typeof tab.id === 'number'
          ? chrome.action.setBadgeText({ tabId: tab.id, text: '' }).catch(() => {})
          : Promise.resolve()
      )
    );
  } catch {
    // Ignore badge cleanup errors.
  }
}

function shouldMuteTabForUrl(config, url) {
  if (!config || !config.enabled) return false;
  const modCfg = config.modules && config.modules['sina-7x24-mute'];
  if (!modCfg || !modCfg.enabled) return false;
  if (modCfg.options && modCfg.options.muteTab === false) return false;
  const meta = MichaelExt.getModuleMeta('sina-7x24-mute');
  return Boolean(meta && MichaelExt.matchesUrl(meta, url));
}

async function syncTabMute(tab, configOverride = null) {
  if (!tab || typeof tab.id !== 'number' || tab.id < 0) return;
  await ensureCacheLoaded();

  const config = configOverride || (await MichaelExt.Storage.getConfig());
  const tabKey = String(tab.id);
  const url = tab.url || tab.pendingUrl || '';
  const wantMuted = shouldMuteTabForUrl(config, url);

  try {
    if (wantMuted) {
      const alreadyMuted = Boolean(tab.mutedInfo && tab.mutedInfo.muted);
      const mutedByExt = Boolean(tab.mutedInfo && tab.mutedInfo.reason === 'extension');
      if (!alreadyMuted) {
        await chrome.tabs.update(tab.id, { muted: true });
        mutedTabsCache[tabKey] = true;
        await persistMutedTabs();
      } else if (mutedByExt && !mutedTabsCache[tabKey]) {
        mutedTabsCache[tabKey] = true;
        await persistMutedTabs();
      }
    } else if (mutedTabsCache[tabKey]) {
      delete mutedTabsCache[tabKey];
      await persistMutedTabs();
      if (tab.mutedInfo && tab.mutedInfo.muted) {
        await chrome.tabs.update(tab.id, { muted: false });
      }
    }
  } catch {
    // Tab may have closed mid-update.
  }
}

async function syncAllTabsMute() {
  try {
    const config = await MichaelExt.Storage.getConfig();
    const tabs = await chrome.tabs.query({});
    await Promise.all(tabs.map((tab) => syncTabMute(tab, config)));
  } catch {
    // Ignore errors when querying tabs.
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await MichaelExt.Storage.getConfig();
  await MichaelExt.Storage.saveConfig(existing);
  await clearAllBadges();
  await syncAllTabsMute();
});

chrome.runtime.onStartup.addListener(async () => {
  await clearAllBadges();
  await syncAllTabsMute();
});

MichaelExt.Storage.onConfigChanged(async () => {
  await ensureCacheLoaded();
  await clearAllBadges();
  await syncAllTabsMute();
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await ensureCacheLoaded();
  const key = String(tabId);
  let statsChanged = false;
  let muteChanged = false;
  if (tabStatsCache[key]) {
    delete tabStatsCache[key];
    statsChanged = true;
  }
  if (mutedTabsCache[key]) {
    delete mutedTabsCache[key];
    muteChanged = true;
  }
  if (statsChanged) await persistTabStats();
  if (muteChanged) await persistMutedTabs();
});

chrome.tabs.onCreated.addListener(async (tab) => {
  await syncTabMute(tab);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading') {
    await ensureCacheLoaded();
    const key = String(tabId);
    const existing = tabStatsCache[key];
    const shouldClear =
      Boolean(changeInfo.url) ||
      Boolean(existing && Date.now() - (Number(existing.updatedAt) || 0) > 500);
    if (shouldClear && existing) {
      delete tabStatsCache[key];
      await persistTabStats();
    }
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
  }

  if (
    changeInfo.url ||
    changeInfo.status === 'loading' ||
    changeInfo.status === 'complete' ||
    (changeInfo.mutedInfo && changeInfo.mutedInfo.muted === false)
  ) {
    await syncTabMute(tab);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'MICHAEL_SET_TAB_MUTE') {
    const tab = sender && sender.tab ? sender.tab : null;
    if (!tab || typeof tab.id !== 'number') {
      sendResponse({ ok: false });
      return false;
    }

    (async () => {
      await ensureCacheLoaded();
      const key = String(tab.id);
      try {
        if (message.muted) {
          const alreadyMuted = Boolean(tab.mutedInfo && tab.mutedInfo.muted);
          const mutedByExt = Boolean(tab.mutedInfo && tab.mutedInfo.reason === 'extension');
          if (!alreadyMuted) {
            await chrome.tabs.update(tab.id, { muted: true });
            mutedTabsCache[key] = true;
            await persistMutedTabs();
          } else if (mutedByExt && !mutedTabsCache[key]) {
            mutedTabsCache[key] = true;
            await persistMutedTabs();
          }
        } else if (mutedTabsCache[key]) {
          delete mutedTabsCache[key];
          await persistMutedTabs();
          await chrome.tabs.update(tab.id, { muted: false });
        }
        sendResponse({ ok: true });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (message.type === 'MICHAEL_REPORT_STATS') {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    if (typeof tabId !== 'number') {
      sendResponse({ ok: false });
      return false;
    }

    (async () => {
      await ensureCacheLoaded();
      const key = String(tabId);
      const current = tabStatsCache[key] || {
        url: message.url || '',
        totalCount: 0,
        modules: {},
      };

      current.url = message.url || current.url;
      current.modules[message.moduleId] = {
        count: Math.max(0, Number(message.count) || 0),
        recentItems: Array.isArray(message.recentItems) ? message.recentItems.slice(0, 20) : [],
        updatedAt: Date.now(),
      };

      let total = 0;
      for (const mod of Object.values(current.modules)) {
        total += Number(mod.count) || 0;
      }
      current.totalCount = total;
      current.updatedAt = Date.now();

      tabStatsCache[key] = current;
      await persistTabStats();
      sendResponse({ ok: true, totalCount: total });
    })();
    return true;
  }

  if (message.type === 'MICHAEL_GET_TAB_STATE') {
    (async () => {
      await ensureCacheLoaded();
      const config = await MichaelExt.Storage.getConfig();
      const tabId = message.tabId;
      const stats =
        typeof tabId === 'number' && tabStatsCache[String(tabId)]
          ? tabStatsCache[String(tabId)]
          : { url: '', totalCount: 0, modules: {} };
      sendResponse({ ok: true, config, stats });
    })();
    return true;
  }

  return false;
});
