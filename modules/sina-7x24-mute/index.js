(function initSina7x24MuteModule(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  function createSina7x24Mute(ctx) {
    let options = {
      muteTab: true,
      blockPageAudio: true,
      blockNotifications: true,
      syncUiCheckbox: true,
      debugLog: false,
    };

    let running = false;
    let observer = null;
    let eventListenerAttached = false;
    let blockedCount = 0;
    let recentItems = [];

    function pushConfigToMainWorld(enabled) {
      const doc = root.document;
      if (doc && doc.documentElement) {
        doc.documentElement.dataset.michaelSinaMute = enabled ? '1' : '0';
      }
      if (typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        root.dispatchEvent(
          new CustomEvent('michael:sina-mute-config', {
            detail: {
              enabled: Boolean(enabled),
              blockPageAudio: options.blockPageAudio !== false,
              blockNotifications: options.blockNotifications !== false,
            },
          })
        );
      }
    }

    function requestTabMute(shouldMute) {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        return;
      }
      try {
        const res = chrome.runtime.sendMessage({
          type: 'MICHAEL_SET_TAB_MUTE',
          moduleId: 'sina-7x24-mute',
          muted: Boolean(shouldMute),
        });
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore if extension context is unavailable.
      }
    }

    function recordBlocked(source, detail) {
      blockedCount += 1;
      const previewText = detail ? `${source} · ${detail}` : source;
      recentItems.unshift({
        rule: source,
        action: 'muted',
        preview: previewText.length > 36 ? `${previewText.slice(0, 36)}…` : previewText,
        timestamp: Date.now(),
      });
      if (recentItems.length > 20) {
        recentItems = recentItems.slice(0, 20);
      }
      ctx.log('已拦截声音/提醒:', { source, detail });
      ctx.reportStats({ count: blockedCount, recentItems });
    }

    function handleMainWorldBlockedEvent(event) {
      if (!running) return;
      const detail = event && event.detail ? event.detail : {};
      recordBlocked(detail.source || 'Audio', detail.detail || '');
    }

    function enforceDomSilence() {
      if (!running) return;
      const doc = root.document;
      if (!doc) return;

      if (options.blockPageAudio !== false) {
        const mediaNodes = doc.querySelectorAll('audio, video');
        for (const el of mediaNodes) {
          if (!el.muted || el.volume !== 0 || !el.paused) {
            try {
              el.muted = true;
              el.volume = 0;
              el.pause();
            } catch {
              // Ignore media errors.
            }
          }
        }
      }

      if (options.syncUiCheckbox !== false) {
        const checkboxes = doc.querySelectorAll('input.soundswitch, input[name="soundswitch"]');
        for (const cb of checkboxes) {
          if (cb.checked) {
            cb.checked = false;
            cb.removeAttribute('checked');
          }
          if (!cb.dataset.michaelSoundHint) {
            cb.dataset.michaelSoundHint = '1';
            cb.title = '已由 Michael 强制静音';
          }
        }
      }
    }

    function scan(trigger = 'manual') {
      if (!running) return 0;
      pushConfigToMainWorld(true);
      requestTabMute(options.muteTab !== false);
      enforceDomSilence();
      if (trigger === 'init' || trigger === 'manual') {
        ctx.reportStats({ count: blockedCount, recentItems }, trigger === 'manual');
      }
      return blockedCount;
    }

    function start(initialOptions) {
      options = { ...options, ...(initialOptions || {}) };
      running = true;

      if (!eventListenerAttached && typeof root.addEventListener === 'function') {
        root.addEventListener('michael:sina-mute-event', handleMainWorldBlockedEvent);
        eventListenerAttached = true;
      }

      pushConfigToMainWorld(true);
      requestTabMute(options.muteTab !== false);
      enforceDomSilence();

      const doc = root.document;
      if (doc && doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', enforceDomSilence, { once: true });
      }
      if (typeof root.addEventListener === 'function') {
        root.addEventListener('load', enforceDomSilence, { once: true });
      }

      if (!observer && typeof MutationObserver === 'function' && doc && doc.documentElement) {
        observer = new MutationObserver(() => {
          enforceDomSilence();
        });
        observer.observe(doc.documentElement, {
          childList: true,
          subtree: true,
        });
      }

      ctx.reportStats({ count: blockedCount, recentItems }, false);
    }

    function stop() {
      running = false;
      pushConfigToMainWorld(false);
      requestTabMute(false);

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      const doc = root.document;
      if (doc) {
        doc.removeEventListener('DOMContentLoaded', enforceDomSilence);
      }
      if (typeof root.removeEventListener === 'function') {
        root.removeEventListener('load', enforceDomSilence);
      }

      if (eventListenerAttached && typeof root.removeEventListener === 'function') {
        root.removeEventListener('michael:sina-mute-event', handleMainWorldBlockedEvent);
        eventListenerAttached = false;
      }

      blockedCount = 0;
      recentItems = [];
    }

    function updateOptions(nextOptions) {
      options = { ...options, ...(nextOptions || {}) };
      if (!running) return;
      pushConfigToMainWorld(true);
      requestTabMute(options.muteTab !== false);
      enforceDomSilence();
    }

    return {
      start,
      stop,
      scan,
      updateOptions,
      getStats() {
        return { count: blockedCount, recentItems: [...recentItems] };
      },
    };
  }

  if (ns.Runtime && typeof ns.Runtime.registerModule === 'function') {
    ns.Runtime.registerModule('sina-7x24-mute', createSina7x24Mute);
  }

  ns.Sina7x24Mute = {
    createSina7x24Mute,
  };
})(globalThis);
