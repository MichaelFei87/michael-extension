(function initPopup() {
  'use strict';

  const { MichaelExt } = globalThis;
  const { MODULES_META, Storage, matchesUrl, getMatchingModulesForUrl, VERSION } = MichaelExt;

  const masterToggle = document.getElementById('master-toggle');
  const versionPill = document.getElementById('version-pill');
  const statusDot = document.getElementById('status-dot');
  const statusHost = document.getElementById('status-host');
  const statusBadge = document.getElementById('status-badge');
  const modulesListEl = document.getElementById('modules-list');

  let activeTab = null;
  let currentConfig = null;
  let currentStats = { totalCount: 0, modules: {} };

  function extractHostLabel(url) {
    if (!url) return '未知页面';
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.hostname;
      }
      return parsed.protocol.replace(':', '');
    } catch {
      return '浏览器页面';
    }
  }

  async function queryActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0] ? tabs[0] : null;
  }

  async function fetchLiveStats(tab) {
    if (!tab || typeof tab.id !== 'number') {
      return { totalCount: 0, modules: {} };
    }

    try {
      const direct = await chrome.tabs.sendMessage(tab.id, { type: 'MICHAEL_GET_PAGE_STATS' });
      if (direct && direct.ok && direct.data) {
        return direct.data;
      }
    } catch {
      // Content script is not injected on non-matching pages; fall back to background cache.
    }

    try {
      const bg = await chrome.runtime.sendMessage({
        type: 'MICHAEL_GET_TAB_STATE',
        tabId: tab.id,
      });
      if (bg && bg.ok && bg.stats) {
        return bg.stats;
      }
    } catch {
      // Ignore background communication failures.
    }

    return { totalCount: 0, modules: {} };
  }

  function renderStatus() {
    const url = activeTab ? activeTab.url || '' : '';
    const matched = getMatchingModulesForUrl(url);
    const hasActiveModule =
      currentConfig.enabled &&
      matched.some((meta) => currentConfig.modules[meta.id] && currentConfig.modules[meta.id].enabled);
    const totalCount = Number(currentStats.totalCount) || 0;

    statusHost.textContent = extractHostLabel(url);
    statusDot.className = 'dot';
    statusBadge.className = 'page-status';

    if (!currentConfig.enabled) {
      statusDot.classList.add('paused');
      statusBadge.classList.add('paused');
      statusBadge.textContent = '已暂停';
    } else if (hasActiveModule) {
      statusDot.classList.add('active');
      statusBadge.classList.add('active');
      statusBadge.textContent = totalCount > 0 ? `运行中 · ${totalCount}` : '运行中';
    } else if (matched.length > 0) {
      statusBadge.textContent = '已关闭';
    } else {
      statusBadge.textContent = '无匹配';
    }
  }

  function renderModules() {
    const url = activeTab ? activeTab.url || '' : '';
    modulesListEl.innerHTML = '';

    for (const meta of MODULES_META) {
      const modCfg = currentConfig.modules[meta.id];
      const isMatched = matchesUrl(meta, url);
      const isModuleOn = Boolean(modCfg && modCfg.enabled);
      const isActiveOnPage = Boolean(currentConfig.enabled && isModuleOn && isMatched);
      const modStats =
        currentStats && currentStats.modules && currentStats.modules[meta.id]
          ? currentStats.modules[meta.id]
          : null;
      const modCount = modStats ? Number(modStats.count) || 0 : 0;

      const row = document.createElement('div');
      row.className = `module-row${isMatched ? ' matched' : ''}${!currentConfig.enabled || !isModuleOn ? ' off' : ''}`;
      row.dataset.moduleId = meta.id;

      const left = document.createElement('div');
      left.className = 'module-left';

      const dot = document.createElement('span');
      dot.className = 'dot';
      if (!currentConfig.enabled && isModuleOn) {
        dot.classList.add('paused');
      } else if (isActiveOnPage) {
        dot.classList.add('active');
      } else if (currentConfig.enabled && isModuleOn) {
        dot.classList.add('enabled');
      }

      const info = document.createElement('div');
      info.className = 'module-info';

      const name = document.createElement('span');
      name.className = 'module-name';
      name.textContent = meta.shortName || meta.name;

      const site = document.createElement('span');
      site.className = 'module-site';
      site.textContent = meta.siteLabel;

      info.append(name, site);
      left.append(dot, info);

      const right = document.createElement('div');
      right.className = 'module-right';

      const state = document.createElement('span');
      state.className = 'module-state';
      if (!isModuleOn) {
        state.textContent = '已关闭';
      } else if (!currentConfig.enabled) {
        state.classList.add('paused');
        state.textContent = '已暂停';
      } else if (isMatched) {
        state.classList.add('active');
        state.textContent = modCount > 0 ? `生效中 · ${modCount}` : '生效中';
      } else {
        state.textContent = '已启用';
      }

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'switch small';
      toggleLabel.title = meta.shortName || meta.name;

      const toggleInput = document.createElement('input');
      toggleInput.type = 'checkbox';
      toggleInput.checked = isModuleOn;
      toggleInput.addEventListener('change', async () => {
        currentConfig = await Storage.updateConfig((draft) => {
          draft.modules[meta.id].enabled = toggleInput.checked;
        });
        await refreshStatsAndRender();
      });

      const toggleSlider = document.createElement('span');
      toggleSlider.className = 'slider';
      toggleLabel.append(toggleInput, toggleSlider);

      right.append(state, toggleLabel);
      row.append(left, right);
      modulesListEl.appendChild(row);
    }
  }

  async function refreshStatsAndRender() {
    await new Promise((resolve) => setTimeout(resolve, 160));
    currentStats = await fetchLiveStats(activeTab);
    renderStatus();
    renderModules();
  }

  async function init() {
    versionPill.textContent = `v${VERSION}`;
    activeTab = await queryActiveTab();
    currentConfig = await Storage.getConfig();
    masterToggle.checked = Boolean(currentConfig.enabled);
    currentStats = await fetchLiveStats(activeTab);

    renderStatus();
    renderModules();

    masterToggle.addEventListener('change', async () => {
      currentConfig = await Storage.updateConfig((draft) => {
        draft.enabled = masterToggle.checked;
      });
      await refreshStatsAndRender();
    });
  }

  init();
})();
