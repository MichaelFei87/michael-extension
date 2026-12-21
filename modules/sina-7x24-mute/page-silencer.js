(function initSina7x24PageSilencer(win) {
  'use strict';

  // Guard against double-injection.
  if (win.__MICHAEL_SINA_7X24_SILENCER_INSTALLED__) return;
  win.__MICHAEL_SINA_7X24_SILENCER_INSTALLED__ = true;

  // Default to silenced at document_start so zero alert sounds can sneak through
  // before the isolated content script loads user config from chrome.storage.local.
  const state = {
    enabled: true,
    blockPageAudio: true,
    blockNotifications: true,
  };

  const trackedContexts = [];

  function isAudioBlocked() {
    const attr =
      win.document && win.document.documentElement
        ? win.document.documentElement.dataset.michaelSinaMute
        : undefined;
    if (attr === '0') return false;
    return Boolean(state.enabled && state.blockPageAudio);
  }

  function isNotificationBlocked() {
    const attr =
      win.document && win.document.documentElement
        ? win.document.documentElement.dataset.michaelSinaMute
        : undefined;
    if (attr === '0') return false;
    return Boolean(state.enabled && state.blockNotifications);
  }

  function notifyBlocked(source, detail) {
    try {
      win.dispatchEvent(
        new CustomEvent('michael:sina-mute-event', {
          detail: {
            source,
            detail: detail || '',
            timestamp: Date.now(),
          },
        })
      );
    } catch {
      // Ignore event dispatch failures during early page teardown.
    }
  }

  function suspendAllTrackedContexts() {
    for (let i = trackedContexts.length - 1; i >= 0; i -= 1) {
      const ref = trackedContexts[i];
      const ctx = typeof ref.deref === 'function' ? ref.deref() : ref;
      if (!ctx) {
        trackedContexts.splice(i, 1);
        continue;
      }
      if (ctx.state !== 'closed' && typeof ctx.suspend === 'function') {
        try {
          ctx.suspend().catch(() => {});
        } catch {
          // Ignore suspend errors.
        }
      }
    }
  }

  function resumeAllTrackedContexts() {
    for (let i = trackedContexts.length - 1; i >= 0; i -= 1) {
      const ref = trackedContexts[i];
      const ctx = typeof ref.deref === 'function' ? ref.deref() : ref;
      if (!ctx) {
        trackedContexts.splice(i, 1);
        continue;
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try {
          ctx.resume().catch(() => {});
        } catch {
          // Ignore resume errors.
        }
      }
    }
  }

  function trackAudioContext(ctx) {
    if (!ctx) return;
    trackedContexts.push(typeof WeakRef === 'function' ? new WeakRef(ctx) : ctx);
    if (isAudioBlocked() && typeof ctx.suspend === 'function') {
      try {
        ctx.suspend().catch(() => {});
      } catch {
        // Ignore suspend errors.
      }
    }
  }

  // 1. Neutralize HTML5 <audio> / <video> playback (including new Audio()).
  if (typeof win.HTMLMediaElement === 'function' && win.HTMLMediaElement.prototype) {
    const origPlay = win.HTMLMediaElement.prototype.play;
    if (typeof origPlay === 'function') {
      win.HTMLMediaElement.prototype.play = function michaelGuardedPlay(...args) {
        if (isAudioBlocked()) {
          try {
            this.muted = true;
            this.volume = 0;
            this.pause();
          } catch {
            // Ignore media property errors.
          }
          notifyBlocked('HTMLMediaElement', this.currentSrc || this.src || this.tagName);
          return Promise.resolve();
        }
        return origPlay.apply(this, args);
      };
    }
  }

  if (typeof win.Audio === 'function') {
    const OrigAudio = win.Audio;
    win.Audio = function MichaelGuardedAudio(...args) {
      const instance = new OrigAudio(...args);
      if (isAudioBlocked()) {
        try {
          instance.muted = true;
          instance.volume = 0;
        } catch {
          // Ignore property errors.
        }
      }
      return instance;
    };
    win.Audio.prototype = OrigAudio.prototype;
  }

  // 2. Neutralize Web Audio API (used by CreateJS SoundJS on finance.sina.com.cn/7x24/ for msgcome.wav).
  function wrapAudioContextClass(propName) {
    const OrigCtx = win[propName];
    if (typeof OrigCtx !== 'function') return;

    const origResume = OrigCtx.prototype && OrigCtx.prototype.resume;
    if (typeof origResume === 'function' && !OrigCtx.prototype.__michaelResumeWrapped) {
      OrigCtx.prototype.__michaelResumeWrapped = true;
      OrigCtx.prototype.resume = function michaelGuardedResume(...args) {
        if (isAudioBlocked()) {
          notifyBlocked('AudioContext.resume', 'blocked');
          return Promise.resolve();
        }
        return origResume.apply(this, args);
      };
    }

    const WrappedCtx = new Proxy(OrigCtx, {
      construct(target, args, newTarget) {
        const instance = Reflect.construct(target, args, newTarget);
        trackAudioContext(instance);
        return instance;
      },
    });
    try {
      win[propName] = WrappedCtx;
    } catch {
      // Property may be non-writable in some environments.
    }
  }

  wrapAudioContextClass('AudioContext');
  wrapAudioContextClass('webkitAudioContext');

  if (typeof win.AudioScheduledSourceNode === 'function' && win.AudioScheduledSourceNode.prototype) {
    const origStart = win.AudioScheduledSourceNode.prototype.start;
    if (typeof origStart === 'function') {
      win.AudioScheduledSourceNode.prototype.start = function michaelGuardedStart(...args) {
        if (isAudioBlocked()) {
          notifyBlocked('WebAudio.start', this.constructor ? this.constructor.name : 'SourceNode');
          return undefined;
        }
        return origStart.apply(this, args);
      };
    }
  }

  // 3. Neutralize CreateJS SoundJS (Sina 7x24 unconditionally calls createjs.Sound.play("warnSound", ...)).
  // Note: SoundJS defines createjs.Sound as a constructor function, so accept both function and object.
  function patchCreateJsSound(soundObj) {
    if (!soundObj || (typeof soundObj !== 'object' && typeof soundObj !== 'function')) return;
    if (typeof soundObj.play !== 'function' || soundObj.play.__michaelPatched) return;

    const origPlay = soundObj.play.bind(soundObj);
    const wrappedPlay = function michaelGuardedSoundPlay(src, ...rest) {
      if (isAudioBlocked()) {
        notifyBlocked('createjs.Sound', typeof src === 'string' ? src : 'warnSound');
        return {
          playState: 'playFinished',
          volume: 0,
          muted: true,
          stop() {},
          pause() {},
          destroy() {},
          on() {},
          addEventListener() {},
        };
      }
      return origPlay(src, ...rest);
    };
    wrappedPlay.__michaelPatched = true;
    soundObj.play = wrappedPlay;

    if (isAudioBlocked()) {
      try {
        soundObj.muted = true;
        if (typeof soundObj.stop === 'function') soundObj.stop();
      } catch {
        // Ignore SoundJS setter errors.
      }
    }
  }

  function tryPatchCreateJs() {
    if (win.createjs && win.createjs.Sound) {
      patchCreateJsSound(win.createjs.Sound);
      return Boolean(win.createjs.Sound.play && win.createjs.Sound.play.__michaelPatched);
    }
    return false;
  }

  function attachSoundPropertyHook(createJsObj) {
    if (!createJsObj || typeof createJsObj !== 'object') return;
    if (createJsObj.Sound) {
      patchCreateJsSound(createJsObj.Sound);
      return;
    }
    let internalSound = createJsObj.Sound;
    try {
      Object.defineProperty(createJsObj, 'Sound', {
        configurable: true,
        enumerable: true,
        get() {
          return internalSound;
        },
        set(sVal) {
          internalSound = sVal;
          patchCreateJsSound(sVal);
        },
      });
    } catch {
      // Ignore if Sound property cannot be redefined.
    }
  }

  if (!tryPatchCreateJs()) {
    // Watch lazily as Sina loads soundjs-0.6.2.min.js asynchronously.
    let internalCreateJs = win.createjs;
    if (internalCreateJs && typeof internalCreateJs === 'object') {
      attachSoundPropertyHook(internalCreateJs);
    }
    try {
      Object.defineProperty(win, 'createjs', {
        configurable: true,
        enumerable: true,
        get() {
          return internalCreateJs;
        },
        set(val) {
          internalCreateJs = val;
          attachSoundPropertyHook(val);
        },
      });
    } catch {
      // Fallback: check on DOMContentLoaded & load if window.createjs is non-configurable.
    }

    win.addEventListener('DOMContentLoaded', tryPatchCreateJs, { once: true });
    win.addEventListener('load', tryPatchCreateJs, { once: true });
  }

  // 4. Neutralize Web Speech API (macOS speechSynthesis can bypass browser tab mute!).
  if (typeof win.SpeechSynthesis === 'function' && win.SpeechSynthesis.prototype) {
    const origSpeak = win.SpeechSynthesis.prototype.speak;
    if (typeof origSpeak === 'function') {
      win.SpeechSynthesis.prototype.speak = function michaelGuardedSpeak(...args) {
        if (isAudioBlocked()) {
          try {
            if (typeof this.cancel === 'function') this.cancel();
          } catch {
            // Ignore cancel errors.
          }
          notifyBlocked('speechSynthesis', 'blocked');
          return undefined;
        }
        return origSpeak.apply(this, args);
      };
    }
  }

  // 5. Neutralize Desktop Web Notifications (prevents macOS system notification chime).
  if (typeof win.Notification === 'function') {
    const OrigNotification = win.Notification;
    const GuardedNotification = new Proxy(OrigNotification, {
      construct(target, args, newTarget) {
        if (isNotificationBlocked()) {
          notifyBlocked('Notification', typeof args[0] === 'string' ? args[0] : '桌面提醒');
          return {
            title: args[0] || '',
            silent: true,
            close() {},
            addEventListener() {},
            removeEventListener() {},
          };
        }
        return Reflect.construct(target, args, newTarget);
      },
    });
    try {
      win.Notification = GuardedNotification;
    } catch {
      // Ignore if Notification is non-writable.
    }
  }

  // Receive live config updates from Michael's isolated content script.
  win.addEventListener('michael:sina-mute-config', (event) => {
    const detail = event && event.detail;
    if (!detail || typeof detail !== 'object') return;

    state.enabled = Boolean(detail.enabled);
    state.blockPageAudio = detail.blockPageAudio !== false;
    state.blockNotifications = detail.blockNotifications !== false;

    tryPatchCreateJs();

    if (isAudioBlocked()) {
      suspendAllTrackedContexts();
      if (win.createjs && win.createjs.Sound) {
        try {
          win.createjs.Sound.muted = true;
          if (typeof win.createjs.Sound.stop === 'function') win.createjs.Sound.stop();
        } catch {
          // Ignore SoundJS errors.
        }
      }
      if (win.speechSynthesis && typeof win.speechSynthesis.cancel === 'function') {
        try {
          win.speechSynthesis.cancel();
        } catch {
          // Ignore cancel errors.
        }
      }
    } else {
      resumeAllTrackedContexts();
      if (win.createjs && win.createjs.Sound) {
        try {
          win.createjs.Sound.muted = false;
        } catch {
          // Ignore SoundJS errors.
        }
      }
    }
  });
})(window);
