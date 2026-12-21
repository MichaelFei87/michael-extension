(function initWeiboAdCleaner(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  const STYLE_ID = 'michael-weibo-ad-style';
  const HIDDEN_ATTR = 'data-michael-weibo-hidden';
  const SCOPE_ATTR = 'data-michael-weibo-scope';
  const RULE_ATTR = 'data-michael-weibo-rule';
  const KEY_ATTR = 'data-michael-weibo-key';
  const CLICK_PENDING_ATTR = 'data-michael-weibo-click-pending';

  const AD_METADATA_SELECTOR = [
    '[data-ad]',
    '[data-adid]',
    '[data-ad-id]',
    '[feedtype="ad"]',
    '[action-type="feed_list_ad"]',
    '[title_source*="advert" i]',
    '[title_source*="广告"]',
  ].join(', ');

  const AD_DOMAIN_PATTERNS = [
    'kadmimage.biz.weibo.com',
    'biz.weibo.com',
    'ad.weibo.com',
    'wax.weibo.com',
    'pos.baidu.com',
    'cpro.baidu.com',
    'eclick.baidu.com',
    'gdt.qq.com',
    'e.qq.com',
  ];

  // Domains that are unambiguously commercial even when embedded inside feed media/iframes.
  const STRICT_EMBEDDED_AD_DOMAINS = [
    'kadmimage.biz.weibo.com',
    'wax.weibo.com',
    'pos.baidu.com',
    'cpro.baidu.com',
    'eclick.baidu.com',
    'gdt.qq.com',
  ];

  const FEED_CARD_SELECTOR = [
    'article',
    '.card-wrap[action-type="feed_list_item"]',
    '.WB_cardwrap[action-type="feed_list_item"]',
  ].join(', ');

  const KNOWN_CONTENT_CONTAINER_SELECTOR = [
    '.wbpro-feed-content',
    '[class*="feed-content" i]',
    '[node-type="feed_list_content"]',
    '[node-type="feed_list_content_full"]',
    '.weibo-text',
  ].join(', ');

  const STANDALONE_FEED_AD_SELECTORS = [
    '[class^="TipsAd"]',
    '[class*=" TipsAd"]',
    '#homeWrap > div:has(> .woo-picture-main > img[src*="kadmimage.biz.weibo.com"])',
    '#homeWrap > div > div:has(> .woo-picture-main > img[src*="kadmimage.biz.weibo.com"])',
    '[class^="ad-card" i]',
    '[class*=" ad-card" i]',
    '[class*="-ad-card" i]',
    '[class*="_ad-card" i]',
  ];

  const ASIDE_STATIC_SELECTORS = [
    '.hot-band-tabs-list-item[action-type="realtimehot_ad"]',
    '#pl_right_side > .card-wrap:has(> .card-interest)',
  ];

  const AD_BADGE_LABELS = new Set([
    '广告',
    '微博广告',
    '推广',
    '商业推广',
    '品牌广告',
    '品牌推广',
    '热推',
    '粉丝头条',
    '热门推广',
    '推广微博',
    '精选广告',
    '赞助',
    '商业内容',
  ]);

  const RECOMMEND_BADGE_LABELS = new Set([
    '荐读',
    '推荐',
    '精选推荐',
    '热门推荐',
    '微博推荐',
    '猜你喜欢',
    '热门内容',
    '为您推荐',
    '为你推荐',
    '发现精彩',
    '优质推荐',
  ]);

  const RECOMMEND_TITLE_PHRASES = [
    '荐读',
    '热门内容',
    '热门推荐',
    '精选推荐',
    '微博推荐',
    '猜你喜欢',
    '可能感兴趣',
    '为你推荐',
    '为您推荐',
    '大家正在看',
    '热门微博推荐',
    '根据你的兴趣推荐',
  ];

  const INLINE_INTEREST_CARD_PHRASES = [
    '你可能感兴趣的人',
    '可能感兴趣的人',
    '推荐关注',
    '关注推荐',
    '为你推荐关注',
  ];

  const ASIDE_PROMO_TITLE_PHRASES = [
    '可能感兴趣',
    '关注推荐',
    '推荐关注',
    '热门商品',
    '商业推广',
  ];

  const HOT_PROMO_LABELS = new Set(['广告', '推广', '推荐', '荐', '商', '广']);

  const CLOSE_TEXT_LABELS = new Set(['×', '✕', '✖', '╳', '关闭', '不感兴趣']);
  const FEEDBACK_DISMISS_LABELS = new Set([
    '不感兴趣',
    '减少此类推荐',
    '屏蔽此类推荐',
    '屏蔽此广告',
    '屏蔽此类广告',
    '隐藏此条微博',
    '不再看此内容',
    '关闭广告',
  ]);

  const FORBIDDEN_CLICK_WORDS = [
    '关注',
    '查看',
    '下载',
    '详情',
    '立即',
    '体验',
    '购买',
    '安装',
    '转发',
    '评论',
    '点赞',
    '收藏',
    '分享',
    '展开',
    '举报',
    '打开',
    '登录',
    '进入',
    '抢购',
    '领取',
  ];

  const CARD_HEADER_SELECTOR = [
    'header',
    '[class*="head-info" i]',
    '[class*="feed-head" i]',
    '[class*="Feed_head"]',
    '[class*="_head_"]',
    '[class^="Title_"]',
    '[class*=" Title_"]',
    '[class^="title_title" i]',
    '[class*=" title_title" i]',
    '.wbpro-feed-title',
    '[class*="Feed_title" i]',
    '[node-type="feed_list_top"]',
    '.card-top',
    '.card-head',
    '.card-feed > .content > .info',
    '.card-feed > .content > .from',
  ].join(', ');

  const CARD_TITLE_BAR_SELECTOR = [
    '[class^="Title_"]',
    '[class*=" Title_"]',
    '[class^="title_title" i]',
    '[class*=" title_title" i]',
    '.wbpro-feed-title',
    '[class*="Feed_title" i]',
    '[node-type="feed_list_top"]',
    '.card-top',
    '.card-head',
  ].join(', ');

  const EXPLICIT_TAG_SELECTOR = [
    '.wbpro-tag',
    '[class^="wbpro-tag"]',
    '[class*=" wbpro-tag"]',
    '[class*="head-info_tag" i]',
    '[class*="_tag_"]',
    '[node-type="feed_list_top"]',
  ].join(', ');

  const TAG_LIKE_CLASS_SELECTOR = [
    '.wbpro-tag',
    '[class^="wbpro-tag"]',
    '[class*=" wbpro-tag"]',
    '[class*="tag" i]',
    '[class*="badge" i]',
    '[class*="mark" i]',
    '[class*="label" i]',
    '[class*="tip" i]',
    '[class^="ad" i]',
    '[class*=" ad" i]',
    '[class*="-ad" i]',
    '[class*="_ad" i]',
    '[node-type="feed_list_top"]',
  ].join(', ');

  // Post body, reposts, comments, and toolbars: never classify user text inside these as badges.
  const CARD_EXCLUDED_ZONE_SELECTOR = [
    '.wbpro-feed-content',
    '[class*="feed-content" i]',
    '.wbpro-feed-reText',
    '[class*="feed-reText" i]',
    '.retweet',
    '[class*="_reText_"]',
    '[class*="_wbtext_"]',
    '.weibo-text',
    '.wbpro-list',
    '.item1',
    '.item2',
    'footer',
    '[class*="_toolbar" i]',
    '[class*="_showPictureViewer_"]',
    '[node-type="feed_list_content"]',
    '[node-type="feed_list_content_full"]',
    '[node-type="feed_list_reason"]',
    '[node-type="feed_list_reason_full"]',
    '[node-type="feed_list_forwardContent"]',
    '.card-comment',
    '.card-review',
    '.card-act',
  ].join(', ');

  const AUTHOR_LINK_SELECTOR = [
    'a[href*="/u/"]',
    '[usercard]',
    'a.name',
    '[class*="_name_"]',
    '[class*="head_name" i]',
    '[class*="nick" i]',
  ].join(', ');

  const NON_BADGE_HEADER_ANCESTOR_SELECTOR = [
    AUTHOR_LINK_SELECTOR,
    'a[href*="huati.weibo.com"]',
    'a[class*="super" i]',
    '[class*="superText" i]',
    '[class*="_source_"]',
    '[class*="head-info_source" i]',
  ].join(', ');

  const DIALOG_ANCESTOR_SELECTOR = [
    '[role="dialog"]',
    '[role="alertdialog"]',
    '.woo-dialog-main',
    '[class*="modal" i]',
    '[class*="dialog" i]',
    '[class*="_showPictureViewer_"]',
  ].join(', ');

  const EXPLICIT_CLOSE_SELECTOR = [
    '[class*="_cross_"]',
    '.woo-font--cross',
    '[class^="ad-close" i]',
    '[class*=" ad-close" i]',
    '[class*="-ad-close" i]',
    '[class*="_ad-close" i]',
    '[class*="close-ad" i]',
    '[class*="close-btn" i]',
    '[class*="close-icon" i]',
    '[class*="dislike" i]',
    '[class*="shield" i]',
    '[data-action*="close" i]',
    '[aria-label*="关闭"]',
    '[title*="关闭"]',
    '[aria-label*="不感兴趣"]',
    '[title*="不感兴趣"]',
    '[aria-label*="屏蔽"]',
    '[title*="屏蔽"]',
  ].join(', ');

  const AD_CARD_CONTAINER_SELECTOR =
    '.wbpro-side, [class*="side-panel"], [class^="ad-card" i], [class*=" ad-card" i], [class*="-ad-card" i], [class*="_ad-card" i]';

  const STRUCTURAL_ROOT_TAGS = new Set(['HTML', 'BODY', 'MAIN', 'NAV', 'HEADER', 'FOOTER']);
  const STRUCTURAL_ROOT_IDS = new Set([
    'app',
    'root',
    'scroller',
    'homeWrap',
    'pl_feedlist_index',
    'pl_feed_main',
    'pl_right_side',
    '__sidebar',
  ]);

  const FOLLOW_BUTTON_TEXT_RE = /^\+?\s*关注$/;
  const RESERVED_USER_SUBPATHS = new Set([
    'profile',
    'home',
    'fans',
    'follow',
    'following',
    'album',
    'video',
    'manage',
    'info',
    'like',
    'favorites',
    'supertopic',
    'original',
    'picture',
    'article',
  ]);
  const STATUS_OR_DETAIL_PATH_RE = /^\/(?:status|detail)\/[A-Za-z0-9]{6,}$/;
  const UID_MBLOG_PATH_RE = /^\/\d+\/([A-Za-z0-9]{7,})$/;
  const FOLLOWING_PATH_RE = /^\/(?:home|mygroups(?:\/.*)?|)$/;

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
    if (el.closest && el.closest(DIALOG_ANCESTOR_SELECTOR)) return true;
    if (el.matches && el.matches('form, nav, header, footer, [role="dialog"], [role="alertdialog"]')) {
      return true;
    }
    if (el.querySelector && el.querySelector('input[type="radio"], input[type="checkbox"], textarea')) {
      // Allow posts that only have a comment textarea inside .wbpro-list/.card-comment.
      const interactiveInputs = el.querySelectorAll('input[type="radio"], input[type="checkbox"], textarea');
      for (const inp of interactiveInputs) {
        if (!inp.closest(CARD_EXCLUDED_ZONE_SELECTOR)) {
          return true;
        }
      }
    }
    return false;
  }

  function parseLocation(locOverride) {
    const loc = locOverride || root.location;
    if (!loc) return { hostname: '', pathname: '' };
    if (typeof loc === 'string') {
      try {
        const parsed = new URL(loc);
        return {
          hostname: parsed.hostname.toLowerCase(),
          pathname: parsed.pathname.replace(/\/+$/, '') || '/',
        };
      } catch {
        return { hostname: '', pathname: '' };
      }
    }
    const hostname = String(loc.hostname || '').toLowerCase();
    const pathname = String(loc.pathname || '/').replace(/\/+$/, '') || '/';
    return { hostname, pathname };
  }

  function isDetailPage(locOverride) {
    const { pathname } = parseLocation(locOverride);
    if (STATUS_OR_DETAIL_PATH_RE.test(pathname)) return true;
    const match = pathname.match(UID_MBLOG_PATH_RE);
    if (!match) return false;
    const seg = match[1];
    if (/^\d+$/.test(seg)) return false;
    return !RESERVED_USER_SUBPATHS.has(seg.toLowerCase());
  }

  function isFollowingFeedPath(locOverride) {
    const { hostname, pathname } = parseLocation(locOverride);
    if (hostname !== 'weibo.com' && hostname !== 'www.weibo.com') {
      return false;
    }
    return FOLLOWING_PATH_RE.test(pathname);
  }

  function isPrimaryDetailArticle(card, locOverride, docOverride) {
    if (!card || !isDetailPage(locOverride)) return false;
    if (card.tagName !== 'ARTICLE') return false;
    if (card.closest('.wbpro-side, aside, #__sidebar')) return false;
    if (card.matches(AD_METADATA_SELECTOR)) return false;
    if (!card.closest('#scroller, .vue-recycle-scroller, .wbpro-scroller-item')) {
      return true;
    }
    const doc = docOverride || card.ownerDocument || root.document;
    const mainScope = (doc && doc.querySelector('main')) || doc;
    const firstArticle = mainScope && mainScope.querySelector('article');
    return firstArticle === card;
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

  function isElementInsideCardExcludedZone(el, card) {
    let cur = el;
    while (cur && cur !== card) {
      if (cur.nodeType === 1 && cur.matches && cur.matches(CARD_EXCLUDED_ZONE_SELECTOR)) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function isElementInsideAuthorLink(el, card) {
    let cur = el;
    while (cur && cur !== card) {
      if (cur.nodeType === 1 && cur.matches && cur.matches(AUTHOR_LINK_SELECTOR)) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function isElementInsideNonBadgeHeaderAncestor(el, card) {
    let cur = el;
    while (cur && cur !== card) {
      if (cur.nodeType === 1 && cur.matches && cur.matches(NON_BADGE_HEADER_ANCESTOR_SELECTOR)) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function isAdTagImage(img) {
    if (!img || img.tagName !== 'IMG') return false;
    const src = img.getAttribute('src') || img.currentSrc || img.src || '';
    if (src.startsWith('data:image/') || /\/icon_auth_white\.png(?:[?#].*)?$/i.test(src)) {
      return true;
    }
    const altOrTitle = normalizeLabel(img.getAttribute('alt') || img.getAttribute('title') || '');
    return Boolean(altOrTitle && AD_BADGE_LABELS.has(altOrTitle));
  }

  function isElementAfterContent(el, contentEl) {
    if (!el || !contentEl || el === contentEl) return false;
    if (el.contains(contentEl) || contentEl.contains(el)) return false;
    if (typeof contentEl.compareDocumentPosition !== 'function') return false;
    const FOLLOWING =
      typeof Node !== 'undefined' && typeof Node.DOCUMENT_POSITION_FOLLOWING === 'number'
        ? Node.DOCUMENT_POSITION_FOLLOWING
        : 4;
    return Boolean(contentEl.compareDocumentPosition(el) & FOLLOWING);
  }

  // Check whether `el` or any ancestor strictly below `card` is hidden via attribute or non-inherited
  // CSS `display: none` (safe even when `card` itself is currently hidden by our extension).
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
            // Ignore detached or non-element computed style errors.
          }
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function getCardHeaderZones(card, contentEl) {
    if (!card || typeof card.querySelectorAll !== 'function') return [];
    const content = contentEl !== undefined ? contentEl : card.querySelector(KNOWN_CONTENT_CONTAINER_SELECTOR);
    const zones = [];
    const rawZones = card.querySelectorAll(CARD_HEADER_SELECTOR);
    for (const z of rawZones) {
      if (isElementInsideCardExcludedZone(z, card)) continue;
      const ownerCard = z.closest(FEED_CARD_SELECTOR);
      if (ownerCard && ownerCard !== card) continue;
      // Only allow post-body `.from` metadata block on s.weibo.com; ignore sibling media blocks below content.
      if (content && isElementAfterContent(z, content) && !z.matches('.card-feed > .content > .from')) {
        continue;
      }
      zones.push(z);
    }
    return zones;
  }

  function hasFollowButtonInCardHeader(card) {
    if (!card || typeof card.querySelectorAll !== 'function') return false;
    const contentEl = card.querySelector(KNOWN_CONTENT_CONTAINER_SELECTOR);
    const headerZones = getCardHeaderZones(card, contentEl);
    const scopes = headerZones.length > 0 ? headerZones : [card];

    for (const scope of scopes) {
      const candidates = scope.querySelectorAll(
        'button, a, [role="button"], [action-type="userFollow"], span[class*="follow" i], div[class*="follow" i]'
      );
      for (const el of candidates) {
        if (el.hidden) continue;
        if (isElementInsideCardExcludedZone(el, card)) continue;
        if (isElementInsideAuthorLink(el, card)) continue;
        if (headerZones.length === 0 && contentEl && isElementAfterContent(el, contentEl)) continue;
        if (el.children.length > 2) continue;
        const text = normalizeButtonText(el.textContent);
        if (FOLLOW_BUTTON_TEXT_RE.test(text)) {
          if (isElementHiddenInsideCard(el, card)) continue;
          return true;
        }
      }
    }
    return false;
  }

  function isVerifiedFollowingFeed(doc, locOverride, feedCards) {
    if (!doc || !isFollowingFeedPath(locOverride)) return false;
    const { pathname } = parseLocation(locOverride);
    // /mygroups is exclusively available for logged-in following timelines/groups.
    if (pathname === '/mygroups' || pathname.startsWith('/mygroups/')) {
      return true;
    }

    const nav = doc.querySelector('nav, [role="navigation"], [class*="TopNav" i], [class*="top-nav" i]');
    let hasLoggedInProfile = false;
    let hasExplicitLoginPrompt = false;

    if (nav) {
      if (nav.querySelector('a[href^="/u/"], [usercard], img[alt="profile"]')) {
        hasLoggedInProfile = true;
      }
      const navActions = nav.querySelectorAll('a, button, [role="button"]');
      for (const action of navActions) {
        const text = normalizeButtonText(action.textContent);
        const href = action.getAttribute('href') || '';
        if (
          text === '登录' ||
          text === '立即登录' ||
          text === '登录/注册' ||
          /passport\.weibo|login\.php/i.test(href)
        ) {
          hasExplicitLoginPrompt = true;
          break;
        }
      }
    }

    if (!hasLoggedInProfile) {
      const leftNavGroupsLink = doc.querySelector('a[href*="/mygroups"]');
      if (leftNavGroupsLink && !leftNavGroupsLink.closest('article, .wbpro-feed-content')) {
        hasLoggedInProfile = true;
      }
    }

    if (hasExplicitLoginPrompt && !hasLoggedInProfile) {
      return false;
    }

    // Also verify whether at least one feed card belongs to a followed account (no "+关注" button),
    // protecting logged-out discovery views if nav markup changes.
    let hasFollowedCard = false;
    if (Array.isArray(feedCards)) {
      for (const card of feedCards) {
        if (card.tagName === 'ARTICLE' && !hasFollowButtonInCardHeader(card)) {
          hasFollowedCard = true;
          break;
        }
      }
    }

    return hasLoggedInProfile || hasFollowedCard;
  }

  function isSafeCloseTarget(el, card) {
    if (!el || el.nodeType !== 1) return false;
    if (card && isElementInsideCardExcludedZone(el, card)) return false;

    // Never click a real navigation link.
    const enclosingLink = el.closest('a[href]');
    if (enclosingLink) {
      const href = (enclosingLink.getAttribute('href') || '').trim();
      if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
        return false;
      }
    }

    // Never click a follow button or anything nested inside a follow control.
    const followAncestor = el.closest('[class*="follow" i], [action-type*="follow" i]');
    if (followAncestor && followAncestor !== card) {
      return false;
    }

    const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
    if (/arrow|chevron|down|more|menu|drop|follow/i.test(cls)) {
      return false;
    }

    const text = normalizeButtonText(el.textContent);
    if (text.length > 8) return false;
    for (const word of FORBIDDEN_CLICK_WORDS) {
      if (text.includes(word)) return false;
    }
    return true;
  }

  function resolveClickableCloseWrapper(el, card) {
    if (!el || el.nodeType !== 1) return null;
    if (el.matches('button, [role="button"]')) {
      return isSafeCloseTarget(el, card) ? el : null;
    }
    const parentBtn = el.closest('button, [role="button"]');
    if (parentBtn && parentBtn !== card && isSafeCloseTarget(parentBtn, card)) {
      return parentBtn;
    }
    return isSafeCloseTarget(el, card) ? el : null;
  }

  function findCloseButton(card) {
    if (!card || typeof card.querySelectorAll !== 'function') return null;
    const headerZones = getCardHeaderZones(card);
    const scopes = headerZones.length > 0 ? headerZones : [card];

    // Priority 1: Explicit close / cross icon selectors inside header
    for (const scope of scopes) {
      const explicit = scope.querySelectorAll(EXPLICIT_CLOSE_SELECTOR);
      for (const el of explicit) {
        const target = resolveClickableCloseWrapper(el, card);
        if (target) return target;
      }
    }

    // Priority 2: Leaf element in header with exact close glyph / text (×, ✕, 关闭, 不感兴趣)
    for (const scope of scopes) {
      const textCandidates = scope.querySelectorAll('button, span, div, i, a');
      for (const el of textCandidates) {
        if (el.children.length > 1) continue;
        const text = normalizeButtonText(el.textContent);
        if (CLOSE_TEXT_LABELS.has(text)) {
          const target = resolveClickableCloseWrapper(el, card);
          if (target) return target;
        }
      }
    }

    // Priority 3: Explicit close/cross SVG inside header
    for (const scope of scopes) {
      const svgs = scope.querySelectorAll('svg');
      for (const svg of svgs) {
        const useEl = svg.querySelector('use');
        const href =
          (useEl && (useEl.getAttribute('href') || useEl.getAttribute('xlink:href'))) || '';
        const cls = typeof svg.className === 'string' ? svg.className : svg.getAttribute('class') || '';
        if (/cross|close|dislike|cancel|shield/i.test(href) || /cross|close|dislike/i.test(cls)) {
          const clickable = svg.closest('button, [role="button"], span, div') || svg;
          if (clickable && clickable !== card && isSafeCloseTarget(clickable, card)) {
            return clickable;
          }
        }
      }
    }

    return null;
  }

  function matchesAdDomain(rawUrl, domains) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('#')) {
      return false;
    }
    try {
      const base =
        root.location && /^https?:/i.test(root.location.href || '')
          ? root.location.href
          : 'https://weibo.com/';
      const parsed = new URL(trimmed, base);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      for (const domain of domains) {
        if (host === domain || host.endsWith(`.${domain}`)) return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  function hasAdNetworkUrl(el, strictOnly = false) {
    if (!el || typeof el.querySelectorAll !== 'function') return false;
    const domains = strictOnly ? STRICT_EMBEDDED_AD_DOMAINS : AD_DOMAIN_PATTERNS;
    const nodes = el.querySelectorAll('a[href], iframe[src], img[src], img[data-src]');
    for (const node of nodes) {
      if (node.closest('.wbpro-list, .card-comment, .card-review')) continue;
      const rawUrl =
        node.getAttribute('href') || node.getAttribute('src') || node.getAttribute('data-src') || '';
      if (matchesAdDomain(rawUrl, domains)) {
        return true;
      }
    }
    return false;
  }

  function getMblogIdFromUrl(url) {
    if (!url) return '';
    try {
      const parsed = new URL(url, 'https://weibo.com/');
      const host = parsed.hostname.toLowerCase();
      if (host !== 'weibo.com' && !host.endsWith('.weibo.com')) return '';
      const qId =
        parsed.searchParams.get('id') ||
        parsed.searchParams.get('mblogid') ||
        parsed.searchParams.get('mid');
      if (qId) return qId;

      const parts = parsed.pathname.split('/').filter(Boolean);
      const statusIdx = parts.findIndex((p) => p === 'status' || p === 'detail');
      if (statusIdx >= 0 && /^[A-Za-z0-9]{6,}$/.test(parts[statusIdx + 1] || '')) {
        return parts[statusIdx + 1];
      }
      if (
        /^\d+$/.test(parts[0] || '') &&
        /^[A-Za-z0-9]{6,}$/.test(parts[1] || '') &&
        !/^\d+$/.test(parts[1])
      ) {
        return parts[1];
      }
    } catch {
      return '';
    }
    return '';
  }

  function getCardStableKey(card, rule) {
    if (!card) return '';
    const mid =
      card.getAttribute('mid') ||
      (card.querySelector('[mid]') && card.querySelector('[mid]').getAttribute('mid'));
    if (mid) return `mid:${mid}`;

    const adId = card.getAttribute('data-adid') || card.getAttribute('data-ad-id');
    if (adId) return `adid:${adId}`;

    const timeLink = card.querySelector(
      'a[class*="_time_"], a[class*="head-info_time" i], a[href*="/status/"], a[href*="/detail/"]'
    );
    const mblogId = getMblogIdFromUrl(timeLink && timeLink.getAttribute('href'));
    if (mblogId) return `mblog:${mblogId}`;

    const userEl = card.querySelector('[usercard], a[href*="/u/"]');
    const userKey =
      (userEl && (userEl.getAttribute('usercard') || userEl.getAttribute('href'))) || '';
    const timeText = normalizeButtonText(
      timeLink && (timeLink.getAttribute('title') || timeLink.textContent)
    );
    const textHead = normalizeButtonText(card.textContent).slice(0, 48);
    return `fallback:${rule}|${userKey}|${timeText}|${textHead}`;
  }

  function extractCardPreview(card) {
    if (!card) return '微博推广卡片';
    const authorEl = card.querySelector('a[href*="/u/"] span, a[href*="/u/"], a.name, [usercard]');
    const author = normalizeButtonText(
      authorEl && (authorEl.getAttribute('title') || authorEl.textContent)
    );
    const bodyEl = card.querySelector(KNOWN_CONTENT_CONTAINER_SELECTOR);
    const bodyText = normalizeButtonText(bodyEl ? bodyEl.textContent : card.textContent);
    const cleaned = bodyText
      .replace(/(?:^|\s)(荐读|广告|推广|热推|推荐|\+?关注|转发|评论|赞)(?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const combined =
      author && cleaned && !cleaned.startsWith(author)
        ? `${author}: ${cleaned}`
        : cleaned || author || '微博推广卡片';
    return combined.length > 36 ? `${combined.slice(0, 36)}…` : combined;
  }

  function classifyFeedCard(card, options, context) {
    if (!card || card.nodeType !== 1 || isStructuralRoot(card)) return null;
    if (isInsideDialogOrForm(card)) return null;
    if (isPrimaryDetailArticle(card, context.location, context.doc)) return null;

    const cleanAds = options.cleanFeedInlineAds !== false;
    const cleanRecs = options.cleanFeedRecommendations !== false;
    const cleanUnfollowed = options.cleanUnfollowedInFollowingFeed !== false;
    const useHeuristics = options.enableHeuristics !== false;

    // 1. Explicit ad metadata on card or card header (outside post body / comments)
    if (cleanAds) {
      if (card.matches(AD_METADATA_SELECTOR)) {
        return { rule: 'metadata(ad-attr)', kind: 'ad' };
      }
      const metaNodes = card.querySelectorAll(AD_METADATA_SELECTOR);
      for (const node of metaNodes) {
        if (!isElementInsideCardExcludedZone(node, card)) {
          return { rule: 'metadata(header-ad-attr)', kind: 'ad' };
        }
      }
    }

    const contentEl = card.querySelector(KNOWN_CONTENT_CONTAINER_SELECTOR);
    const headerZones = getCardHeaderZones(card, contentEl);

    // 2. Explicit tag elements (.wbpro-tag, head-info_tag, _tag_, feed_list_top) in card chrome
    if (cleanAds || cleanRecs) {
      const explicitTags = card.querySelectorAll(EXPLICIT_TAG_SELECTOR);
      for (const tag of explicitTags) {
        if (isElementInsideCardExcludedZone(tag, card)) continue;
        if (isElementInsideAuthorLink(tag, card)) continue;
        // Guard against generic `_tag_` classes inside sibling media/video/article cards below post text.
        if (
          contentEl &&
          isElementAfterContent(tag, contentEl) &&
          !tag.matches('.wbpro-tag, [class^="wbpro-tag"], [class*=" wbpro-tag"], [node-type="feed_list_top"]') &&
          !tag.closest('.card-feed > .content > .from')
        ) {
          continue;
        }
        if (isElementHiddenInsideCard(tag, card)) continue;

        const text = normalizeLabel(tag.textContent);
        if (cleanAds && AD_BADGE_LABELS.has(text)) {
          return { rule: `tag(${text})`, kind: 'ad' };
        }
        if (cleanRecs && RECOMMEND_BADGE_LABELS.has(text)) {
          return { rule: `tag(${text})`, kind: 'recommend' };
        }
        if (cleanAds) {
          const img = tag.tagName === 'IMG' ? tag : tag.querySelector('img');
          if (img && isAdTagImage(img)) {
            return { rule: 'tag(ad-image)', kind: 'ad' };
          }
        }
      }
    }

    // 3. Tag-like class elements inside card headers (catches ad/badge/mark/label/tip classes)
    if (cleanAds || cleanRecs) {
      for (const zone of headerZones) {
        const candidates = zone.matches(TAG_LIKE_CLASS_SELECTOR)
          ? [zone, ...zone.querySelectorAll(TAG_LIKE_CLASS_SELECTOR)]
          : zone.querySelectorAll(TAG_LIKE_CLASS_SELECTOR);
        for (const el of candidates) {
          if (isElementInsideCardExcludedZone(el, card)) continue;
          if (isElementInsideAuthorLink(el, card)) continue;
          if (!isLeafBadgeElement(el)) continue;

          const label = normalizeLabel(el.textContent);
          if (cleanAds && AD_BADGE_LABELS.has(label)) {
            if (isElementHiddenInsideCard(el, card)) continue;
            return { rule: `header-badge(${label})`, kind: 'ad' };
          }
          if (cleanRecs && RECOMMEND_BADGE_LABELS.has(label)) {
            if (isElementHiddenInsideCard(el, card)) continue;
            return { rule: `header-badge(${label})`, kind: 'recommend' };
          }
        }
      }
    }

    // 4. Top recommendation reason bar above header (e.g. "热门内容" / "猜你喜欢" / "为你推荐" / "荐读")
    if (cleanAds || cleanRecs) {
      const titleBars = card.querySelectorAll(CARD_TITLE_BAR_SELECTOR);
      for (const bar of titleBars) {
        if (isElementInsideCardExcludedZone(bar, card)) continue;
        if (isElementInsideAuthorLink(bar, card)) continue;
        if (contentEl && isElementAfterContent(bar, contentEl)) continue;
        const text = normalizeLabel(bar.textContent);
        if (!text || text.length > 40) continue;
        if (cleanAds && AD_BADGE_LABELS.has(text)) {
          if (isElementHiddenInsideCard(bar, card)) continue;
          return { rule: `title-bar(${text})`, kind: 'ad' };
        }
        if (cleanRecs) {
          if (RECOMMEND_BADGE_LABELS.has(text)) {
            if (isElementHiddenInsideCard(bar, card)) continue;
            return { rule: `title-bar(${text})`, kind: 'recommend' };
          }
          for (const phrase of RECOMMEND_TITLE_PHRASES) {
            if (text.includes(phrase)) {
              if (isElementHiddenInsideCard(bar, card)) break;
              return { rule: `title-bar(${phrase})`, kind: 'recommend' };
            }
          }
        }
      }
    }

    // 5. Heuristic leaf-element badge scan in card header (survives CSS class obfuscation).
    // Strictly scan headerZones when present; otherwise scan only elements preceding contentEl so
    // sibling media/video/article/poll cards below the post body can never cause false positives.
    if (useHeuristics && (cleanAds || cleanRecs)) {
      const scanScopes = headerZones.length > 0 ? headerZones : contentEl ? [card] : [];
      for (const scope of scanScopes) {
        const leaves = scope.querySelectorAll('span, div, i, em, b, a, label, small, p');
        for (const el of leaves) {
          const raw = el.textContent || '';
          if (raw.length === 0 || raw.length > 16) continue;
          if (!isLeafBadgeElement(el)) continue;
          if (isElementInsideCardExcludedZone(el, card)) continue;
          if (isElementInsideNonBadgeHeaderAncestor(el, card)) continue;
          if (headerZones.length === 0 && contentEl && isElementAfterContent(el, contentEl)) continue;

          const label = normalizeLabel(raw);
          if (cleanAds && AD_BADGE_LABELS.has(label)) {
            if (isElementHiddenInsideCard(el, card)) continue;
            return { rule: `heuristic(badge:${label})`, kind: 'ad' };
          }
          if (cleanRecs && RECOMMEND_BADGE_LABELS.has(label)) {
            if (isElementHiddenInsideCard(el, card)) continue;
            return { rule: `heuristic(badge:${label})`, kind: 'recommend' };
          }
        }
      }
    }

    // 6. Commercial ad-network URLs in card header or strict embedded ad images/iframes
    if (cleanAds) {
      for (const zone of headerZones) {
        if (hasAdNetworkUrl(zone, false)) {
          return { rule: 'ad-network-url(header)', kind: 'ad' };
        }
      }
      if (hasAdNetworkUrl(card, true)) {
        return { rule: 'ad-network-url(embedded)', kind: 'ad' };
      }
    }

    // 7. Inline "你可能感兴趣的人" / "推荐关注" card without post content
    if (cleanRecs && !contentEl) {
      const cardText = normalizeButtonText(card.textContent);
      for (const phrase of INLINE_INTEREST_CARD_PHRASES) {
        if (cardText.includes(phrase)) {
          return { rule: `inline-card(${phrase})`, kind: 'recommend' };
        }
      }
    }

    // 8. Unfollowed injected recommendation cards in verified Following feeds ("/" / "/home" / "/mygroups")
    if (cleanUnfollowed && context.isFollowingFeed && !isDetailPage(context.location)) {
      if (hasFollowButtonInCardHeader(card)) {
        const hasClose = Boolean(findCloseButton(card));
        return {
          rule: hasClose ? 'following-feed(follow+close-x)' : 'following-feed(unfollowed)',
          kind: 'recommend',
        };
      }
    }

    return null;
  }

  function isPromotedHotSearchRow(row) {
    if (!row || row.nodeType !== 1) return false;
    if (row.getAttribute('action-type') === 'realtimehot_ad') return true;
    const tagNodes = row.querySelectorAll('.wbpro-tag, .hot-band-tabs-list-item-label, [class*="_tag_"]');
    for (const tag of tagNodes) {
      const text = normalizeLabel(tag.textContent);
      if (HOT_PROMO_LABELS.has(text)) return true;
      const img = tag.querySelector('img');
      if (img && isAdTagImage(img)) return true;
    }
    return false;
  }

  function collectEmbeddedAdsInNormalCards(feedCards, matchedSet, options) {
    const embedded = new Map();
    if (options.cleanFeedInlineAds === false) return embedded;

    for (const card of feedCards) {
      if (matchedSet.has(card)) continue;
      const nodes = card.querySelectorAll(AD_METADATA_SELECTOR);
      for (const node of nodes) {
        if (node === card) continue;
        if (node.closest('.card-review')) continue;
        if (isElementInsideCardExcludedZone(node, card) && !isStructuralRoot(node)) {
          embedded.set(node, 'embedded-ad(metadata)');
        }
      }
    }
    return embedded;
  }

  function collectStandaloneAdsAndRecommendations(doc, options) {
    const found = new Map();

    // 1. Standalone inline feed ad banners (TipsAd, #homeWrap commercial banner, [class*="ad-card"])
    if (options.cleanFeedInlineAds !== false) {
      for (const selector of STANDALONE_FEED_AD_SELECTORS) {
        let nodes = [];
        try {
          nodes = doc.querySelectorAll(selector);
        } catch {
          continue;
        }
        for (const node of nodes) {
          if (isStructuralRoot(node) || isInsideDialogOrForm(node)) continue;
          if (node.closest('article')) continue;
          if (!found.has(node)) {
            found.set(node, `selector(${selector})`);
          }
        }
      }

      const looseMeta = doc.querySelectorAll(AD_METADATA_SELECTOR);
      for (const node of looseMeta) {
        if (node.closest(FEED_CARD_SELECTOR) || isStructuralRoot(node) || isInsideDialogOrForm(node)) {
          continue;
        }
        const container = node.closest(AD_CARD_CONTAINER_SELECTOR) || node;
        if (!isStructuralRoot(container) && !found.has(container)) {
          found.set(container, 'loose-ad(metadata)');
        }
      }

      // Commercial banner images inside #homeWrap regardless of wrapper nesting depth
      const commercialImgs = doc.querySelectorAll(
        '#homeWrap img[src*="kadmimage.biz.weibo.com"], #homeWrap img[data-src*="kadmimage.biz.weibo.com"]'
      );
      for (const img of commercialImgs) {
        if (img.closest(FEED_CARD_SELECTOR) || isInsideDialogOrForm(img)) continue;
        const pic = img.closest('.woo-picture-main');
        const banner = (pic && pic.parentElement) || img.parentElement;
        if (
          banner &&
          !isStructuralRoot(banner) &&
          !banner.querySelector('article, textarea, [contenteditable="true"]') &&
          !found.has(banner)
        ) {
          found.set(banner, 'banner(kadmimage)');
        }
      }
    }

    // 2. Non-article inline "你可能感兴趣的人" / "推荐关注" cards inside #scroller
    if (options.cleanFeedRecommendations !== false) {
      const scrollerItems = doc.querySelectorAll('.wbpro-scroller-item > div');
      for (const item of scrollerItems) {
        if (item.querySelector('article') || isStructuralRoot(item) || isInsideDialogOrForm(item)) {
          continue;
        }
        const text = normalizeButtonText(item.textContent);
        if (!text || text.length > 400) continue;
        for (const phrase of INLINE_INTEREST_CARD_PHRASES) {
          if (text.includes(phrase)) {
            if (!found.has(item)) {
              found.set(item, `inline-scroller(${phrase})`);
            }
            break;
          }
        }
      }
    }

    // 3. Aside / sidebar ads, "你可能感兴趣的人", & promoted hot search entries
    if (options.cleanAsideAndPromotedHot !== false) {
      for (const selector of ASIDE_STATIC_SELECTORS) {
        let nodes = [];
        try {
          nodes = doc.querySelectorAll(selector);
        } catch {
          continue;
        }
        for (const node of nodes) {
          if (!isStructuralRoot(node) && !found.has(node)) {
            found.set(node, `aside(${selector})`);
          }
        }
      }

      const sideTitles = doc.querySelectorAll(
        '.wbpro-side-tit, [class*="side-tit" i], .wbpro-side h2, .wbpro-side h3, .wbpro-side h4, #__sidebar h2, #__sidebar h3, #__sidebar h4'
      );
      for (const titleEl of sideTitles) {
        if (titleEl.closest('article')) continue;
        const text = normalizeButtonText(titleEl.textContent);
        if (!text || text.length > 24) continue;
        for (const phrase of ASIDE_PROMO_TITLE_PHRASES) {
          if (text.includes(phrase)) {
            const sideCard = titleEl.closest('.wbpro-side, .woo-panel-main, aside > div');
            if (sideCard && !isStructuralRoot(sideCard) && !sideCard.querySelector('article')) {
              if (!found.has(sideCard)) {
                found.set(sideCard, `aside(${phrase})`);
              }
            }
            break;
          }
        }
      }

      // Promoted / ad entries inside Hot Search (preserving organic numbered items)
      const hotRows = doc.querySelectorAll(
        '.hotBand .wbpro-side-panel, .hotBand [class*="side-panel"], .hot-band-tabs-list-item'
      );
      for (const row of hotRows) {
        if (isPromotedHotSearchRow(row) && !isStructuralRoot(row) && !found.has(row)) {
          found.set(row, 'hot-search(promoted)');
        }
      }
    }

    return found;
  }

  function getStaticHideSelectors(options) {
    const selectors = [];
    if (options.cleanFeedInlineAds !== false) {
      selectors.push(
        'article[data-ad]',
        'article[data-adid]',
        'article[data-ad-id]',
        '.card-wrap[action-type="feed_list_item"][data-ad]',
        '.card-wrap[action-type="feed_list_item"][data-adid]',
        '.card-wrap[action-type="feed_list_item"][data-ad-id]',
        ...STANDALONE_FEED_AD_SELECTORS
      );
    }
    if (options.cleanAsideAndPromotedHot !== false) {
      selectors.push(...ASIDE_STATIC_SELECTORS);
    }
    return selectors;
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
      [${CLICK_PENDING_ATTR}="1"] {
        opacity: 0 !important;
        transition: none !important;
      }
      /* DynamicScroller ignores heights below 1px; collapse hidden virtual-list items to 1px
         so ResizeObserver recalculates translateY for subsequent posts with zero blank gaps.
         Scoped to card-level hides so an embedded ad inside a normal post never collapses its card. */
      .wbpro-scroller-item:has([${HIDDEN_ATTR}="1"][${SCOPE_ATTR}="card"]) {
        min-height: 1px !important;
        height: 1px !important;
        max-height: 1px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        overflow: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
    `;

    const staticSelectors = getStaticHideSelectors(options);
    if (staticSelectors.length === 0) {
      return baseRules;
    }

    if (options.mode === 'click_and_hide') {
      return `
        ${baseRules}
        ${staticSelectors.join(',\n')} {
          opacity: 0 !important;
        }
      `;
    }

    const scrollerMetaCollapse =
      options.cleanFeedInlineAds !== false
        ? `
      .wbpro-scroller-item:has(article:is([data-ad], [data-adid], [data-ad-id])) {
        min-height: 1px !important;
        height: 1px !important;
        max-height: 1px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        overflow: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }`
        : '';

    return `
      ${baseRules}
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
      ${scrollerMetaCollapse}
    `;
  }

  function createWeiboAdCleaner(ctx) {
    let options = {
      mode: 'hide',
      cleanFeedInlineAds: true,
      cleanFeedRecommendations: true,
      cleanUnfollowedInFollowingFeed: true,
      cleanAsideAndPromotedHot: true,
      enableHeuristics: true,
      debugLog: false,
    };

    let running = false;
    let observer = null;
    let scanTimer = null;
    let countedKeys = new Set();
    let clickedKeys = new Set();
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

    function unmarkElement(el) {
      if (!el || el.nodeType !== 1) return;
      if (el.hasAttribute(HIDDEN_ATTR)) el.removeAttribute(HIDDEN_ATTR);
      if (el.hasAttribute(SCOPE_ATTR)) el.removeAttribute(SCOPE_ATTR);
      if (el.hasAttribute(RULE_ATTR)) el.removeAttribute(RULE_ATTR);
      if (el.hasAttribute(KEY_ATTR)) el.removeAttribute(KEY_ATTR);
      if (el.hasAttribute(CLICK_PENDING_ATTR)) el.removeAttribute(CLICK_PENDING_ATTR);
    }

    function restoreAllHiddenElements() {
      const doc = root.document;
      if (!doc) return;
      const nodes = doc.querySelectorAll(
        `[${HIDDEN_ATTR}], [${SCOPE_ATTR}], [${RULE_ATTR}], [${KEY_ATTR}], [${CLICK_PENDING_ATTR}]`
      );
      for (const el of nodes) {
        unmarkElement(el);
      }
    }

    function recordCleaned(el, rule, actionLabel, stableKey) {
      if (countedKeys.has(stableKey)) return false;
      countedKeys.add(stableKey);
      totalCleaned += 1;
      recentItems.unshift({
        rule,
        action: actionLabel,
        preview: extractCardPreview(el),
        timestamp: Date.now(),
      });
      if (recentItems.length > 20) {
        recentItems = recentItems.slice(0, 20);
      }
      ctx.log('已屏蔽微博推广/推荐:', {
        rule,
        action: actionLabel,
        preview: recentItems[0].preview,
        el,
      });
      return true;
    }

    function hideElement(el, rule, stableKey, scope = 'card') {
      if (el.hasAttribute(CLICK_PENDING_ATTR)) el.removeAttribute(CLICK_PENDING_ATTR);
      if (el.getAttribute(HIDDEN_ATTR) !== '1') el.setAttribute(HIDDEN_ATTR, '1');
      if (el.getAttribute(SCOPE_ATTR) !== scope) el.setAttribute(SCOPE_ATTR, scope);
      if (el.getAttribute(RULE_ATTR) !== rule) el.setAttribute(RULE_ATTR, rule);
      if (el.getAttribute(KEY_ATTR) !== stableKey) el.setAttribute(KEY_ATTR, stableKey);
    }

    function tryDismissFeedbackPopover() {
      const doc = root.document;
      if (!doc || !doc.body) return;
      const candidates = doc.querySelectorAll(
        '.woo-pop-main button, .woo-pop-main div, .woo-pop-main span, .woo-pop-main li, ' +
          '.woo-pop-wrap-main button, .woo-pop-wrap-main div, .woo-pop-wrap-main span, .woo-pop-wrap-main li, ' +
          '[class*="popover" i] button, [class*="popover" i] div, [class*="popover" i] span, [class*="popover" i] li, ' +
          '[role="menu"] [role="menuitem"], [role="menu"] button'
      );
      for (const el of candidates) {
        if (el.children.length > 1) continue;
        const text = normalizeButtonText(el.textContent);
        if (FEEDBACK_DISMISS_LABELS.has(text) && isSafeCloseTarget(el, null)) {
          if (el.dataset.michaelWeiboFeedbackClicked) continue;
          el.dataset.michaelWeiboFeedbackClicked = '1';
          try {
            el.click();
            ctx.log('已自动确认微博关闭反馈:', text);
          } catch {
            // Ignore detached element errors.
          }
          return;
        }
      }
    }

    function applyAction(el, entry) {
      if (!el || !el.isConnected) return false;
      const rule = entry.rule;
      const scope = entry.scope || 'card';

      const stableKey = getCardStableKey(el, rule);
      const mode = options.mode || 'hide';

      // Fast path: already hidden with the same post identity.
      // Still re-record stats if countedKeys was cleared (e.g. after SPA onNavigate()).
      if (
        mode === 'hide' &&
        el.getAttribute(HIDDEN_ATTR) === '1' &&
        el.getAttribute(KEY_ATTR) === stableKey
      ) {
        if (el.getAttribute(SCOPE_ATTR) !== scope) el.setAttribute(SCOPE_ATTR, scope);
        if (el.getAttribute(RULE_ATTR) !== rule) el.setAttribute(RULE_ATTR, rule);
        if (!countedKeys.has(stableKey)) {
          return recordCleaned(el, rule, 'hide', stableKey);
        }
        return false;
      }

      if (mode === 'remove') {
        const isVirtualScrollerManaged = Boolean(
          el.closest('.vue-recycle-scroller__item-view, .wbpro-scroller-item')
        );
        const newlyCounted = recordCleaned(
          el,
          rule,
          isVirtualScrollerManaged ? 'hide' : 'remove',
          stableKey
        );
        if (isVirtualScrollerManaged) {
          // Removing Vue-managed DynamicScroller nodes directly can break Vue patching; collapse cleanly.
          hideElement(el, rule, stableKey, scope);
        } else {
          el.remove();
        }
        return newlyCounted;
      }

      if (mode === 'click_and_hide') {
        if (el.getAttribute(HIDDEN_ATTR) === '1' && el.getAttribute(KEY_ATTR) === stableKey) {
          return false;
        }
        if (el.getAttribute(CLICK_PENDING_ATTR) === '1' && el.getAttribute(KEY_ATTR) === stableKey) {
          return false;
        }

        const closeBtn = !clickedKeys.has(stableKey) ? findCloseButton(el) : null;
        if (closeBtn) {
          clickedKeys.add(stableKey);
          el.setAttribute(CLICK_PENDING_ATTR, '1');
          el.setAttribute(SCOPE_ATTR, scope);
          el.setAttribute(RULE_ATTR, rule);
          el.setAttribute(KEY_ATTR, stableKey);
          const newlyCounted = recordCleaned(el, rule, 'click-x', stableKey);
          try {
            closeBtn.click();
          } catch {
            // Fall through to timed hide fallback.
          }
          scheduleTimer(() => {
            if (!running) return;
            tryDismissFeedbackPopover();
          }, 70);
          scheduleTimer(() => {
            if (!running) return;
            // Re-verify live identity so a node recycled right before the timer never flickers hidden.
            if (
              el.isConnected &&
              el.getAttribute(KEY_ATTR) === stableKey &&
              getCardStableKey(el, rule) === stableKey
            ) {
              hideElement(el, rule, stableKey, scope);
            }
          }, 180);
          return newlyCounted;
        }

        hideElement(el, rule, stableKey, scope);
        return recordCleaned(el, rule, 'hide-fallback', stableKey);
      }

      // Default mode: 'hide'
      hideElement(el, rule, stableKey, scope);
      return recordCleaned(el, rule, 'hide', stableKey);
    }

    function scan(trigger = 'observer', locOverride = null) {
      if (!running) return 0;
      const doc = root.document;
      if (!doc || !doc.documentElement) return 0;

      ensureStyleInjected();

      const feedCards = Array.from(doc.querySelectorAll(FEED_CARD_SELECTOR));
      const effectiveLoc = locOverride || root.location;
      const context = {
        doc,
        location: effectiveLoc,
        isFollowingFeed: isVerifiedFollowingFeed(doc, effectiveLoc, feedCards),
      };

      const matched = new Map(); // el -> { rule, scope }

      // Layer 1: Classify feed cards (articles & search/classic feed cards)
      for (const card of feedCards) {
        const result = classifyFeedCard(card, options, context);
        if (result) {
          matched.set(card, { rule: result.rule, scope: 'card' });
        }
      }

      // Layer 2: Embedded ads inside otherwise normal feed cards
      const embedded = collectEmbeddedAdsInNormalCards(feedCards, matched, options);
      for (const [el, rule] of embedded.entries()) {
        if (!matched.has(el)) matched.set(el, { rule, scope: 'embedded' });
      }

      // Layer 3: Standalone inline banners, scroller interest cards, sidebar & promoted hot search
      const standalone = collectStandaloneAdsAndRecommendations(doc, options);
      for (const [el, rule] of standalone.entries()) {
        if (!matched.has(el)) matched.set(el, { rule, scope: 'card' });
      }

      // Deduplicate nested matches: keep outermost matched container.
      const topLevel = new Map();
      for (const [el, entry] of matched.entries()) {
        let hasMatchedAncestor = false;
        let p = el.parentElement;
        while (p) {
          if (matched.has(p)) {
            hasMatchedAncestor = true;
            break;
          }
          p = p.parentElement;
        }
        if (!hasMatchedAncestor) {
          topLevel.set(el, entry);
        }
      }

      // Stateless reconciliation: immediately unhide any previously hidden element that no longer
      // matches (crucial when vue-recycle-scroller recycles a DOM node for a normal followed post!).
      const previouslyMarked = doc.querySelectorAll(`[${HIDDEN_ATTR}], [${CLICK_PENDING_ATTR}]`);
      for (const el of previouslyMarked) {
        if (!topLevel.has(el)) {
          unmarkElement(el);
        }
      }

      let newlyCleaned = 0;
      for (const [el, entry] of topLevel.entries()) {
        if (applyAction(el, entry)) {
          newlyCleaned += 1;
        }
      }

      if (newlyCleaned > 0 || trigger === 'init' || trigger === 'manual' || trigger === 'navigate') {
        ctx.reportStats({ count: totalCleaned, recentItems }, trigger === 'manual');
      }

      return newlyCleaned;
    }

    function scheduleScan() {
      if (!running || scanTimer !== null) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        scan('observer');
      }, 24);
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
            if (m.target && m.target.id === STYLE_ID) continue;
            if (m.type === 'childList') {
              if (m.addedNodes.length > 0 || m.removedNodes.length > 0) {
                for (const node of m.addedNodes) {
                  if (node.id !== STYLE_ID) {
                    relevant = true;
                    break;
                  }
                }
                if (!relevant && m.removedNodes.length > 0) {
                  relevant = true;
                }
              }
            } else if (m.type === 'characterData' || m.type === 'attributes') {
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
          characterData: true,
          attributes: true,
          // Deliberately omit `style` so virtual-scroller translateY scroll updates never spam scans.
          attributeFilter: [
            'href',
            'usercard',
            'mid',
            'src',
            'data-src',
            'data-ad',
            'data-adid',
            'data-ad-id',
            'title_source',
            'action-type',
            'feedtype',
          ],
        });
      }
    }

    function stop() {
      running = false;
      clearPendingTimers();

      if (scanTimer !== null) {
        clearTimeout(scanTimer);
        scanTimer = null;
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
      restoreAllHiddenElements();
      countedKeys.clear();
      clickedKeys.clear();
      totalCleaned = 0;
      recentItems = [];
    }

    function updateOptions(nextOptions) {
      const prev = options;
      options = { ...options, ...(nextOptions || {}) };
      if (!running) return;

      const needsReset =
        prev.mode !== options.mode ||
        prev.cleanFeedInlineAds !== options.cleanFeedInlineAds ||
        prev.cleanFeedRecommendations !== options.cleanFeedRecommendations ||
        prev.cleanUnfollowedInFollowingFeed !== options.cleanUnfollowedInFollowingFeed ||
        prev.cleanAsideAndPromotedHot !== options.cleanAsideAndPromotedHot ||
        prev.enableHeuristics !== options.enableHeuristics;

      if (needsReset) {
        clearPendingTimers();
        restoreAllHiddenElements();
        countedKeys.clear();
        clickedKeys.clear();
        totalCleaned = 0;
        recentItems = [];
      }

      ensureStyleInjected();
      scan('manual');
    }

    function onNavigate() {
      if (!running) return;
      clearPendingTimers();
      countedKeys.clear();
      clickedKeys.clear();
      totalCleaned = 0;
      recentItems = [];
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
    ns.Runtime.registerModule('weibo-ad-cleaner', createWeiboAdCleaner);
  }

  // Export internals for testing and inspection.
  ns.WeiboAdCleaner = {
    STYLE_ID,
    HIDDEN_ATTR,
    SCOPE_ATTR,
    RULE_ATTR,
    KEY_ATTR,
    AD_DOMAIN_PATTERNS,
    AD_BADGE_LABELS,
    RECOMMEND_BADGE_LABELS,
    createWeiboAdCleaner,
    classifyFeedCard,
    findCloseButton,
    hasFollowButtonInCardHeader,
    matchesAdDomain,
    isDetailPage,
    isFollowingFeedPath,
    isVerifiedFollowingFeed,
    isPromotedHotSearchRow,
    getCardStableKey,
    extractCardPreview,
    buildStylesheetText,
  };
})(globalThis);
