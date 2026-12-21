(function initContentRuntime(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});
  const factories = new Map();
  const activeInstances = new Map(); // id -> { instance, running, options, stats }

  let currentConfig = null;
  let bootstrapped = false;
  let lastHref = '';

  function registerModule(id, factory) {
    factories.set(id, factory);
  }

  function safeSendMessage(payload) {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      return;
    }
    try {
      const maybePromise = chrome.runtime.sendMessage(payload);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // Extension context may be invalidated after hot-reload; ignore cleanly.
    }
  }

  function buildModuleContext(id) {
    let pendingTimer = null;
    let latestStats = { count: 0, recentItems: [] };

    const flushStats = () => {
      pendingTimer = null;
      const entry = activeInstances.get(id);
      if (entry) {
        entry.stats = latestStats;
      }
      safeSendMessage({
        type: 'MICHAEL_REPORT_STATS',
        moduleId: id,
        url: root.location ? root.location.href : '',
        count: latestStats.count,
        recentItems: latestStats.recentItems,
      });
    };

    return {
      moduleId: id,
      getOptions() {
        const entry = activeInstances.get(id);
        return entry ? entry.options : {};
      },
      isEnabled() {
        const entry = activeInstances.get(id);
        return Boolean(entry && entry.running);
      },
      log(...args) {
        const opts = this.getOptions();
        if (opts && opts.debugLog) {
          console.log(`[Michael:${id}]`, ...args);
        }
      },
      reportStats(stats, immediate = false) {
        latestStats = {
          count: Math.max(0, Number(stats && stats.count) || 0),
          recentItems: Array.isArray(stats && stats.recentItems)
            ? stats.recentItems.slice(0, 20)
            : [],
        };
        const entry = activeInstances.get(id);
        if (entry) {
          entry.stats = latestStats;
        }
        if (immediate) {
          if (pendingTimer) {
            clearTimeout(pendingTimer);
            pendingTimer = null;
          }
          flushStats();
          return;
        }
        if (!pendingTimer) {
          pendingTimer = setTimeout(flushStats, 120);
        }
      },
    };
  }

  function syncModulesWithConfig(config) {
    currentConfig = config;
    const url = root.location ? root.location.href : '';

    for (const meta of ns.MODULES_META) {
      if (!ns.matchesUrl(meta, url)) continue;
      const factory = factories.get(meta.id);
      if (!factory) continue;

      const modCfg = (config.modules && config.modules[meta.id]) || {
        enabled: meta.defaultEnabled,
        options: { ...meta.defaultOptions },
      };
      const shouldRun = Boolean(config.enabled && modCfg.enabled);

      let entry = activeInstances.get(meta.id);
      if (!entry) {
        const ctx = buildModuleContext(meta.id);
        entry = {
          id: meta.id,
          ctx,
          instance: factory(ctx),
          running: false,
          options: { ...modCfg.options },
          stats: { count: 0, recentItems: [] },
        };
        activeInstances.set(meta.id, entry);
      }

      const prevOptionsJson = JSON.stringify(entry.options);
      const nextOptionsJson = JSON.stringify(modCfg.options);
      entry.options = { ...modCfg.options };

      if (shouldRun && !entry.running) {
        entry.running = true;
        entry.instance.start(entry.options);
      } else if (!shouldRun && entry.running) {
        entry.running = false;
        entry.instance.stop();
        entry.ctx.reportStats({ count: 0, recentItems: [] }, true);
      } else if (shouldRun && entry.running && prevOptionsJson !== nextOptionsJson) {
        if (typeof entry.instance.updateOptions === 'function') {
          entry.instance.updateOptions(entry.options);
        } else {
          entry.instance.stop();
          entry.instance.start(entry.options);
        }
      }
    }
  }

  function checkSpaNavigation() {
    if (!root.location) return;
    const nextHref = root.location.href;
    if (nextHref === lastHref) return;
    const prevHref = lastHref;
    lastHref = nextHref;

    for (const entry of activeInstances.values()) {
      if (entry.running && typeof entry.instance.onNavigate === 'function') {
        entry.instance.onNavigate(nextHref, prevHref);
      }
    }
  }

  function setupNavigationListeners() {
    if (typeof root.addEventListener !== 'function') return;
    lastHref = root.location ? root.location.href : '';

    root.addEventListener('popstate', checkSpaNavigation);
    root.addEventListener('hashchange', checkSpaNavigation);

    // Isolated-world content scripts cannot intercept page-world history.pushState,
    // so check URL changes lightly alongside DOM mutations.
    if (typeof MutationObserver === 'function' && root.document && root.document.documentElement) {
      const navObserver = new MutationObserver(() => {
        if (root.location && root.location.href !== lastHref) {
          checkSpaNavigation();
        }
      });
      navObserver.observe(root.document.documentElement, {
        childList: true,
        subtree: true,
      });
    }
  }

  function collectPageStats() {
    const modules = {};
    let totalCount = 0;
    for (const [id, entry] of activeInstances.entries()) {
      const count = entry.running ? entry.stats.count : 0;
      totalCount += count;
      modules[id] = {
        running: entry.running,
        count,
        recentItems: entry.running ? entry.stats.recentItems : [],
      };
    }
    return {
      url: root.location ? root.location.href : '',
      totalCount,
      modules,
    };
  }

  function setupMessageListener() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.onMessage) {
      return;
    }
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'MICHAEL_GET_PAGE_STATS') {
        sendResponse({ ok: true, data: collectPageStats() });
        return false;
      }

      if (message.type === 'MICHAEL_RUN_NOW') {
        for (const entry of activeInstances.values()) {
          if (entry.running && typeof entry.instance.scan === 'function') {
            entry.instance.scan('manual');
          }
        }
        sendResponse({ ok: true, data: collectPageStats() });
        return false;
      }

      return false;
    });
  }

  async function bootstrap() {
    if (bootstrapped) return;
    bootstrapped = true;

    setupNavigationListeners();
    setupMessageListener();

    const config = await ns.Storage.getConfig();
    syncModulesWithConfig(config);

    ns.Storage.onConfigChanged((nextConfig) => {
      syncModulesWithConfig(nextConfig);
    });
  }

  ns.Runtime = {
    registerModule,
    bootstrap,
    syncModulesWithConfig,
    collectPageStats,
    checkSpaNavigation,
  };
})(globalThis);
