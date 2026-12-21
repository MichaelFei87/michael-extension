(function initBilibiliAdCleaner(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  const STYLE_ID = 'michael-bili-ad-style';
  const HIDDEN_ATTR = 'data-michael-bili-hidden';
  const PENDING_ATTR = 'data-michael-bili-pending';
  const DISLIKED_ATTR = 'data-michael-bili-disliked';
  const RULE_ATTR = 'data-michael-bili-rule';
  const KEY_ATTR = 'data-michael-bili-key';
  const ROW_ATTR = 'data-michael-bili-row';
  const BACKFILL_ATTR = 'data-michael-bili-backfill';
  const AUTO_MENU_DATA_KEY = 'michaelBiliAutoMenu';

  const AD_DOMAIN_PATTERNS = [
    'cm.bilibili.com',
    'ad.bilibili.com',
    'pos.baidu.com',
    'cpro.baidu.com',
    'eclick.baidu.com',
    'gdt.qq.com',
    'e.qq.com',
  ];

  // Explicit grid/video ad card selectors across Bilibili homepage, channels, search, and detail sidebar.
  const VIDEO_CARD_SELECTOR = [
    '.bili-video-card',
    '.video-page-card-small',
    '.video-page-operator-card-small',
    '.video-page-game-card-small',
    '.bili-dyn-item',
  ].join(', ');

  // Explicit markers rendered exclusively on Bilibili ad cards.
  const EXPLICIT_CARD_AD_SELECTOR = [
    '.bili-video-card__info--ad',
    '.bili-video-card__info--ad-img',
    '.bili-video-card__info--creative-ad',
    '.bili-video-card__info--rcmd-text',
    '[data-is-ad="true"]',
    '[data-ad="true"]',
    '.ad-badge',
    '.bili-ad-tag',
  ].join(', ');

  // Non-grid banner, sidebar, detail-page, and floating ad containers.
  const PAGE_BANNER_SIDEBAR_AD_SELECTORS = [
    '.ad-report',
    '.video-card-ad-small',
    '.slide-ad-exp',
    '.ad-floor-exp',
    '.bili-ad-card',
    '.palette-button-adcard',
    '.palette-button-wrap .btn-ad',
    '[id^="slide_ad"]',
    '.activity-ad',
    '.banner-ad',
  ];

  const AD_BADGE_LABELS = new Set([
    '广告',
    'ad',
    '创作推广',
    '推广',
    '商业推广',
    '品牌广告',
    '品牌推广',
    '热门推广',
    '活动推广',
    '精选广告',
    '热推',
    '赞助',
    '商业内容',
  ]);

  // Preferred dislike option labels in priority order (lower index = higher priority).
  // Place specific content-level dislike labels before generic "不想看" so uploader-block options never win.
  const DISLIKE_PREFERRED_LABELS = [
    '不想看该内容',
    '不想看此内容',
    '不想看这个内容',
    '不想看此类内容',
    '不想看此广告',
    '内容不感兴趣',
    '不感兴趣',
    '不想看',
    '重复推荐',
    '屏蔽此广告',
    '隐藏此内容',
    '不看此内容',
    'not interested',
  ];

  const DISLIKE_FORBIDDEN_WORDS = [
    '投诉',
    '举报',
    '为什么',
    '了解',
    '查看',
    '详情',
    '下载',
    '打开',
    '购买',
    '安装',
    '抢购',
    '领取',
    '翻译',
    '看原文',
    '撤销',
    '稍后再看',
    '关注',
    '登录',
    '此up',
    'up主',
    '此作者',
    'feedback',
    'report',
    'complain',
    'translate',
    'undo',
  ];

  const DISLIKE_TRIGGER_SELECTOR = [
    '.bili-video-card__info--no-interest',
    '[class*="no-interest"][role="button"]',
    '[class*="more-btn"]',
    '[aria-label*="不想看"]',
    '[aria-label*="不感兴趣"]',
    '[title*="不想看"]',
    '[title*="不感兴趣"]',
  ].join(', ');

  const POPOVER_SELECTOR = '.bili-video-card__info--popover, .vui_popover-content';
  const POPOVER_PANEL_SELECTOR =
    '.bili-video-card__info--no-interest-panel, .bili-video-card__info--no-interest-panel--ad';

  const EXCLUDED_BADGE_ANCESTOR_SELECTOR = [
    '.bili-video-card__info--tit',
    '.bili-video-card__info--author',
    '.bili-video-card__no-interest',
    '.video-page-card-small .title',
    '.video-page-card-small .upname',
    '.video-page-operator-card-small .title',
    '.video-page-operator-card-small .upname',
    '.video-page-game-card-small .title',
    '.video-page-game-card-small .upname',
    '.bili-dyn-content',
    '.bili-dyn-item__author',
    '.bili-rich-text',
    'h1',
    'h2',
    'h3',
    'textarea',
    'input',
    'form',
    '[role="dialog"]',
    '[role="alertdialog"]',
  ].join(', ');

  // High-frequency non-ad subtrees (player timers, danmaku, comments, live chat) to ignore in MutationObserver.
  const IGNORED_MUTATION_ANCESTOR_SELECTOR = [
    POPOVER_SELECTOR,
    '#bilibili-player',
    '.bpx-player-container',
    '.bpx-player-dm-wrap',
    '.bilibili-player',
    '#commentapp',
    '.bili-comment',
    '.reply-list',
    '.comment-list',
    '.chat-history-list',
    '#chat-items',
  ].join(', ');

  const DYN_AD_TAG_SELECTOR = [
    '.bili-dyn-item__tag',
    '[class^="ad-tag" i]',
    '[class*=" ad-tag" i]',
    '[class*="-ad-tag" i]',
    '[class*="_ad-tag" i]',
    '[class*="official" i]',
  ].join(', ');

  const STRUCTURAL_ROOT_TAGS = new Set(['HTML', 'BODY', 'MAIN', 'NAV', 'HEADER', 'FOOTER']);
  const STRUCTURAL_ROOT_IDS = new Set(['app', 'i_cecream', 'biliMainHeader', 'mirror-vdcon']);

  function normalizeLabel(text) {
    if (!text) return '';
    return String(text)
      .replace(/[\u00a0\u200b-\u200d\u2060\ufeff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[\s·•|｜\-–—[\]【】()（）]+|[\s·•|｜\-–—[\]【】()（）]+$/g, '')
      .trim();
  }

  function normalizeButtonText(text) {
    if (!text) return '';
    return String(text)
      .replace(/[\u00a0\u200b-\u200d\u2060\ufeff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isStructuralRoot(el) {
    if (!el || el.nodeType !== 1) return true;
    if (STRUCTURAL_ROOT_TAGS.has(el.tagName)) return true;
    if (el.id && STRUCTURAL_ROOT_IDS.has(el.id)) return true;
    return false;
  }

  function isInsideDialogOrForm(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest && el.closest('[role="dialog"], [role="alertdialog"], .bili-modal, form')) {
      return true;
    }
    return false;
  }

  function isElementHiddenInsideCard(el, card) {
    let cur = el;
    while (cur && cur !== card) {
      if (cur.nodeType === 1) {
        if (cur.hidden || cur.getAttribute('aria-hidden') === 'true') return true;
        if (cur.style && cur.style.display === 'none') return true;
        if (typeof root.getComputedStyle === 'function') {
          try {
            if (root.getComputedStyle(cur).display === 'none') return true;
          } catch {
            // Ignore detached node errors.
          }
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function isVisibleElement(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (el.hidden) return false;
    if (el.style && el.style.display === 'none') return false;
    if (typeof root.getComputedStyle === 'function') {
      try {
        const cs = root.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      } catch {
        return false;
      }
    }
    return true;
  }

  function isLeafBadgeElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.children.length === 0) return true;
    if (el.children.length === 1) {
      const only = el.children[0];
      if (
        (only.tagName === 'SVG' || only.tagName === 'I' || only.tagName === 'IMG') &&
        normalizeLabel(only.textContent) === ''
      ) {
        return true;
      }
    }
    return false;
  }

  function matchesAdDomain(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('javascript:') ||
      trimmed.startsWith('#')
    ) {
      return false;
    }
    try {
      const base =
        root.location && /^https?:/i.test(root.location.href || '')
          ? root.location.href
          : 'https://www.bilibili.com/';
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
    const nodes = el.querySelectorAll('a[href], a[data-target-url], [data-target-url], iframe[src]');
    for (const node of nodes) {
      // Do not classify a normal dynamic post solely because user text or attached cards link out.
      if (node.closest('.bili-dyn-content, .bili-dyn-card-common, .bili-rich-text, .reply-list, .comment-list')) {
        continue;
      }
      const href = node.getAttribute('href') || '';
      const targetUrl = node.getAttribute('data-target-url') || '';
      const src = node.getAttribute('src') || '';
      if (matchesAdDomain(href) || matchesAdDomain(targetUrl) || matchesAdDomain(src)) {
        return true;
      }
    }
    return false;
  }

  function isAdLabelText(rawText) {
    const label = normalizeLabel(rawText);
    if (!label) return false;
    return AD_BADGE_LABELS.has(label) || AD_BADGE_LABELS.has(label.toLowerCase());
  }

  function isCardAlreadyDislikedInNativeUi(card) {
    if (!card || typeof card.querySelector !== 'function') return false;
    const mask = card.querySelector('.bili-video-card__no-interest');
    if (!mask) return false;
    return !isElementHiddenInsideCard(mask, card);
  }

  function classifyVideoCard(card, options = {}) {
    if (!card || card.nodeType !== 1 || isStructuralRoot(card)) return null;
    if (isInsideDialogOrForm(card)) return null;

    const useHeuristics = options.enableHeuristics !== false;

    // 1. Explicit ad attributes on the card itself
    if (card.getAttribute('data-is-ad') === 'true' || card.getAttribute('data-ad') === 'true') {
      return { rule: 'attr(data-is-ad)' };
    }

    // 2. Explicit Bilibili ad badge/marker classes (.bili-video-card__info--ad, --creative-ad, --rcmd-text, etc.)
    const explicitMarkers = card.querySelectorAll(EXPLICIT_CARD_AD_SELECTOR);
    for (const marker of explicitMarkers) {
      if (marker.closest(EXCLUDED_BADGE_ANCESTOR_SELECTOR)) continue;
      if (isElementHiddenInsideCard(marker, card)) continue;
      const cls = typeof marker.className === 'string' ? marker.className : '';
      const txt = normalizeLabel(marker.textContent);
      if (cls.includes('bili-video-card__info--rcmd-text')) {
        return { rule: txt ? `ad-rcmd(${txt})` : 'ad-rcmd(badge)' };
      }
      if (cls.includes('creative-ad')) return { rule: 'selector(creative-ad)' };
      if (cls.includes('info--ad')) return { rule: 'selector(info--ad)' };
      return { rule: txt ? `selector(${txt})` : 'selector(ad-marker)' };
    }

    // 3. Cover stats bar ad markers (exact production template of Bilibili laputa-home):
    //    - Normal videos put duration in `.bili-video-card__stats__duration` and stats icons inside `.bili-video-card__stats--left`.
    //    - Ad / Game-Ad cards put `<span class="bili-video-card__stats--text">广告</span>` directly under `.bili-video-card__stats`.
    //    - Creative-Ad cards (`card_type === 82`) put rocket icon `.bili-video-card__stats--icon` directly under `.bili-video-card__stats`.
    //    Check cheap class/text/duration predicates BEFORE calling getComputedStyle so normal cards incur 0 style lookups.
    const statsBar = card.querySelector('.bili-video-card__stats');
    if (statsBar) {
      for (const child of statsBar.children) {
        const cls =
          typeof child.className === 'string' ? child.className : child.getAttribute('class') || '';
        if (cls.includes('bili-video-card__stats--text') && isAdLabelText(child.textContent)) {
          if (!isElementHiddenInsideCard(child, card)) {
            return { rule: `stats-badge(${normalizeLabel(child.textContent)})` };
          }
        }
        if (cls.includes('bili-video-card__stats--icon')) {
          const hasDuration = Boolean(statsBar.querySelector('.bili-video-card__stats__duration'));
          if (!hasDuration && !isElementHiddenInsideCard(child, card)) {
            return { rule: 'stats-icon(creative-ad-rocket)' };
          }
        }
      }
    }

    // 4. Strict commercial / CM ad redirect URLs (cm.bilibili.com, ad.bilibili.com, etc.)
    if (hasAdNetworkUrl(card)) {
      return { rule: 'ad-url(cm.bilibili.com)' };
    }

    // 5. Bilibili homepage ad-loc marker `data-mod="extension"` corroborated by ad structural signals
    //    (no normal duration, or disable-hover ad owner, or game-ad non-anchor cover).
    const extLink = card.querySelector('[data-mod="extension"]');
    if (extLink) {
      const hasDuration = Boolean(card.querySelector('.bili-video-card__stats__duration'));
      const hasDisableHoverOwner = Boolean(card.querySelector('.bili-video-card__info--owner.disable-hover'));
      const isGameAdCover = Boolean(card.querySelector('div.bili-video-card__image--link'));
      if (!hasDuration || hasDisableHoverOwner || isGameAdCover) {
        return { rule: 'spm(data-mod=extension)' };
      }
    }

    // 6. Dynamic feed (t.bilibili.com) explicit ad tag
    if (card.classList.contains('bili-dyn-item')) {
      const dynTags = card.querySelectorAll(DYN_AD_TAG_SELECTOR);
      for (const tag of dynTags) {
        if (!isAdLabelText(tag.textContent)) continue;
        if (tag.closest(EXCLUDED_BADGE_ANCESTOR_SELECTOR)) continue;
        if (isElementHiddenInsideCard(tag, card)) continue;
        return { rule: `dyn-tag(${normalizeLabel(tag.textContent)})` };
      }
    }

    // 7. Heuristic fallback: exact "广告" / "创作推广" / "商业推广" badge inside card stats or info-bottom.
    //    Check cheap string/class filters FIRST so normal cards incur ZERO getComputedStyle() calls.
    if (useHeuristics) {
      const badgeScopes = card.querySelectorAll(
        '.bili-video-card__info--bottom, .bili-video-card__mask, .video-page-card-small .info, .video-page-operator-card-small .info, .video-page-game-card-small .info'
      );
      for (const scope of badgeScopes) {
        const leaves = scope.querySelectorAll('span, div, i, em, b, a, svg, img');
        for (const el of leaves) {
          if (el.tagName === 'IMG' || el.tagName === 'SVG') {
            const altTitle =
              el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('aria-label') || '';
            const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
            if (
              !isAdLabelText(altTitle) &&
              !/(?:^|[-_\s])(ad-img|creative-ad|ad-icon)(?:$|[-_\s])/i.test(cls)
            ) {
              continue;
            }
            if (el.closest(EXCLUDED_BADGE_ANCESTOR_SELECTOR)) continue;
            if (isElementHiddenInsideCard(el, card)) continue;
            return { rule: `heuristic(icon:${normalizeLabel(altTitle) || 'ad'})` };
          }

          const raw = el.textContent || '';
          if (raw.length === 0 || raw.length > 14) continue;
          if (!isLeafBadgeElement(el)) continue;
          if (!isAdLabelText(raw)) continue;
          if (el.closest(EXCLUDED_BADGE_ANCESTOR_SELECTOR)) continue;
          if (isElementHiddenInsideCard(el, card)) continue;
          return { rule: `heuristic(badge:${normalizeLabel(raw)})` };
        }
      }
    }

    return null;
  }

  function resolveCardContainer(card) {
    if (!card || card.nodeType !== 1) return null;
    if (card.classList.contains('bili-video-card')) {
      const feedCard = card.closest('.feed-card');
      if (
        feedCard &&
        !isStructuralRoot(feedCard) &&
        feedCard.querySelectorAll('.bili-video-card').length === 1
      ) {
        return feedCard;
      }
      const biliFeedCard = card.closest('.bili-feed-card');
      if (
        biliFeedCard &&
        !isStructuralRoot(biliFeedCard) &&
        biliFeedCard.querySelectorAll('.bili-video-card').length === 1
      ) {
        return biliFeedCard;
      }
      // Search pages (search.bilibili.com) wrap each .bili-video-card in a single-card .col_* flex column.
      const parent = card.parentElement;
      if (
        parent &&
        !isStructuralRoot(parent) &&
        parent.matches('[class^="col_"], [class*=" col_"]') &&
        parent.parentElement &&
        parent.parentElement.matches('.video-list, .row') &&
        parent.querySelectorAll('.bili-video-card').length === 1
      ) {
        return parent;
      }
    }
    return card;
  }

  function isHeroSpanGridItem(el, cs) {
    if (!el || el.nodeType !== 1) return false;
    if (el.matches('.recommended-swipe, .home-resource-slot')) return true;
    if (!cs) return false;
    const gr = `${cs.gridRowStart || ''}/${cs.gridRowEnd || ''}`;
    const gc = `${cs.gridColumnStart || ''}/${cs.gridColumnEnd || ''}`;
    return /(?:^1\/3$|span\s*2)/i.test(gr) && /(?:^1\/3$|span\s*2)/i.test(gc);
  }

  function getGridColumnCount(container) {
    if (container && typeof root.getComputedStyle === 'function') {
      try {
        const raw = (root.getComputedStyle(container).gridTemplateColumns || '').trim();
        if (raw && raw !== 'none') {
          const tracks = raw.split(/\s+/).filter(Boolean);
          if (tracks.length >= 2 && tracks.every((t) => /^\d/.test(t))) {
            return tracks.length;
          }
        }
      } catch {
        // Fall through to viewport width heuristic.
      }
    }
    return (root.innerWidth || 1440) >= 1400 ? 5 : 4;
  }

  function getGridItemColSpan(cs, cols) {
    if (!cs) return 1;
    const start = String(cs.gridColumnStart || '').trim();
    const end = String(cs.gridColumnEnd || '').trim();
    const spanMatch = start.match(/^span\s+(\d+)$/i) || end.match(/^span\s+(\d+)$/i);
    if (spanMatch) {
      return Math.max(1, Math.min(cols, Number(spanMatch[1]) || 1));
    }
    const sNum = Number(start);
    const eNum = Number(end);
    if (Number.isInteger(sNum) && Number.isInteger(eNum) && eNum > sNum) {
      return Math.max(1, Math.min(cols, eNum - sNum));
    }
    return 1;
  }

  /**
   * Re-assign row spacing attributes on Bilibili's homepage floor-aside grid based on VISIBLE
   * slot indices instead of raw DOM :nth-of-type indices, and promote spare head-batch `.feed-card`
   * items when hidden ads would otherwise leave Bilibili's `:nth-of-type(n+9/n+12)` rules hiding
   * valid "换一换" cards.
   */
  function syncFloorAsideGridLayout(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return;
    const containers = doc.querySelectorAll('.recommended-container_floor-aside .container');
    for (const container of containers) {
      const cols = getGridColumnCount(container);
      const children = Array.from(container.children);
      let hasHeroSpan = false;
      let hasFloorCard = false;
      let hiddenHeadFeedCount = 0;

      for (const child of children) {
        let cs = null;
        if (typeof root.getComputedStyle === 'function') {
          try {
            cs = root.getComputedStyle(child);
          } catch {
            cs = null;
          }
        }
        const hiddenByExt = child.getAttribute(HIDDEN_ATTR) === '1';
        const hiddenByCss = Boolean(child.hidden || (cs && cs.display === 'none'));
        const outOfFlow = Boolean(cs && (cs.position === 'absolute' || cs.position === 'fixed'));

        if (!hasHeroSpan && !hiddenByExt && !hiddenByCss && !outOfFlow && isHeroSpanGridItem(child, cs)) {
          hasHeroSpan = true;
        }
        if (child.classList.contains('floor-single-card') && !hiddenByExt && !hiddenByCss) {
          hasFloorCard = true;
        }
        if (child.classList.contains('feed-card') && hiddenByExt) {
          hiddenHeadFeedCount += 1;
        }
      }

      // When ads are hidden in the head-batch .feed-card items, unhide spare .feed-card items
      // (normally hidden by Bilibili's .feed-card:nth-of-type(n+9/n+12)) so Rows 1-3 stay filled
      // with refreshable "换一换" cards and .floor-single-card stays anchored on the right edge.
      const headFeedQuota = hasHeroSpan
        ? Math.max(0, (cols - 2) * 2 + (hasFloorCard ? cols - 1 : cols))
        : 0;
      let keptFeedCount = 0;
      for (const child of children) {
        if (!child.classList.contains('feed-card')) {
          if (child.hasAttribute(BACKFILL_ATTR)) child.removeAttribute(BACKFILL_ATTR);
          continue;
        }
        if (child.getAttribute(HIDDEN_ATTR) === '1') {
          if (child.hasAttribute(BACKFILL_ATTR)) child.removeAttribute(BACKFILL_ATTR);
          continue;
        }
        keptFeedCount += 1;
        const shouldBackfill = hiddenHeadFeedCount > 0 && headFeedQuota > 0 && keptFeedCount <= headFeedQuota;
        if (shouldBackfill) {
          if (child.getAttribute(BACKFILL_ATTR) !== '1') {
            child.setAttribute(BACKFILL_ATTR, '1');
          }
        } else if (child.hasAttribute(BACKFILL_ATTR)) {
          child.removeAttribute(BACKFILL_ATTR);
        }
      }

      const visibleEntries = [];
      let detectedHero = false;

      for (const child of children) {
        let cs = null;
        if (typeof root.getComputedStyle === 'function') {
          try {
            cs = root.getComputedStyle(child);
          } catch {
            cs = null;
          }
        }
        const hiddenByExt = child.getAttribute(HIDDEN_ATTR) === '1';
        const backfilled = child.getAttribute(BACKFILL_ATTR) === '1';
        const hiddenByCss = !backfilled && Boolean(child.hidden || (cs && cs.display === 'none'));
        const outOfFlow = Boolean(cs && (cs.position === 'absolute' || cs.position === 'fixed'));

        if (hiddenByExt || hiddenByCss || outOfFlow) {
          if (child.hasAttribute(ROW_ATTR)) child.removeAttribute(ROW_ATTR);
          continue;
        }

        if (!detectedHero && isHeroSpanGridItem(child, cs)) {
          detectedHero = true;
          if (child.hasAttribute(ROW_ATTR)) child.removeAttribute(ROW_ATTR);
          continue;
        }

        visibleEntries.push({ el: child, colSpan: getGridItemColSpan(cs, cols) });
      }

      // Alongside the 2x2 hero carousel, Row 1 & Row 2 hold (cols - 2) * 2 slots (margin-top: 0),
      // Row 3 holds `cols` slots (margin-top: 40px), and Row 4+ hold the rest (24px / 22px).
      const topSlots = detectedHero ? Math.max(0, (cols - 2) * 2) : cols * 2;
      const row3End = topSlots + cols;
      let slotCursor = 0;

      for (const entry of visibleEntries) {
        const desiredRow = !detectedHero
          ? 'top'
          : slotCursor < topSlots
            ? 'top'
            : slotCursor < row3End
              ? 'row3'
              : 'rest';
        if (entry.el.getAttribute(ROW_ATTR) !== desiredRow) {
          entry.el.setAttribute(ROW_ATTR, desiredRow);
        }
        slotCursor += entry.colSpan;
      }
    }
  }

  function isSafeMenuControl(el) {
    if (!el || el.nodeType !== 1) return false;
    // Never click an external navigation link (prevents accidentally opening ad URLs!).
    const enclosingLink = el.closest('a[href]');
    if (enclosingLink) {
      const href = (enclosingLink.getAttribute('href') || '').trim();
      if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
        return false;
      }
    }
    const text = normalizeButtonText(el.textContent).toLowerCase();
    if (text.length > 24) return false;
    for (const word of DISLIKE_FORBIDDEN_WORDS) {
      if (text.includes(word)) return false;
    }
    return true;
  }

  function findDislikeTrigger(card) {
    if (!card || typeof card.querySelectorAll !== 'function') return null;
    const candidates = card.querySelectorAll(DISLIKE_TRIGGER_SELECTOR);
    for (const el of candidates) {
      if (el.closest('.bili-video-card__no-interest')) continue;
      if (isSafeMenuControl(el)) return el;
    }
    return null;
  }

  function scoreDislikeOptionText(rawText) {
    const text = normalizeButtonText(rawText);
    if (!text) return -1;
    const lower = text.toLowerCase();
    for (const forbidden of DISLIKE_FORBIDDEN_WORDS) {
      if (lower.includes(forbidden)) return -1;
    }
    for (let i = 0; i < DISLIKE_PREFERRED_LABELS.length; i += 1) {
      const target = DISLIKE_PREFERRED_LABELS[i];
      if (lower === target || lower.includes(target)) {
        return DISLIKE_PREFERRED_LABELS.length - i;
      }
    }
    return 0;
  }

  function findDislikeOptionInPopover(popoverEl) {
    if (!popoverEl || typeof popoverEl.querySelectorAll !== 'function') return null;

    // Priority 1: Ad feedback secondary_panel buttons (`.bili-video-card__info--no-interest-panel--ad .btn-wrapper .btn`)
    // Every button here invokes Bilibili's native `handleAdFeedback({ reason_id, text })` (never opens a modal).
    const adFeedbackButtons = Array.from(
      popoverEl.querySelectorAll(
        '.bili-video-card__info--no-interest-panel--ad .btn-wrapper .btn, ' +
          '.bili-video-card__info--no-interest-panel--ad .btn-wrapper button'
      )
    ).filter((el) => isVisibleElement(el) && isSafeMenuControl(el));

    if (adFeedbackButtons.length > 0) {
      let bestBtn = null;
      let bestScore = -1;
      for (const btn of adFeedbackButtons) {
        const score = scoreDislikeOptionText(btn.textContent);
        if (score > bestScore) {
          bestScore = score;
          bestBtn = btn;
        }
      }
      return bestBtn || adFeedbackButtons[0];
    }

    // Priority 2: Standard no-interest menu items (`.bili-video-card__info--no-interest-panel--item`)
    const standardItems = Array.from(
      popoverEl.querySelectorAll('.bili-video-card__info--no-interest-panel--item')
    ).filter((el) => isVisibleElement(el) && isSafeMenuControl(el));

    if (standardItems.length > 0) {
      let bestItem = null;
      let bestScore = 0;
      for (const item of standardItems) {
        const score = scoreDislikeOptionText(item.textContent);
        if (score > bestScore) {
          bestScore = score;
          bestItem = item;
        }
      }
      if (bestItem) return bestItem;
    }

    // Priority 3: Generic safe button/item inside the popover matching explicit "不想看/不感兴趣" text
    // (explicitly excludes `.option-style .option` complaint/info links unless text explicitly says 不想看/不感兴趣).
    const genericCandidates = Array.from(
      popoverEl.querySelectorAll('button, [role="menuitem"], [role="button"], .btn, li, div')
    ).filter((el) => el.children.length <= 1 && isVisibleElement(el) && isSafeMenuControl(el));

    let bestGeneric = null;
    let bestGenericScore = 0;
    for (const el of genericCandidates) {
      const score = scoreDislikeOptionText(el.textContent);
      if (score > bestGenericScore) {
        bestGenericScore = score;
        bestGeneric = el;
      }
    }
    return bestGeneric;
  }

  function getCardStableKey(container, videoCard, rule) {
    const scope = videoCard || container;
    if (!scope) return '';
    const link = scope.querySelector(
      '.bili-video-card__info--tit a[href], a.bili-video-card__image--link[href], a[data-target-url], a[href]'
    );
    const url = (link && (link.getAttribute('href') || link.getAttribute('data-target-url'))) || '';
    const titleEl = scope.querySelector('.bili-video-card__info--tit, .title');
    const title = normalizeButtonText(
      titleEl && (titleEl.getAttribute('title') || titleEl.textContent)
    );
    if (url || title) {
      return `card:${url}|${title}`;
    }
    const id = scope.id || (container && container.id) || '';
    const head = normalizeButtonText(scope.textContent).slice(0, 48);
    if (id || head) {
      return `fallback:${rule}|${id}|${head}`;
    }
    const parent = container && container.parentElement;
    const siblingIdx = parent ? Array.prototype.indexOf.call(parent.children, container) : -1;
    return `fallback:${rule}|idx:${siblingIdx}`;
  }

  function extractCardPreview(el) {
    if (!el) return 'B 站广告卡片';
    const titleEl = el.querySelector(
      '.bili-video-card__info--tit a, .bili-video-card__info--tit, .title, .bili-dyn-content'
    );
    const authorEl = el.querySelector('.bili-video-card__info--author, .upname');
    const title = normalizeButtonText(
      titleEl && (titleEl.getAttribute('title') || titleEl.textContent)
    );
    const author = normalizeButtonText(
      authorEl && (authorEl.getAttribute('title') || authorEl.textContent)
    );
    const raw = title || author || normalizeButtonText(el.textContent);
    const cleaned = raw
      .replace(/(?:^|\s)(广告|创作推广|推广|不感兴趣|撤销|将减少此类内容推荐)(?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const snippet = cleaned || 'B 站广告卡片';
    return snippet.length > 36 ? `${snippet.slice(0, 36)}…` : snippet;
  }

  function buildStylesheetText(options) {
    const baseRules = `
      [${HIDDEN_ATTR}="1"] {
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
      [${PENDING_ATTR}="1"] {
        opacity: 0 !important;
        pointer-events: none !important;
        transition: none !important;
      }
      /* Prevent any brief visual flash of the auto-triggered ... menu while clicking "不想看该内容". */
      html[data-michael-bili-auto-menu="1"] .bili-video-card__info--popover {
        opacity: 0 !important;
        pointer-events: none !important;
        transition: none !important;
      }
    `;

    const floorAsideLayoutRules =
      options.cleanFeedGridAds !== false
        ? `
      /* Neutralize Bilibili's DOM-index :nth-of-type / :first-of-type margin-top rules on the
         homepage floor-aside grid so reflowed cards never inherit a mismatched row's margin-top. */
      .recommended-container_floor-aside .container > .feed-card[${BACKFILL_ATTR}="1"]:not([${HIDDEN_ATTR}="1"]) {
        display: block !important;
      }
      .recommended-container_floor-aside .container > *:not([${ROW_ATTR}]) {
        margin-top: 0 !important;
      }
      .recommended-container_floor-aside .container > [${ROW_ATTR}="top"] {
        margin-top: 0 !important;
      }
      .recommended-container_floor-aside .container > [${ROW_ATTR}="row3"] {
        margin-top: 40px !important;
      }
      .recommended-container_floor-aside .container > [${ROW_ATTR}="rest"] {
        margin-top: 40px !important;
      }
      .recommended-container_floor-aside .container.is-version8 > [${ROW_ATTR}="rest"] {
        margin-top: 24px !important;
      }
      @media (max-width: 1399.9px) {
        .recommended-container_floor-aside .container.is-version8 > [${ROW_ATTR}="rest"] {
          margin-top: 22px !important;
        }
      }
    `
        : '';

    const staticSelectors = [];
    if (options.cleanPageBannerAndSidebarAds !== false) {
      staticSelectors.push(...PAGE_BANNER_SIDEBAR_AD_SELECTORS);
    }

    if (options.cleanFeedGridAds !== false && options.mode !== 'dislike_and_hide') {
      const cardShells =
        ':is(.feed-card, .bili-feed-card, .bili-video-card, .video-list > [class^="col_"], .video-list > [class*=" col_"])';
      staticSelectors.push(
        `${cardShells}:has(.bili-video-card__info--ad, .bili-video-card__info--creative-ad, .bili-video-card__info--rcmd-text, [data-is-ad="true"])`,
        `${cardShells}:has(.bili-video-card__stats:not(:has(.bili-video-card__stats__duration)) > .bili-video-card__stats--icon)`,
        `${cardShells}:has(div.bili-video-card__image--link:has(.bili-video-card__stats > .bili-video-card__stats--text))`,
        '.bili-video-card[data-is-ad="true"]'
      );
    }

    if (staticSelectors.length === 0) {
      return `${baseRules}${floorAsideLayoutRules}`;
    }

    return `
      ${baseRules}
      ${floorAsideLayoutRules}
      ${staticSelectors.join(',\n')} {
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

  function createBilibiliAdCleaner(ctx) {
    let options = {
      mode: 'hide',
      hideAfterDislike: true,
      cleanFeedGridAds: true,
      cleanPageBannerAndSidebarAds: true,
      enableHeuristics: true,
      debugLog: false,
    };

    let running = false;
    let runGeneration = 0;
    let activeQueueGeneration = 0;
    let observer = null;
    let scanTimer = null;
    let resizeTimer = null;
    let countedKeys = new Set();
    let queuedOrDislikedKeys = new Set();
    let dislikeQueue = [];
    let totalCleaned = 0;
    let recentItems = [];
    const pendingTimers = new Map(); // id -> optional cancel callback

    function scheduleTimer(fn, ms, onCancel = null) {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        fn();
      }, ms);
      pendingTimers.set(id, onCancel);
      return id;
    }

    function waitMs(ms) {
      return new Promise((resolve) => {
        scheduleTimer(resolve, ms, resolve);
      });
    }

    function clearPendingTimers() {
      const entries = Array.from(pendingTimers.entries());
      pendingTimers.clear();
      for (const [id, onCancel] of entries) {
        clearTimeout(id);
        if (typeof onCancel === 'function') {
          onCancel();
        }
      }
    }

    function setAutoMenuFlag(active) {
      const doc = root.document;
      if (!doc || !doc.documentElement) return;
      if (active) {
        doc.documentElement.dataset[AUTO_MENU_DATA_KEY] = '1';
      } else {
        delete doc.documentElement.dataset[AUTO_MENU_DATA_KEY];
      }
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

    function unmarkElement(el) {
      if (!el || el.nodeType !== 1) return;
      if (el.hasAttribute(HIDDEN_ATTR)) el.removeAttribute(HIDDEN_ATTR);
      if (el.hasAttribute(PENDING_ATTR)) el.removeAttribute(PENDING_ATTR);
      if (el.hasAttribute(DISLIKED_ATTR)) el.removeAttribute(DISLIKED_ATTR);
      if (el.hasAttribute(RULE_ATTR)) el.removeAttribute(RULE_ATTR);
      if (el.hasAttribute(KEY_ATTR)) el.removeAttribute(KEY_ATTR);
    }

    function restoreHiddenElements() {
      const doc = root.document;
      if (!doc) return;
      const nodes = doc.querySelectorAll(
        `[${HIDDEN_ATTR}], [${PENDING_ATTR}], [${DISLIKED_ATTR}], [${RULE_ATTR}], [${KEY_ATTR}], [${ROW_ATTR}], [${BACKFILL_ATTR}]`
      );
      for (const el of nodes) {
        unmarkElement(el);
        if (el.hasAttribute(ROW_ATTR)) el.removeAttribute(ROW_ATTR);
        if (el.hasAttribute(BACKFILL_ATTR)) el.removeAttribute(BACKFILL_ATTR);
      }
    }

    function recordCleaned(el, rule, actionLabel, stableKey, previewOverride = null) {
      if (countedKeys.has(stableKey)) return false;
      countedKeys.add(stableKey);
      totalCleaned += 1;
      recentItems.unshift({
        rule,
        action: actionLabel,
        preview: previewOverride || extractCardPreview(el),
        timestamp: Date.now(),
      });
      if (recentItems.length > 20) {
        recentItems = recentItems.slice(0, 20);
      }
      ctx.log('已处理 B 站广告:', {
        rule,
        action: actionLabel,
        preview: recentItems[0].preview,
        el,
      });
      ctx.reportStats({ count: totalCleaned, recentItems }, false);
      return true;
    }

    function hideContainer(el, rule, stableKey) {
      if (!el || !el.isConnected) return;
      if (el.hasAttribute(PENDING_ATTR)) el.removeAttribute(PENDING_ATTR);
      if (el.getAttribute(HIDDEN_ATTR) !== '1') el.setAttribute(HIDDEN_ATTR, '1');
      if (el.getAttribute(RULE_ATTR) !== rule) el.setAttribute(RULE_ATTR, rule);
      if (el.getAttribute(KEY_ATTR) !== stableKey) el.setAttribute(KEY_ATTR, stableKey);
    }

    function dispatchHoverEnter(target) {
      if (!target) return;
      try {
        if (typeof root.MouseEvent === 'function') {
          target.dispatchEvent(new root.MouseEvent('mouseenter', { bubbles: false, cancelable: true }));
          target.dispatchEvent(new root.MouseEvent('mouseover', { bubbles: true, cancelable: true }));
        }
        if (typeof root.PointerEvent === 'function') {
          target.dispatchEvent(new root.PointerEvent('pointerenter', { bubbles: false, cancelable: true }));
          target.dispatchEvent(new root.PointerEvent('pointerover', { bubbles: true, cancelable: true }));
        }
      } catch {
        // Ignore synthetic event errors in minimal test contexts.
      }
    }

    function dispatchHoverLeave(target) {
      if (!target) return;
      try {
        if (typeof root.MouseEvent === 'function') {
          target.dispatchEvent(new root.MouseEvent('mouseleave', { bubbles: false, cancelable: true }));
          target.dispatchEvent(new root.MouseEvent('mouseout', { bubbles: true, cancelable: true }));
        }
        if (typeof root.PointerEvent === 'function') {
          target.dispatchEvent(new root.PointerEvent('pointerleave', { bubbles: false, cancelable: true }));
          target.dispatchEvent(new root.PointerEvent('pointerout', { bubbles: true, cancelable: true }));
        }
      } catch {
        // Ignore synthetic event errors.
      }
    }

    function getVisiblePopovers(doc) {
      if (!doc) return [];
      return Array.from(doc.querySelectorAll(POPOVER_SELECTOR)).filter(
        (el) => isVisibleElement(el) && Boolean(el.querySelector(POPOVER_PANEL_SELECTOR) || el.matches(POPOVER_PANEL_SELECTOR))
      );
    }

    function isUserHoveringAnotherMenu(doc, targetTrigger) {
      const openPopovers = getVisiblePopovers(doc);
      if (openPopovers.length > 0) return true;
      const activeTriggers = doc.querySelectorAll('.bili-video-card__info--no-interest.active');
      for (const t of activeTriggers) {
        if (t !== targetTrigger) return true;
      }
      return false;
    }

    async function performNativeDislikeOnCard(item, generation) {
      const { container, videoCard, rule, stableKey, preview } = item;
      const doc = root.document;
      if (!running || generation !== runGeneration || !doc || !container.isConnected || !videoCard.isConnected) {
        return;
      }

      // Abort if Bilibili's "换一换" already recycled this .feed-card for a different video.
      if (getCardStableKey(container, videoCard, rule) !== stableKey) {
        return;
      }

      // Skip re-clicking if Bilibili's native no-interest mask is already active.
      if (isCardAlreadyDislikedInNativeUi(videoCard)) {
        container.removeAttribute(PENDING_ATTR);
        container.setAttribute(DISLIKED_ATTR, '1');
        container.setAttribute(KEY_ATTR, stableKey);
        if (options.hideAfterDislike !== false) {
          hideContainer(container, rule, stableKey);
          syncFloorAsideGridLayout(doc);
        }
        recordCleaned(container, rule, 'dislike', stableKey, preview);
        return;
      }

      const wrap = videoCard.querySelector('.bili-video-card__wrap') || videoCard;
      const trigger = findDislikeTrigger(videoCard);

      if (!trigger) {
        hideContainer(container, rule, stableKey);
        syncFloorAsideGridLayout(doc);
        recordCleaned(container, rule, 'hide-fallback', stableKey, preview);
        return;
      }

      // Respect a user manually interacting with another video's menu: wait briefly before proceeding.
      for (let retry = 0; retry < 8; retry += 1) {
        if (!running || generation !== runGeneration || !container.isConnected) return;
        if (!isUserHoveringAnotherMenu(doc, trigger)) break;
        await waitMs(250);
      }

      if (!running || generation !== runGeneration || !container.isConnected) return;
      if (getCardStableKey(container, videoCard, rule) !== stableKey) return;

      if (isUserHoveringAnotherMenu(doc, trigger)) {
        // Still busy with user's manual menu; silently hide to avoid interfering with user.
        hideContainer(container, rule, stableKey);
        syncFloorAsideGridLayout(doc);
        recordCleaned(container, rule, 'hide-fallback', stableKey, preview);
        return;
      }

      let disliked = false;
      setAutoMenuFlag(true);
      try {
        // Step 1: Hover the card wrapper so Vue sets isHoverCard = true and shows the bottom-right ... button.
        dispatchHoverEnter(wrap);
        await waitMs(70);
        if (!running || generation !== runGeneration || !container.isConnected) return;

        // Step 2: Hover the bottom-right ... button (Bilibili VPopover uses trigger="hover").
        dispatchHoverEnter(trigger);

        let targetPopover = null;
        let clickFallbackAttempted = false;

        for (let attempt = 0; attempt < 9; attempt += 1) {
          await waitMs(50);
          if (!running || generation !== runGeneration || !container.isConnected) return;

          const popovers = getVisiblePopovers(doc);
          if (popovers.length > 0) {
            // Prefer the popover containing an ad panel, or the most recently mounted visible popover.
            targetPopover =
              popovers.find((p) => p.querySelector('.bili-video-card__info--no-interest-panel--ad')) ||
              popovers[popovers.length - 1];
            break;
          }

          // Fallback for pages/versions where ... opens on click instead of hover.
          if (attempt === 3 && !clickFallbackAttempted && isSafeMenuControl(trigger)) {
            clickFallbackAttempted = true;
            try {
              trigger.click();
            } catch {
              // Ignore click errors.
            }
          }
        }

        // Step 3: Select "不想看该内容" / "不感兴趣" inside the opened popover.
        if (targetPopover) {
          const optionBtn = findDislikeOptionInPopover(targetPopover);
          if (optionBtn) {
            try {
              optionBtn.click();
              disliked = true;
            } catch {
              disliked = false;
            }
          }
        }
      } finally {
        dispatchHoverLeave(trigger);
        dispatchHoverLeave(wrap);
        setAutoMenuFlag(false);
      }

      if (!running || generation !== runGeneration) return;
      if (!container.isConnected || getCardStableKey(container, videoCard, rule) !== stableKey) return;

      if (disliked) {
        // Allow Bilibili's click-ad-block / click-nointerest Vue handler to fire cleanly.
        await waitMs(120);
        if (!running || generation !== runGeneration) return;
        if (!container.isConnected || getCardStableKey(container, videoCard, rule) !== stableKey) return;

        container.removeAttribute(PENDING_ATTR);
        container.setAttribute(DISLIKED_ATTR, '1');
        container.setAttribute(RULE_ATTR, rule);
        container.setAttribute(KEY_ATTR, stableKey);
        if (options.hideAfterDislike !== false) {
          hideContainer(container, rule, stableKey);
          syncFloorAsideGridLayout(doc);
        }
        recordCleaned(container, rule, 'dislike', stableKey, preview);
      } else {
        // If no dislike menu/option appeared, reliably fall back to hiding the ad card.
        hideContainer(container, rule, stableKey);
        syncFloorAsideGridLayout(doc);
        recordCleaned(container, rule, 'hide-fallback', stableKey, preview);
      }
    }

    async function drainDislikeQueue() {
      if (!running || activeQueueGeneration === runGeneration) return;
      const myGen = runGeneration;
      activeQueueGeneration = myGen;
      try {
        while (running && myGen === runGeneration && dislikeQueue.length > 0) {
          const next = dislikeQueue.shift();
          await performNativeDislikeOnCard(next, myGen);
        }
      } finally {
        if (activeQueueGeneration === myGen) {
          activeQueueGeneration = 0;
        }
        setAutoMenuFlag(false);
      }
    }

    function applyActionToTarget(container, videoCard, rule) {
      if (!container || !container.isConnected) return false;
      const stableKey = getCardStableKey(container, videoCard, rule);
      const mode = options.mode || 'hide';
      const preview = extractCardPreview(videoCard || container);

      // Fast path: already hidden with the exact same card identity.
      // Still re-record stats if countedKeys was cleared (e.g. after SPA onNavigate()).
      if (
        mode === 'hide' &&
        container.getAttribute(HIDDEN_ATTR) === '1' &&
        container.getAttribute(KEY_ATTR) === stableKey
      ) {
        if (container.getAttribute(RULE_ATTR) !== rule) {
          container.setAttribute(RULE_ATTR, rule);
        }
        if (!countedKeys.has(stableKey)) {
          return recordCleaned(container, rule, 'hide', stableKey, preview);
        }
        return false;
      }

      if (mode === 'remove') {
        const newlyCounted = recordCleaned(container, rule, 'remove', stableKey, preview);
        container.remove();
        return newlyCounted;
      }

      if (mode === 'dislike_and_hide' && videoCard && findDislikeTrigger(videoCard)) {
        if (
          container.getAttribute(KEY_ATTR) === stableKey &&
          (container.getAttribute(HIDDEN_ATTR) === '1' ||
            container.getAttribute(PENDING_ATTR) === '1' ||
            container.getAttribute(DISLIKED_ATTR) === '1')
        ) {
          return false;
        }
        if (queuedOrDislikedKeys.has(stableKey)) {
          if (options.hideAfterDislike !== false) {
            hideContainer(container, rule, stableKey);
          }
          return false;
        }
        queuedOrDislikedKeys.add(stableKey);
        // Immediately hide visually (while keeping layout measurable for VPopover) until queue runs.
        container.setAttribute(PENDING_ATTR, '1');
        container.setAttribute(RULE_ATTR, rule);
        container.setAttribute(KEY_ATTR, stableKey);
        dislikeQueue.push({ container, videoCard, rule, stableKey, preview });
        drainDislikeQueue();
        return true;
      }

      // 'hide' mode OR non-grid ad banner/sidebar without a ... dislike menu
      hideContainer(container, rule, stableKey);
      return recordCleaned(
        container,
        rule,
        mode === 'dislike_and_hide' ? 'hide-fallback' : 'hide',
        stableKey,
        preview
      );
    }

    function scan(trigger = 'observer') {
      if (!running) return 0;
      const doc = root.document;
      if (!doc || !doc.documentElement) return 0;

      ensureStyleInjected();

      const matched = new Map(); // containerEl -> { videoCard, rule }

      // Layer 1: Grid & sidebar video/dynamic ad cards
      if (options.cleanFeedGridAds !== false) {
        const videoCards = doc.querySelectorAll(VIDEO_CARD_SELECTOR);
        for (const vc of videoCards) {
          const result = classifyVideoCard(vc, options);
          if (!result) continue;
          const container = resolveCardContainer(vc);
          if (!container || isStructuralRoot(container)) continue;
          if (!matched.has(container)) {
            matched.set(container, { videoCard: vc, rule: result.rule });
          }
        }
      }

      // Layer 2: Explicit page banner, video detail sidebar, and floating ad widgets
      if (options.cleanPageBannerAndSidebarAds !== false) {
        for (const selector of PAGE_BANNER_SIDEBAR_AD_SELECTORS) {
          let nodes = [];
          try {
            nodes = doc.querySelectorAll(selector);
          } catch {
            continue;
          }
          for (const node of nodes) {
            if (isStructuralRoot(node) || isInsideDialogOrForm(node)) continue;
            if (!matched.has(node)) {
              matched.set(node, { videoCard: null, rule: `selector(${selector})` });
            }
          }
        }

        // Catch standalone .vcd / .eva-banner / .video-page-special-card-small ONLY when corroborated by ad signals
        const conditionalContainers = doc.querySelectorAll(
          '.vcd, .eva-banner, .video-page-special-card-small'
        );
        for (const node of conditionalContainers) {
          if (isStructuralRoot(node) || isInsideDialogOrForm(node)) continue;
          if (hasAdNetworkUrl(node) || Boolean(node.querySelector('.ad-badge, .ad-report'))) {
            if (!matched.has(node)) {
              matched.set(node, { videoCard: null, rule: 'banner(corroborated-ad)' });
            }
          }
        }
      }

      // Deduplicate nested matches: keep outermost matched container.
      const topLevel = new Map();
      for (const [container, info] of matched.entries()) {
        let hasMatchedAncestor = false;
        let p = container.parentElement;
        while (p) {
          if (matched.has(p)) {
            hasMatchedAncestor = true;
            break;
          }
          p = p.parentElement;
        }
        if (!hasMatchedAncestor) {
          topLevel.set(container, info);
        }
      }

      // Stateless reconciliation: unhide any previously marked element that is no longer an ad
      // (protects normal videos patched in-place when clicking Bilibili's "换一换" refresh button).
      // Preserve cards already natively disliked (Bilibili sets v-show="!isNoInterest" on .bili-video-card__info,
      // hiding the info-area ad badge while the same ad card remains in its disliked state).
      const previouslyMarked = doc.querySelectorAll(
        `[${HIDDEN_ATTR}], [${PENDING_ATTR}], [${DISLIKED_ATTR}]`
      );
      for (const el of previouslyMarked) {
        if (topLevel.has(el)) continue;
        if (el.getAttribute(DISLIKED_ATTR) === '1') {
          const vc = el.matches('.bili-video-card') ? el : el.querySelector('.bili-video-card');
          const savedRule = el.getAttribute(RULE_ATTR) || '';
          const savedKey = el.getAttribute(KEY_ATTR) || '';
          if (
            vc &&
            savedKey &&
            isCardAlreadyDislikedInNativeUi(vc) &&
            getCardStableKey(el, vc, savedRule) === savedKey
          ) {
            continue;
          }
        }
        unmarkElement(el);
      }

      let newlyQueuedOrCleaned = 0;
      for (const [container, info] of topLevel.entries()) {
        if (applyActionToTarget(container, info.videoCard, info.rule)) {
          newlyQueuedOrCleaned += 1;
        }
      }

      if (options.cleanFeedGridAds !== false) {
        syncFloorAsideGridLayout(doc);
      }

      if (trigger === 'init' || trigger === 'manual' || trigger === 'navigate') {
        ctx.reportStats({ count: totalCleaned, recentItems }, trigger === 'manual');
      }

      return newlyQueuedOrCleaned;
    }

    function scheduleScan() {
      if (!running || scanTimer !== null) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        scan('observer');
      }, 30);
    }

    function handleDomContentLoaded() {
      scan('dom-ready');
    }

    function handleWindowLoad() {
      scan('load');
    }

    function handleWindowResize() {
      if (!running || resizeTimer !== null) return;
      resizeTimer = setTimeout(() => {
        resizeTimer = null;
        if (running && options.cleanFeedGridAds !== false && root.document) {
          syncFloorAsideGridLayout(root.document);
        }
      }, 60);
    }

    function start(initialOptions) {
      options = { ...options, ...(initialOptions || {}) };
      running = true;
      runGeneration += 1;

      ensureStyleInjected();
      scan('init');

      const doc = root.document;
      if (doc && doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', handleDomContentLoaded, { once: true });
      }
      if (typeof root.addEventListener === 'function') {
        root.addEventListener('load', handleWindowLoad, { once: true });
        root.addEventListener('resize', handleWindowResize);
      }

      if (!observer && typeof MutationObserver === 'function' && doc && doc.documentElement) {
        observer = new MutationObserver((mutations) => {
          let relevant = false;
          for (const m of mutations) {
            const target = m.target;
            if (target && target.id === STYLE_ID) continue;
            // Ignore high-frequency non-ad subtrees (auto-dislike popovers, video player, danmaku, comments, chat).
            if (
              target &&
              target.nodeType === 1 &&
              target.closest &&
              target.closest(IGNORED_MUTATION_ANCESTOR_SELECTOR)
            ) {
              continue;
            }
            if (m.type === 'childList') {
              if (m.addedNodes.length > 0) {
                for (const node of m.addedNodes) {
                  if (
                    node.nodeType === 1 &&
                    node.id !== STYLE_ID &&
                    !(node.matches && node.matches(IGNORED_MUTATION_ANCESTOR_SELECTOR))
                  ) {
                    relevant = true;
                    break;
                  }
                }
              }
              if (!relevant && m.removedNodes.length > 0) {
                for (const node of m.removedNodes) {
                  if (
                    node.nodeType === 1 &&
                    node.id !== STYLE_ID &&
                    !(node.matches && node.matches(IGNORED_MUTATION_ANCESTOR_SELECTOR))
                  ) {
                    relevant = true;
                    break;
                  }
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
          attributeFilter: ['href', 'data-target-url', 'data-mod', 'data-is-ad', 'data-ad'],
        });
      }
    }

    function stop() {
      running = false;
      runGeneration += 1;
      activeQueueGeneration = 0;
      dislikeQueue = [];
      clearPendingTimers();
      setAutoMenuFlag(false);

      if (scanTimer !== null) {
        clearTimeout(scanTimer);
        scanTimer = null;
      }

      if (resizeTimer !== null) {
        clearTimeout(resizeTimer);
        resizeTimer = null;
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
        root.removeEventListener('resize', handleWindowResize);
      }

      removeStyle();
      restoreHiddenElements();
      countedKeys.clear();
      queuedOrDislikedKeys.clear();
      totalCleaned = 0;
      recentItems = [];
    }

    function updateOptions(nextOptions) {
      const prev = options;
      options = { ...options, ...(nextOptions || {}) };
      if (!running) return;

      const needsReset =
        prev.mode !== options.mode ||
        prev.hideAfterDislike !== options.hideAfterDislike ||
        prev.cleanFeedGridAds !== options.cleanFeedGridAds ||
        prev.cleanPageBannerAndSidebarAds !== options.cleanPageBannerAndSidebarAds ||
        prev.enableHeuristics !== options.enableHeuristics;

      if (needsReset) {
        runGeneration += 1;
        activeQueueGeneration = 0;
        dislikeQueue = [];
        clearPendingTimers();
        setAutoMenuFlag(false);
        restoreHiddenElements();
        countedKeys.clear();
        queuedOrDislikedKeys.clear();
        totalCleaned = 0;
        recentItems = [];
      }

      ensureStyleInjected();
      scan('manual');
    }

    function onNavigate() {
      if (!running) return;
      runGeneration += 1;
      activeQueueGeneration = 0;
      dislikeQueue = [];
      clearPendingTimers();
      setAutoMenuFlag(false);
      countedKeys.clear();
      queuedOrDislikedKeys.clear();
      totalCleaned = 0;
      recentItems = [];
      scan('navigate');
      scheduleTimer(() => scan('navigate'), 450);
      scheduleTimer(() => scan('navigate'), 1300);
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
    ns.Runtime.registerModule('bilibili-ad-cleaner', createBilibiliAdCleaner);
  }

  // Export internals for testing and inspection.
  ns.BilibiliAdCleaner = {
    STYLE_ID,
    HIDDEN_ATTR,
    PENDING_ATTR,
    DISLIKED_ATTR,
    RULE_ATTR,
    ROW_ATTR,
    BACKFILL_ATTR,
    AD_DOMAIN_PATTERNS,
    AD_BADGE_LABELS,
    DISLIKE_PREFERRED_LABELS,
    createBilibiliAdCleaner,
    classifyVideoCard,
    resolveCardContainer,
    syncFloorAsideGridLayout,
    findDislikeTrigger,
    findDislikeOptionInPopover,
    scoreDislikeOptionText,
    matchesAdDomain,
    extractCardPreview,
    buildStylesheetText,
  };
})(globalThis);
