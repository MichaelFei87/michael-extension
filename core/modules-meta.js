(function initModulesMeta(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  ns.VERSION = '1.2.0';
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
      name: '百度贴吧 · 去除 Inline 广告',
      shortName: '贴吧去广告',
      category: '网页净化',
      description:
        '自动识别并清理百度贴吧吧内列表、首页信息流与帖子楼层间的 inline 广告卡片，兼容新版虚拟列表与旧版贴吧 DOM。',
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
      optionSchema: [
        {
          key: 'mode',
          type: 'select',
          label: '清理方式',
          description:
            '默认静默隐藏（零闪烁且不破坏虚拟列表滚动）；也可切换为自动点 × 关闭或直接移除节点',
          choices: [
            { value: 'hide', label: '静默隐藏（推荐，无闪烁）' },
            { value: 'click_and_hide', label: '自动点 × 关闭（+ 隐藏兜底）' },
            { value: 'remove', label: '直接移除 DOM 节点' },
          ],
        },
        {
          key: 'cleanFeedInlineAds',
          type: 'boolean',
          label: '清理信息流 Inline 广告',
          description: '隐藏吧内帖子列表与首页推荐流中穿插的广告卡片（如千问、优量汇、风巢等）',
        },
        {
          key: 'cleanPostInlineAds',
          type: 'boolean',
          label: '清理帖子详情页楼间广告',
          description: '隐藏进入帖子后楼层之间穿插的广告内容',
        },
        {
          key: 'cleanAsideAndBottomAds',
          type: 'boolean',
          label: '清理侧边栏与底部推广位',
          description: '同时隐藏侧栏推广模块、顶部广告标记与底部客户端导流条',
        },
        {
          key: 'enableHeuristics',
          type: 'boolean',
          label: '启发式识别未知广告卡片',
          description:
            '当贴吧改版或更换类名时，结合“广告”角标、× 关闭按钮、查看按钮及广告域名自动兜底识别',
        },
        {
          key: 'debugLog',
          type: 'boolean',
          label: '控制台调试日志',
          description: '在页面 DevTools Console 打印命中的规则与广告摘要，便于排查漏网广告',
        },
      ],
    },
    {
      id: 'sina-7x24-mute',
      name: '新浪 7x24 · 彻底静音',
      shortName: '新浪7x24静音',
      category: '静音免打扰',
      description:
        '彻底屏蔽新浪财经 7x24 小时直播页的所有声音提醒（标签页级静音 + 拦截 SoundJS / WebAudio / HTML5 音频 / 语音播报与通知提示音）。',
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
      optionSchema: [
        {
          key: 'muteTab',
          type: 'boolean',
          label: '标签页级自动静音（最强兜底）',
          description: '打开 7x24 页面自动将浏览器标签页静音，离开该页面或关闭模块时自动恢复',
        },
        {
          key: 'blockPageAudio',
          type: 'boolean',
          label: '拦截页面所有音频与语音播报',
          description: '阻断 SoundJS (msgcome.wav)、Web Audio API、HTML5 Audio/Video 与语音朗读',
        },
        {
          key: 'blockNotifications',
          type: 'boolean',
          label: '屏蔽桌面通知提示音',
          description: '拦截页面发出的 Web Notification，避免触发系统通知叮咚声',
        },
        {
          key: 'syncUiCheckbox',
          type: 'boolean',
          label: '同步取消“声音提醒”勾选状态',
          description: '将页面原本失效的“声音提醒”复选框置为未勾选，与静音状态一致',
        },
        {
          key: 'debugLog',
          type: 'boolean',
          label: '控制台调试日志',
          description: '在页面 DevTools Console 输出被拦截的声音提醒调用记录',
        },
      ],
    },
    {
      id: 'weibo-ad-cleaner',
      name: '微博 · 屏蔽 Inline 广告与荐读',
      shortName: '微博去广告',
      category: '网页净化',
      description:
        '自动屏蔽微博信息流中的 inline 广告、商业推广、“荐读/推荐”卡片、关注流强插的未关注推荐以及侧栏/热搜推广，兼容新版虚拟滚动列表且无空白占位。',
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
      optionSchema: [
        {
          key: 'mode',
          type: 'select',
          label: '清理方式',
          description:
            '默认静默隐藏并按虚拟列表 1px 折叠（零闪烁、无空白块且可恢复）；也可切换为自动点 × 关闭',
          choices: [
            { value: 'hide', label: '静默隐藏（推荐，无闪烁/无空白）' },
            { value: 'click_and_hide', label: '自动点 × 关闭（+ 隐藏兜底）' },
            { value: 'remove', label: '直接移除节点（虚拟列表自动安全折叠）' },
          ],
        },
        {
          key: 'cleanFeedInlineAds',
          type: 'boolean',
          label: '清理信息流 Inline 广告与商业推广',
          description: '隐藏带“广告/推广/热推/粉丝头条”角标、图片广告标签、data-ad 元数据及顶部推广横幅',
        },
        {
          key: 'cleanFeedRecommendations',
          type: 'boolean',
          label: '清理“荐读/推荐”等推广推荐卡片',
          description: '隐藏信息流中带“荐读/推荐/热门内容/猜你喜欢”等标签或顶部推荐理由栏的卡片',
        },
        {
          key: 'cleanUnfollowedInFollowingFeed',
          type: 'boolean',
          label: '关注页屏蔽未关注强插推荐（+关注）',
          description: '仅在首页全部关注与最新微博/分组页生效，隐藏强行插入的未关注账号卡片（不影响发现/搜索/主页）',
        },
        {
          key: 'cleanAsideAndPromotedHot',
          type: 'boolean',
          label: '清理侧栏推荐与热搜推广位',
          description: '隐藏右侧栏广告、“你可能感兴趣的人”以及热搜榜中的广告/推广/推荐条目',
        },
        {
          key: 'enableHeuristics',
          type: 'boolean',
          label: '启发式识别混淆角标卡片',
          description: '当微博改版更换类名时，在卡片头部范围内自动兜底识别“荐读/广告/推广”等角标（不误杀正文与评论）',
        },
        {
          key: 'debugLog',
          type: 'boolean',
          label: '控制台调试日志',
          description: '在页面 DevTools Console 打印命中的规则与卡片摘要，便于排查漏网推广',
        },
      ],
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
