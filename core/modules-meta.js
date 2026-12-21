(function initModulesMeta(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  ns.VERSION = '1.3.1';
  ns.STORAGE_KEY = 'michael_ext_config_v1';

  /**
   * Central registry of all personal modules shipped inside Michael.
   * To add a new task/module later:
   *   1. Add its metadata entry here.
   *   2. Implement its content/background logic under modules/<id>/.
   *   3. Register its URL match patterns in manifest.json.
   */
  ns.MODULES_META = [
    {
      id: 'tieba-ad-cleaner',
      name: 'Tieba Inline Ad Cleaner',
      shortName: '贴吧去广告',
      siteLabel: 'tieba.baidu.com',
      urlPatterns: ['*://tieba.baidu.com/*', '*://*.tieba.baidu.com/*'],
      hostMatcher: (hostname) =>
        hostname === 'tieba.baidu.com' || hostname.endsWith('.tieba.baidu.com'),
      defaultEnabled: true,
      defaultOptions: {
        mode: 'hide', // 'hide' | 'click_and_hide' | 'remove'
        cleanFeedInlineAds: true,
        cleanPostInlineAds: true,
        cleanAsideAndBottomAds: true,
        enableHeuristics: true,
        debugLog: false,
      },
    },
    {
      id: 'sina-7x24-mute',
      name: 'Sina 7x24 Full Mute',
      shortName: '新浪7x24静音',
      siteLabel: 'finance.sina.com.cn/7x24',
      urlPatterns: ['*://finance.sina.com.cn/7x24*'],
      urlMatcher: (parsedUrl) =>
        parsedUrl.hostname === 'finance.sina.com.cn' &&
        (parsedUrl.pathname === '/7x24' || parsedUrl.pathname.startsWith('/7x24/')),
      defaultEnabled: true,
      defaultOptions: {
        muteTab: true,
        blockPageAudio: true,
        blockNotifications: true,
        syncUiCheckbox: true,
        debugLog: false,
      },
    },
    {
      id: 'weibo-ad-cleaner',
      name: 'Weibo Inline Ad & Recommendation Cleaner',
      shortName: '微博去广告',
      siteLabel: 'weibo.com',
      urlPatterns: ['*://weibo.com/*', '*://*.weibo.com/*'],
      hostMatcher: (hostname) => hostname === 'weibo.com' || hostname.endsWith('.weibo.com'),
      defaultEnabled: true,
      defaultOptions: {
        mode: 'hide', // 'hide' | 'click_and_hide' | 'remove'
        cleanFeedInlineAds: true,
        cleanFeedRecommendations: true,
        cleanUnfollowedInFollowingFeed: true,
        cleanAsideAndPromotedHot: true,
        enableHeuristics: true,
        debugLog: false,
      },
    },
    {
      id: 'bilibili-ad-cleaner',
      name: 'Bilibili Inline Ad Cleaner',
      shortName: 'B站去广告',
      siteLabel: 'bilibili.com',
      urlPatterns: [
        '*://bilibili.com/*',
        '*://www.bilibili.com/*',
        '*://search.bilibili.com/*',
        '*://t.bilibili.com/*',
      ],
      hostMatcher: (hostname) =>
        hostname === 'bilibili.com' ||
        hostname === 'www.bilibili.com' ||
        hostname === 'search.bilibili.com' ||
        hostname === 't.bilibili.com',
      defaultEnabled: true,
      defaultOptions: {
        mode: 'hide', // 'hide' | 'dislike_and_hide' | 'remove'
        hideAfterDislike: true,
        cleanFeedGridAds: true,
        cleanPageBannerAndSidebarAds: true,
        enableHeuristics: true,
        debugLog: false,
      },
    },
  ];

  ns.getModuleMeta = function getModuleMeta(id) {
    return ns.MODULES_META.find((m) => m.id === id) || null;
  };

  ns.buildDefaultConfig = function buildDefaultConfig() {
    const modules = {};
    for (const meta of ns.MODULES_META) {
      modules[meta.id] = {
        enabled: Boolean(meta.defaultEnabled),
        options: { ...meta.defaultOptions },
      };
    }
    return {
      enabled: true,
      modules,
    };
  };

  ns.normalizeConfig = function normalizeConfig(raw) {
    const defaults = ns.buildDefaultConfig();
    if (!raw || typeof raw !== 'object') {
      return defaults;
    }

    const normalized = {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
      modules: {},
    };

    const rawModules = raw.modules && typeof raw.modules === 'object' ? raw.modules : {};
    for (const meta of ns.MODULES_META) {
      const saved = rawModules[meta.id] && typeof rawModules[meta.id] === 'object'
        ? rawModules[meta.id]
        : {};
      const mergedOptions = { ...meta.defaultOptions };
      if (saved.options && typeof saved.options === 'object') {
        for (const key of Object.keys(meta.defaultOptions)) {
          if (saved.options[key] !== undefined) {
            mergedOptions[key] = saved.options[key];
          }
        }
      }
      normalized.modules[meta.id] = {
        enabled: typeof saved.enabled === 'boolean' ? saved.enabled : Boolean(meta.defaultEnabled),
        options: mergedOptions,
      };
    }

    return normalized;
  };

  ns.matchesUrl = function matchesUrl(meta, url) {
    if (!meta || !url || typeof url !== 'string') return false;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      if (typeof meta.urlMatcher === 'function') {
        return Boolean(meta.urlMatcher(parsed));
      }
      return typeof meta.hostMatcher === 'function' ? meta.hostMatcher(parsed.hostname) : false;
    } catch {
      return false;
    }
  };

  ns.getMatchingModulesForUrl = function getMatchingModulesForUrl(url) {
    return ns.MODULES_META.filter((meta) => ns.matchesUrl(meta, url));
  };
})(globalThis);
