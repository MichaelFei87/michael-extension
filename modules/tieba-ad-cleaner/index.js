(function initTiebaAdCleaner(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  const STYLE_ID = 'michael-tieba-ad-style';
  const HIDDEN_CLASS = 'michael-ad-hidden';
  const CLICK_PENDING_CLASS = 'michael-ad-click-pending';
  const NORMAL_THREAD_HREF_RE = /(?:^|tieba\.baidu\.com)\/p\/\d+/i;

  const AD_DOMAIN_PATTERNS = [
    'pos.baidu.com',
    'cpro.baidu.com',
    'eclick.baidu.com',
    'click.hz.baidu.com',
    'als.baidu.com',
    'gdt.qq.com',
    'e.qq.com',
    'mediago.io',
    'mediago.baidu.com',
    'fc-feed.cdn.bcebos.com',
  ];

  // Explicit selectors verified for New Tieba (2025/2026 Vue SPA) and Classic Tieba.
  const FEED_INLINE_SELECTORS = [
    // New Tieba virtual-list & feed ad wrappers
    'div.virtual-list-item[data-key^="ad__"]',
    '.virtual-list-item[data-key^="ad_"]',
    '.virtual-list-item:has(.feed-ad-container)',
    '.virtual-list-item:has(.ylh-ad-container)',
    '.virtual-list-item:has(.ylh-ad-wrap)',
    '.virtual-list-item:has(.custom-ad-container)',
    '.virtual-list-item:has([dsp-data-track])',
    '.feed-ad-container',
    '.ylh-ad-container',
    '.ylh-ad-wrap',
    '.custom-ad-container',
    '[dsp-data-track]',
    '.u_feed_ad',
    '[id^="mediago-"]',
    '.history-ad-wrap',
    // Classic Tieba explicit inline feed ads
    '.fengchao-wrap-feed',
    '[ad-dom-img]',
    '#thread_list > li[data-field*="\\"is_ad\\":true"]',
  ];

  const POST_INLINE_SELECTORS = [
    '.pb-ad-wrapper',
    '.virtual-list-item:has(.pb-ad-wrapper)',
    '#j_p_postlist > div[ad-dom-img]',
    '#j_p_postlist > .l_post[data-field*="\\"is_ad\\":true"]',
    '.l_post:has([ad-dom-img])',
    '.l_post:has(.fengchao-wrap-feed)',
    '.l_post:has(.ylh-ad-wrap)',
  ];

  const ASIDE_BOTTOM_SELECTORS = [
    '.top_toutu_admarks',
    '[id="pagelet_frs-aside/pagelet/aside_ad"]',
    'div[id*="aside-ad"]',
    '#aside-ad',
    '#branding_ads',
    '#banner_pb_customize',
    '#fc-wrap',
    '#fixed_daoliu',
    '.app_download_box',
    'body > .j_couplet',
  ];

  const STRONG_AD_LABELS = new Set(['广告', '商业推广', '品牌广告', '精选广告']);
  const SOFT_AD_LABELS = new Set(['推广', '赞助']);
  const ALL_AD_LABELS = new Set([...STRONG_AD_LABELS, ...SOFT_AD_LABELS]);

  const CTA_LABELS = new Set([
    '查看',
    '立即查看',
    '点击查看',
    '了解详情',
    '查看详情',
    '立即下载',
    '下载应用',
    '立即体验',
    '去看看',
    '立即抢购',
    '立即领取',
    '打开应用',
  ]);

  const CLOSE_TEXT_LABELS = new Set(['×', '✕', '✖', '╳', '关闭', '不感兴趣']);
  const FEEDBACK_DISMISS_LABELS = new Set([
    '不感兴趣',
    '屏蔽此广告',
    '屏蔽此类广告',
    '减少此类推荐',
    '关闭广告',
  ]);

  const FORBIDDEN_CLICK_WORDS = [
    '查看',
    '下载',
    '详情',
    '立即',
    '体验',
    '购买',
    '安装',
    '分享',
    '评论',
    '打开',
    '领取',
    '抢购',
  ];

  const EXCLUDED_BADGE_ANCESTOR_SELECTOR = [
    'textarea',
    'input',
    'select',
    'option',
    'form',
    'nav',
    'header',
    'footer',
    '[contenteditable="true"]',
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[role="menu"]',
    '[role="listbox"]',
    '[role="option"]',
    '[class*="dialog"]',
    '[class*="modal"]',
    '[class*="report"]',
    '[class*="popover"]',
    '.d_post_content',
    '.j_d_post_content',
    '.post-content',
    '.comment-content',
    '.reply-content',
    '.pb-content-item',
    '.thread-title',
    '.thread-text',
    '.threadlist_title',
    '.threadlist_abs',
    '.j_th_tit',
    '.p_author_name',
    '.author-name',
    '.user-name',
    'a[href*="/home/main"]',
    'a[href*="/p/"]',
    'h1',
    'h2',
    'h3',
  ].join(', ');

  const EXPLICIT_CLOSE_SELECTOR = [
    '[class*="ad-close"]',
    '[class*="close-ad"]',
    '[class*="close-btn"]',
    '[class*="close-icon"]',
    '[class*="dislike"]',
    '[class*="shield"]',
    '[data-action*="close"]',
    '[aria-label*="关闭"]',
    '[title*="关闭"]',
    '[aria-label*="不感兴趣"]',
    '[title*="不感兴趣"]',
  ].join(', ');

  const EXPLICIT_AD_MARKER_SELECTOR = [
    '[data-key^="ad__"]',
    '[data-key^="ad_"]',
    '[data-key*="_ad_"]',
    '[dsp-data-track]',
    '[ad-dom-img]',
    '.feed-ad-container',
    '.ylh-ad-container',
    '.ylh-ad-wrap',
    '.custom-ad-container',
    '.pb-ad-wrapper',
    '.fengchao-wrap-feed',
  ].join(', ');

  const AD_ATTR_TOKEN_RE =
    /(^|[-_\s])(ad|ads|advert|ylh|fengchao|tuiguang|sponsor|promo|mediago)($|[-_\s])/i;

  const STRUCTURAL_ROOT_TAGS = new Set(['HTML', 'BODY', 'MAIN', 'NAV', 'HEADER', 'FOOTER']);
  const STRUCTURAL_ROOT_IDS = new Set([
    'app',
    'root',
    'container',
    'thread_list',
    'j_p_postlist',
    'content',
    'pagelet_frs-list/pagelet/thread_list',
  ]);

  function normalizeLabel(text) {
    if (!text) return '';
    return String(text)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[\s·•|｜\-–—]+|[\s·•|｜\-–—]+$/g, '')
      .trim();
  }

  function isStructuralRoot(el) {
    if (!el || el.nodeType !== 1) return true;
    if (STRUCTURAL_ROOT_TAGS.has(el.tagName)) return true;
    if (el.id && STRUCTURAL_ROOT_IDS.has(el.id)) return true;
    return false;
  }

  function isNormalThreadLink(anchor) {
    if (!anchor || anchor.tagName !== 'A') return false;
    const href = anchor.getAttribute('href') || '';
    return NORMAL_THREAD_HREF_RE.test(href);
  }

  function countNormalThreadLinks(el) {
    if (!el || typeof el.querySelectorAll !== 'function') return 0;
    const anchors = el.querySelectorAll('a[href*="/p/"]');
    let count = 0;
    for (const a of anchors) {
      if (isNormalThreadLink(a)) count += 1;
    }
    return count;
  }

  function hasExplicitAdMarker(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      if (el.matches(EXPLICIT_AD_MARKER_SELECTOR)) return true;
      return Boolean(el.querySelector(EXPLICIT_AD_MARKER_SELECTOR));
    } catch {
      return false;
    }
  }

  function hasAdAttributeToken(el) {
    if (!el || el.nodeType !== 1) return false;
    const cls = typeof el.className === 'string' ? el.className : '';
    const id = el.id || '';
    const dataKey = el.getAttribute('data-key') || '';
    return (
      AD_ATTR_TOKEN_RE.test(cls) ||
      AD_ATTR_TOKEN_RE.test(id) ||
      AD_ATTR_TOKEN_RE.test(dataKey) ||
      el.hasAttribute('dsp-data-track') ||
      el.hasAttribute('ad-dom-img')
    );
  }

  function matchesAdDomain(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('#')) {
      return false;
    }
    try {
      const base =
        root.location && /^https?:/i.test(root.location.href || '')
          ? root.location.href
          : 'https://tieba.baidu.com/';
      const parsed = new URL(trimmed, base);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      for (const domain of AD_DOMAIN_PATTERNS) {
        if (host === domain || host.endsWith(`.${domain}`)) return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  function hasAdNetworkUrl(el) {
    if (!el || typeof el.querySelectorAll !== 'function') return false;
    const nodes = el.querySelectorAll('a[href], iframe[src], img[src]');
    for (const node of nodes) {
      const rawUrl = node.getAttribute('href') || node.getAttribute('src') || '';
      if (matchesAdDomain(rawUrl)) return true;
    }
    return false;
  }

  function hasCtaButton(card) {
    if (!card || typeof card.querySelectorAll !== 'function') return false;
    const candidates = card.querySelectorAll('button, a, span, div');
    for (const el of candidates) {
      if (el.children.length > 1) continue;
      const text = normalizeLabel(el.textContent);
      if (text && text.length <= 6 && CTA_LABELS.has(text)) {
        return true;
      }
    }
    return false;
  }

  function isSafeCloseTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    // Never click an external navigation link.
    const enclosingLink = el.closest('a[href]');
    if (enclosingLink) {
      const href = (enclosingLink.getAttribute('href') || '').trim();
      if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
        return false;
      }
    }
    const text = normalizeLabel(el.textContent);
    if (text.length > 8) return false;
    for (const word of FORBIDDEN_CLICK_WORDS) {
      if (text.includes(word)) return false;
    }
    return true;
  }

  function findCloseButton(card) {
    if (!card || typeof card.querySelectorAll !== 'function') return null;

    // Priority 1: explicit close/dislike/shield selectors
    const explicit = card.querySelectorAll(EXPLICIT_CLOSE_SELECTOR);
    for (const el of explicit) {
      if (isSafeCloseTarget(el)) return el;
    }

    // Priority 2: leaf element with exact close glyph / text (×, ✕, 关闭, 不感兴趣)
    const textCandidates = card.querySelectorAll('button, span, div, i, a');
    for (const el of textCandidates) {
      if (el.children.length > 1) continue;
      const text = normalizeLabel(el.textContent);
      if (CLOSE_TEXT_LABELS.has(text) && isSafeCloseTarget(el)) {
        return el;
      }
    }

    // Priority 3: SVG icon with close reference or cross geometry near right edge of card
    const svgCandidates = card.querySelectorAll('svg');
    const cardRect =
      typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
    for (const svg of svgCandidates) {
      const useEl = svg.querySelector('use');
      const href =
        (useEl && (useEl.getAttribute('href') || useEl.getAttribute('xlink:href'))) || '';
      const cls = typeof svg.className === 'string' ? svg.className : svg.getAttribute('class') || '';
      const clickable = svg.closest('button, [role="button"], span, div') || svg;
      if (!clickable || clickable === card) continue;

      if (/close|dislike|cancel|del|remove|shield/i.test(href) || /close|dislike/i.test(cls)) {
        if (isSafeCloseTarget(clickable)) return clickable;
      }

      // Check bottom-right or top-right small standalone icon button (matches screenshot's ×)
      if (cardRect && cardRect.width > 120 && typeof clickable.getBoundingClientRect === 'function') {
        const btnRect = clickable.getBoundingClientRect();
        const isSmall = btnRect.width > 0 && btnRect.width <= 36 && btnRect.height > 0 && btnRect.height <= 36;
        const nearRightEdge = btnRect.right >= cardRect.right - 48;
        const hasNoText = normalizeLabel(clickable.textContent) === '';
        if (isSmall && nearRightEdge && hasNoText && isSafeCloseTarget(clickable)) {
          return clickable;
        }
      }
    }

    return null;
  }

  function isLeafBadgeElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.children.length === 0) return true;
    if (el.children.length === 1) {
      const onlyChild = el.children[0];
      if (
        (onlyChild.tagName === 'SVG' || onlyChild.tagName === 'I' || onlyChild.tagName === 'IMG') &&
        normalizeLabel(onlyChild.textContent) === ''
      ) {
        return true;
      }
    }
    return false;
  }

  function getShadowHost(node) {
    const rootNode = typeof node.getRootNode === 'function' ? node.getRootNode() : null;
    if (rootNode && rootNode.host) {
      return rootNode.host;
    }
    return null;
  }

  function resolveKnownAdContainer(el) {
    if (!el || el.nodeType !== 1) return null;

    // 1. Prefer New Tieba's outer .virtual-list-item wrapper so no blank card shell remains
    const virtualItem = el.closest('.virtual-list-item');
    if (virtualItem && !isStructuralRoot(virtualItem)) {
      if (countNormalThreadLinks(virtualItem) === 0 || hasExplicitAdMarker(virtualItem)) {
        return virtualItem;
      }
    }

    // 2. Classic Tieba thread/post list item wrappers
    const classicItem = el.closest(
      '#thread_list > li, #thread_list > div, #j_p_postlist > .l_post, #j_p_postlist > div'
    );
    if (classicItem && !isStructuralRoot(classicItem)) {
      if (countNormalThreadLinks(classicItem) === 0 || hasExplicitAdMarker(classicItem)) {
        return classicItem;
      }
    }

    // 3. Walk up thin single-child wrappers (up to 3 levels)
    let cur = el;
    for (let depth = 0; depth < 3; depth += 1) {
      const parent = cur.parentElement;
      if (!parent || isStructuralRoot(parent)) break;
      if (parent.children.length === 1 && countNormalThreadLinks(parent) === 0) {
        cur = parent;
      } else {
        break;
      }
    }
    return cur;
  }

  function findHeuristicCardContainer(startEl) {
    if (!startEl || startEl.nodeType !== 1) return null;

    // If inside open Shadow DOM, hop to its host element in the light DOM first.
    const anchor = getShadowHost(startEl) || startEl;

    const virtualItem = anchor.closest('.virtual-list-item');
    if (virtualItem && !isStructuralRoot(virtualItem)) {
      return virtualItem;
    }

    const knownItem = anchor.closest(
      '#thread_list > li, #thread_list > div, #j_p_postlist > .l_post, #j_p_postlist > div, article'
    );
    if (knownItem && !isStructuralRoot(knownItem)) {
      return knownItem;
    }

    // Collect safe upward ancestor chain (below structural roots and before any /p/<id> container).
    const maxCardHeight = Math.max((root.innerHeight || 900) * 1.35, 1300);
    const chain = [];
    let cur = anchor;
    for (let depth = 0; depth < 12; depth += 1) {
      if (!cur || isStructuralRoot(cur)) break;
      if (countNormalThreadLinks(cur) > 0 && cur !== anchor) break;
      chain.push(cur);
      cur = cur.parentElement;
    }
    if (chain.length === 0) return null;

    // Rule 1 (Exact feed-list boundary): the node directly below a list container that holds
    // normal Tieba thread links (/p/<id>), while the node itself holds zero thread links.
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const candidate = chain[i];
      const parent = candidate.parentElement;
      if (parent && !isStructuralRoot(parent) && countNormalThreadLinks(parent) > 0) {
        return candidate;
      }
    }

    // Rule 2 (Repeating SPA feed item without <a> thread links): the outermost safe ancestor
    // whose parent has >= 2 sibling elements sharing the same non-empty className.
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const candidate = chain[i];
      const parent = candidate.parentElement;
      if (!parent || isStructuralRoot(parent)) continue;
      const cls = typeof candidate.className === 'string' ? candidate.className.trim() : '';
      if (!cls) continue;
      let sameClassCount = 0;
      for (const child of parent.children) {
        if (
          child.tagName === candidate.tagName &&
          typeof child.className === 'string' &&
          child.className.trim() === cls
        ) {
          sameClassCount += 1;
        }
      }
      if (sameClassCount >= 2) {
        return candidate;
      }
    }

    // Rule 3 (Standalone ad card fallback): outside feed lists, ONLY match an ancestor that
    // explicitly carries an ad-related class/id/attribute token so normal UI wrappers are never touched.
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const candidate = chain[i];
      if (!hasAdAttributeToken(candidate)) continue;
      if (typeof candidate.getBoundingClientRect === 'function') {
        const rect = candidate.getBoundingClientRect();
        if (rect.height > maxCardHeight) continue;
      }
      return candidate;
    }

    return null;
  }

  function extractAdPreview(card) {
    if (!card) return '未知广告';
    const raw = (card.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '图片/框架广告';
    // Remove boilerplate action words from preview for readability
    const cleaned = raw
      .replace(/\b(广告|查看|分享|评论|立即查看|立即下载)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const snippet = cleaned || raw;
    return snippet.length > 36 ? `${snippet.slice(0, 36)}…` : snippet;
  }

  function getEnabledSelectors(options) {
    const list = [];
    if (options.cleanFeedInlineAds !== false) {
      list.push(...FEED_INLINE_SELECTORS);
    }
    if (options.cleanPostInlineAds !== false) {
      list.push(...POST_INLINE_SELECTORS);
    }
    if (options.cleanAsideAndBottomAds !== false) {
      list.push(...ASIDE_BOTTOM_SELECTORS);
    }
    return list;
  }

  function buildStylesheetText(options) {
    const hiddenRule = `
      .${HIDDEN_CLASS} {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
        height: 0 !important;
        min-height: 0 !important;
        max-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        overflow: hidden !important;
        pointer-events: none !important;
      }
      .${CLICK_PENDING_CLASS} {
        opacity: 0 !important;
        transition: none !important;
      }
    `;

    const selectors = getEnabledSelectors(options);
    if (selectors.length === 0) {
      return hiddenRule;
    }

    if (options.mode === 'click_and_hide') {
      // Keep layout box measurable briefly so native × handlers work without flashing ads visually.
      return `
        ${hiddenRule}
        ${selectors.join(',\n')} {
          opacity: 0 !important;
        }
      `;
    }

    return `
      ${hiddenRule}
      ${selectors.join(',\n')} {
        display: none !important;
        visibility: hidden !important;
        height: 0 !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        overflow: hidden !important;
        pointer-events: none !important;
      }
    `;
  }

  function collectHeuristicAdCards(doc, options) {
    const found = new Map(); // cardEl -> ruleName
    if (!options.enableHeuristics) return found;

    // 1. Scan exact "广告" / "商业推广" / "推广" badge leaf elements (light DOM + open shadowRoots)
    const rootsToScan = [doc];
    const potentialShadowHosts = doc.querySelectorAll(
      '.virtual-list-item, [class*="ad"], [class*="feed"], [class*="card"]'
    );
    for (const host of potentialShadowHosts) {
      if (host.shadowRoot) {
        rootsToScan.push(host.shadowRoot);
      }
    }

    for (const scanRoot of rootsToScan) {
      const candidates = scanRoot.querySelectorAll('span, div, p, i, em, b, a, label, small');
      for (const el of candidates) {
        if (el.classList && el.classList.contains(HIDDEN_CLASS)) continue;
        if (el.closest && el.closest(`.${HIDDEN_CLASS}`)) continue;

        const raw = el.textContent || '';
        if (raw.length === 0 || raw.length > 16) continue;
        if (!isLeafBadgeElement(el)) continue;

        const label = normalizeLabel(raw);
        if (!ALL_AD_LABELS.has(label)) continue;

        // Exclude user-written post text, thread titles, and author nicknames
        if (el.closest && el.closest(EXCLUDED_BADGE_ANCESTOR_SELECTOR)) continue;

        const card = findHeuristicCardContainer(el);
        if (!card || isStructuralRoot(card)) continue;
        if (card.classList.contains(HIDDEN_CLASS)) continue;

        // Never hide interactive dialogs, forms, or report/filter menus.
        if (
          card.matches('form, nav, header, footer, [role="dialog"], [role="alertdialog"]') ||
          card.querySelector('input[type="radio"], input[type="checkbox"], textarea')
        ) {
          continue;
        }

        const threadLinkCount = countNormalThreadLinks(card);
        const explicitAd = hasExplicitAdMarker(card);

        // Veto normal Tieba threads unless they explicitly carry an ad marker
        if (threadLinkCount > 0 && !explicitAd) continue;

        const hasClose = Boolean(findCloseButton(card));
        const hasCta = hasCtaButton(card);
        const hasAdLink = hasAdNetworkUrl(card);
        const hasAdToken = hasAdAttributeToken(card) || hasAdAttributeToken(el);
        const hasRichCardContent = Boolean(
          card.querySelector('img, video, iframe') || (card.textContent || '').trim().length >= 12
        );

        const isStrongLabel = STRONG_AD_LABELS.has(label);
        const corroborated = isStrongLabel
          ? hasClose || hasCta || hasAdLink || hasAdToken || (threadLinkCount === 0 && hasRichCardContent)
          : hasClose || hasCta || hasAdLink || hasAdToken;

        if (corroborated && !found.has(card)) {
          const signals = [
            `badge:${label}`,
            hasClose ? 'close-btn' : null,
            hasCta ? 'cta' : null,
            hasAdLink ? 'ad-url' : null,
            hasAdToken ? 'ad-attr' : null,
          ].filter(Boolean);
          found.set(card, `heuristic(${signals.join('+')})`);
        }
      }
    }

    // 2. Scan strict ad-network iframes/links (catches image-only ads without text "广告")
    const adUrlSelector = AD_DOMAIN_PATTERNS.flatMap((domain) => [
      `iframe[src*="${domain}"]`,
      `a[href*="${domain}"]`,
    ]).join(', ');

    if (adUrlSelector) {
      let adUrlNodes = [];
      try {
        adUrlNodes = doc.querySelectorAll(adUrlSelector);
      } catch {
        adUrlNodes = [];
      }
      for (const node of adUrlNodes) {
        if (node.closest(`.${HIDDEN_CLASS}`)) continue;
        const rawUrl = node.getAttribute('href') || node.getAttribute('src') || '';
        if (!matchesAdDomain(rawUrl)) continue;
        const card = findHeuristicCardContainer(node);
        if (!card || isStructuralRoot(card)) continue;
        if (countNormalThreadLinks(card) > 0 && !hasExplicitAdMarker(card)) continue;
        if (!found.has(card)) {
          found.set(card, 'heuristic(ad-network-url)');
        }
      }
    }

    return found;
  }

  function createTiebaAdCleaner(ctx) {
    let options = {
      mode: 'hide',
      cleanFeedInlineAds: true,
      cleanPostInlineAds: true,
      cleanAsideAndBottomAds: true,
      enableHeuristics: true,
      debugLog: false,
    };

    let running = false;
    let observer = null;
    let rafHandle = null;
    let processedElements = new WeakSet();
    let hiddenElements = new Set();
    let totalCleaned = 0;
    let recentItems = [];
    const pendingTimers = new Set();

    function scheduleTimer(fn, ms) {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        fn();
      }, ms);
      pendingTimers.add(id);
      return id;
    }

    function clearPendingTimers() {
      for (const id of pendingTimers) {
        clearTimeout(id);
      }
      pendingTimers.clear();
    }

    function ensureStyleInjected() {
      const doc = root.document;
      if (!doc) return;
      const cssText = buildStylesheetText(options);
      let styleEl = doc.getElementById(STYLE_ID);
      if (!styleEl) {
        styleEl = doc.createElement('style');
        styleEl.id = STYLE_ID;
        styleEl.type = 'text/css';
        styleEl.textContent = cssText;
        (doc.head || doc.documentElement).appendChild(styleEl);
      } else if (styleEl.textContent !== cssText) {
        styleEl.textContent = cssText;
      }
    }

    function removeStyle() {
      const doc = root.document;
      if (!doc) return;
      const styleEl = doc.getElementById(STYLE_ID);
      if (styleEl) styleEl.remove();
    }

    function restoreHiddenElements() {
      const doc = root.document;
      const nodes = doc ? doc.querySelectorAll(`.${HIDDEN_CLASS}, .${CLICK_PENDING_CLASS}`) : [];
      for (const el of nodes) {
        el.classList.remove(HIDDEN_CLASS, CLICK_PENDING_CLASS);
        delete el.dataset.michaelAdHidden;
        delete el.dataset.michaelAdRule;
        delete el.dataset.michaelAdClicked;
      }
      hiddenElements.clear();
      processedElements = new WeakSet();
    }

    function recordCleaned(card, rule, actionLabel) {
      totalCleaned += 1;
      recentItems.unshift({
        rule,
        action: actionLabel,
        preview: extractAdPreview(card),
        timestamp: Date.now(),
      });
      if (recentItems.length > 20) {
        recentItems = recentItems.slice(0, 20);
      }
      ctx.log('已清理广告:', { rule, action: actionLabel, preview: recentItems[0].preview, card });
    }

    function hideCardElement(card, rule) {
      card.classList.remove(CLICK_PENDING_CLASS);
      card.classList.add(HIDDEN_CLASS);
      card.dataset.michaelAdHidden = '1';
      card.dataset.michaelAdRule = rule;
      hiddenElements.add(card);
    }

    function tryDismissFeedbackPopover() {
      const doc = root.document;
      if (!doc || !doc.body) return;
      const candidates = doc.querySelectorAll(
        '[class*="popover"] button, [class*="popover"] li, [class*="popover"] div, [class*="popover"] span, ' +
          '[class*="feedback"] button, [class*="feedback"] li, [class*="feedback"] div, [class*="feedback"] span, ' +
          '[class*="dislike"] button, [class*="dislike"] li, [class*="dislike"] div, [class*="dislike"] span, ' +
          '[role="menu"] [role="menuitem"]'
      );
      for (const el of candidates) {
        if (el.children.length > 1) continue;
        const text = normalizeLabel(el.textContent);
        if (FEEDBACK_DISMISS_LABELS.has(text) && isSafeCloseTarget(el)) {
          if (el.dataset.michaelFeedbackClicked) continue;
          el.dataset.michaelFeedbackClicked = '1';
          try {
            el.click();
            ctx.log('已自动确认关闭反馈选项:', text);
          } catch {
            // Ignore click errors on detached nodes.
          }
          return;
        }
      }
    }

    function applyActionToCard(card, rule) {
      if (!card || !card.isConnected) return false;
      if (processedElements.has(card)) {
        // Re-enforce hidden class if Tieba's SPA rewrote className on the same node.
        if (options.mode === 'hide' && !card.classList.contains(HIDDEN_CLASS)) {
          hideCardElement(card, rule);
        }
        return false;
      }

      processedElements.add(card);
      const mode = options.mode || 'hide';

      if (mode === 'remove') {
        recordCleaned(card, rule, 'remove');
        card.remove();
        return true;
      }

      if (mode === 'click_and_hide') {
        const closeBtn = findCloseButton(card);
        if (closeBtn) {
          card.classList.add(CLICK_PENDING_CLASS);
          card.dataset.michaelAdClicked = '1';
          recordCleaned(card, rule, 'click-x');
          try {
            closeBtn.click();
          } catch {
            // Fallback to hide below.
          }
          scheduleTimer(() => {
            if (!running) return;
            tryDismissFeedbackPopover();
          }, 60);
          scheduleTimer(() => {
            if (!running) return;
            if (card.isConnected) {
              hideCardElement(card, rule);
            }
          }, 150);
          return true;
        }
        // No safe × button found -> fall back immediately to hiding.
        hideCardElement(card, rule);
        recordCleaned(card, rule, 'hide-fallback');
        return true;
      }

      // Default mode: 'hide'
      hideCardElement(card, rule);
      recordCleaned(card, rule, 'hide');
      return true;
    }

    function scan(trigger = 'observer') {
      if (!running) return 0;
      const doc = root.document;
      if (!doc || !doc.documentElement) return 0;

      ensureStyleInjected();

      const matchedCards = new Map(); // cardEl -> ruleName

      // Layer 1: Known CSS selectors
      const selectors = getEnabledSelectors(options);
      for (const selector of selectors) {
        let nodes = [];
        try {
          nodes = doc.querySelectorAll(selector);
        } catch {
          // Skip selector if an older browser doesn't support :has()
          continue;
        }
        for (const node of nodes) {
          const card = resolveKnownAdContainer(node);
          if (!card || isStructuralRoot(card)) continue;
          if (!matchedCards.has(card)) {
            matchedCards.set(card, `selector(${selector})`);
          }
        }
      }

      // Layer 2: Heuristic detection for unknown/obfuscated inline ad cards
      if (options.cleanFeedInlineAds !== false || options.cleanPostInlineAds !== false) {
        const heuristicMatches = collectHeuristicAdCards(doc, options);
        for (const [card, rule] of heuristicMatches.entries()) {
          if (!matchedCards.has(card)) {
            matchedCards.set(card, rule);
          }
        }
      }

      // Deduplicate nested matches: if an ancestor is already matched, skip its descendants.
      const topLevelMatches = [];
      for (const [card, rule] of matchedCards.entries()) {
        let hasMatchedAncestor = false;
        let p = card.parentElement;
        while (p) {
          if (matchedCards.has(p)) {
            hasMatchedAncestor = true;
            break;
          }
          p = p.parentElement;
        }
        if (!hasMatchedAncestor) {
          topLevelMatches.push([card, rule]);
        }
      }

      // Recover any virtual-list item recycled into a normal thread (/p/<tid> without ad markers).
      for (const el of Array.from(hiddenElements)) {
        if (!el.isConnected) {
          hiddenElements.delete(el);
          continue;
        }
        if (!matchedCards.has(el) && countNormalThreadLinks(el) > 0 && !hasExplicitAdMarker(el)) {
          el.classList.remove(HIDDEN_CLASS, CLICK_PENDING_CLASS);
          delete el.dataset.michaelAdHidden;
          delete el.dataset.michaelAdRule;
          delete el.dataset.michaelAdClicked;
          hiddenElements.delete(el);
          processedElements.delete(el);
        }
      }

      let newlyCleaned = 0;
      for (const [card, rule] of topLevelMatches) {
        if (applyActionToCard(card, rule)) {
          newlyCleaned += 1;
        }
      }

      if (newlyCleaned > 0 || trigger === 'init' || trigger === 'manual' || trigger === 'navigate') {
        ctx.reportStats({ count: totalCleaned, recentItems }, trigger === 'manual');
      }

      return newlyCleaned;
    }

    function scheduleScan() {
      if (!running || rafHandle !== null) return;
      // Use a short timer instead of requestAnimationFrame so background tabs still
      // clean newly loaded ads immediately before the user switches to them.
      rafHandle = setTimeout(() => {
        rafHandle = null;
        scan('observer');
      }, 16);
    }

    function handleDomContentLoaded() {
      scan('dom-ready');
    }

    function handleWindowLoad() {
      scan('load');
    }

    function start(initialOptions) {
      options = { ...options, ...(initialOptions || {}) };
      running = true;

      ensureStyleInjected();
      scan('init');

      const doc = root.document;
      if (doc && doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', handleDomContentLoaded, { once: true });
      }
      if (typeof root.addEventListener === 'function') {
        root.addEventListener('load', handleWindowLoad, { once: true });
      }

      if (!observer && typeof MutationObserver === 'function' && doc && doc.documentElement) {
        observer = new MutationObserver((mutations) => {
          let relevant = false;
          for (const m of mutations) {
            if (m.type === 'childList' && m.addedNodes.length > 0) {
              for (const node of m.addedNodes) {
                if (node.nodeType === 1 && node.id !== STYLE_ID) {
                  relevant = true;
                  break;
                }
              }
            } else if (m.type === 'attributes') {
              relevant = true;
            }
            if (relevant) break;
          }
          if (relevant) {
            scheduleScan();
          }
        });
        observer.observe(doc.documentElement, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-key', 'dsp-data-track', 'ad-dom-img'],
        });
      }
    }

    function stop() {
      running = false;
      clearPendingTimers();

      if (rafHandle !== null) {
        clearTimeout(rafHandle);
        rafHandle = null;
      }

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      const doc = root.document;
      if (doc) {
        doc.removeEventListener('DOMContentLoaded', handleDomContentLoaded);
      }
      if (typeof root.removeEventListener === 'function') {
        root.removeEventListener('load', handleWindowLoad);
      }

      removeStyle();
      restoreHiddenElements();
      totalCleaned = 0;
      recentItems = [];
    }

    function updateOptions(nextOptions) {
      const prev = options;
      options = { ...options, ...(nextOptions || {}) };
      if (!running) return;

      // If cleaning scope narrowed or mode changed, cleanly restore hidden elements and re-scan
      // so toggled-off categories immediately reappear and new mode takes effect cleanly.
      const needsReset =
        prev.mode !== options.mode ||
        prev.cleanFeedInlineAds !== options.cleanFeedInlineAds ||
        prev.cleanPostInlineAds !== options.cleanPostInlineAds ||
        prev.cleanAsideAndBottomAds !== options.cleanAsideAndBottomAds ||
        prev.enableHeuristics !== options.enableHeuristics;

      if (needsReset) {
        clearPendingTimers();
        restoreHiddenElements();
        totalCleaned = 0;
        recentItems = [];
      }

      ensureStyleInjected();
      scan('manual');
    }

    function onNavigate() {
      if (!running) return;
      // Prune detached nodes from previous route and re-count currently connected ads.
      for (const el of Array.from(hiddenElements)) {
        if (!el.isConnected) {
          hiddenElements.delete(el);
        }
      }
      processedElements = new WeakSet();
      totalCleaned = 0;
      recentItems = [];
      // Re-count any hidden elements still connected on the page after a shallow URL update.
      for (const el of hiddenElements) {
        processedElements.add(el);
        recordCleaned(el, el.dataset.michaelAdRule || 'cached', options.mode || 'hide');
      }
      scan('navigate');
      scheduleTimer(() => scan('navigate'), 400);
      scheduleTimer(() => scan('navigate'), 1200);
    }

    return {
      start,
      stop,
      scan,
      updateOptions,
      onNavigate,
      getStats() {
        return { count: totalCleaned, recentItems: [...recentItems] };
      },
    };
  }

  // Register with Michael's content runtime if present.
  if (ns.Runtime && typeof ns.Runtime.registerModule === 'function') {
    ns.Runtime.registerModule('tieba-ad-cleaner', createTiebaAdCleaner);
  }

  // Export internals for testing and inspection.
  ns.TiebaAdCleaner = {
    STYLE_ID,
    HIDDEN_CLASS,
    FEED_INLINE_SELECTORS,
    POST_INLINE_SELECTORS,
    ASIDE_BOTTOM_SELECTORS,
    createTiebaAdCleaner,
    findCloseButton,
    findHeuristicCardContainer,
    collectHeuristicAdCards,
    resolveKnownAdContainer,
    extractAdPreview,
    isNormalThreadLink,
    matchesAdDomain,
  };
})(globalThis);
