(function initStorage(root) {
  'use strict';

  const ns = (root.MichaelExt = root.MichaelExt || {});

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  async function getConfig() {
    if (!hasChromeStorage()) {
      return ns.buildDefaultConfig();
    }
    const result = await chrome.storage.local.get([ns.STORAGE_KEY]);
    return ns.normalizeConfig(result ? result[ns.STORAGE_KEY] : null);
  }

  async function saveConfig(config) {
    const normalized = ns.normalizeConfig(config);
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [ns.STORAGE_KEY]: normalized });
    }
    return normalized;
  }

  async function updateConfig(updater) {
    const current = await getConfig();
    const draft = structuredClone(current);
    const updated = (await updater(draft)) || draft;
    return saveConfig(updated);
  }

  function onConfigChanged(callback) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
      return () => {};
    }
    const listener = (changes, areaName) => {
      if (areaName !== 'local') return;
      if (!Object.prototype.hasOwnProperty.call(changes, ns.STORAGE_KEY)) return;
      const next = ns.normalizeConfig(changes[ns.STORAGE_KEY].newValue);
      callback(next);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  ns.Storage = {
    getConfig,
    saveConfig,
    updateConfig,
    onConfigChanged,
  };
})(globalThis);
