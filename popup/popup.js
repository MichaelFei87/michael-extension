(function initPopup() {
  'use strict';

  const { MichaelExt } = globalThis;
  const { MODULES_META, Storage, matchesUrl, getMatchingModulesForUrl, VERSION } = MichaelExt;

  const masterToggle = document.getElementById('master-toggle');
  const versionPill = document.getElementById('version-pill');
  const statusDot = document.getElementById('status-dot');
  const statusHost = document.getElementById('status-host');
  const statusBadge = document.getElementById('status-badge');
  const cleanedCountEl = document.getElementById('cleaned-count');
  const runNowBtn = document.getElementById('run-now-btn');
  const modulesCountEl = document.getElementById('modules-count');
  const modulesListEl = document.getElementById('modules-list');
  const activitySection = document.getElementById('activity-section');
  const activityCountEl = document.getElementById('activity-count');
  const activityListEl = document.getElementById('activity-list');
  const toastMsgEl = document.getElementById('toast-msg');

  let activeTab = null;
  let currentConfig = null;
  let currentStats = { totalCount: 0, modules: {} };
  let toastTimer = null;
  const expandedModules = new Set();

  const ACTION_LABEL_MAP = {
    hide: '已隐藏',
    'click-x': '已点 ×',
    'hide-fallback': '隐藏兜底',
    remove: '已移除',
    muted: '已静音',
  };

  function showToast(text) {
    toastMsgEl.textContent = text;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMsgEl.textContent = '';
    }, 1800);
  }

  function extractHostLabel(url) {
    if (!url) return '未知页面';
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.hostname;
      }
      return parsed.protocol.replace(':', '');
    } catch {
      return '浏览器内置页面';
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

    // Try asking the content script directly first for the freshest data.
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

    statusHost.textContent = extractHostLabel(url);
    cleanedCountEl.textContent = String(currentStats.totalCount || 0);

    statusDot.className = 'status-dot';
    statusBadge.className = 'status-badge';

    if (!currentConfig.enabled) {
      statusDot.classList.add('paused');
      statusBadge.classList.add('paused');
      statusBadge.textContent = '全局已暂停';
    } else if (hasActiveModule) {
      statusDot.classList.add('active');
      statusBadge.classList.add('active');
      statusBadge.textContent = '运行中';
    } else if (matched.length > 0) {
      statusBadge.textContent = '模块已关闭';
    } else {
      statusBadge.textContent = '当前页无匹配模块';
    }

    runNowBtn.disabled = !hasActiveModule;
  }

  function renderActivity() {
    const items = [];
    if (currentStats && currentStats.modules) {
      for (const modStats of Object.values(currentStats.modules)) {
        if (modStats && Array.isArray(modStats.recentItems)) {
          items.push(...modStats.recentItems);
        }
      }
    }
    items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    const displayItems = items.slice(0, 8);

    if (displayItems.length === 0) {
      activitySection.hidden = true;
      return;
    }

    activitySection.hidden = false;
    activityCountEl.textContent = `最近 ${displayItems.length} 条`;
    activityListEl.innerHTML = '';

    for (const item of displayItems) {
      const li = document.createElement('li');
      li.className = 'activity-item';
      li.title = `规则: ${item.rule || 'unknown'}`;

      const preview = document.createElement('span');
      preview.className = 'activity-preview';
      preview.textContent = item.preview || '广告卡片';

      const action = document.createElement('span');
      action.className = 'activity-action';
      action.textContent = ACTION_LABEL_MAP[item.action] || item.action || '已处理';

      li.append(preview, action);
      activityListEl.appendChild(li);
    }
  }

  function renderModules() {
    const url = activeTab ? activeTab.url || '' : '';
    modulesCountEl.textContent = `${MODULES_META.length} 个模块`;
    modulesListEl.innerHTML = '';

    for (const meta of MODULES_META) {
      const modCfg = currentConfig.modules[meta.id];
      const isMatched = matchesUrl(meta, url);
      const isEffectiveOn = Boolean(currentConfig.enabled && modCfg.enabled);

      const card = document.createElement('div');
      card.className = `module-card${isMatched ? ' matched' : ''}${!isEffectiveOn ? ' disabled' : ''}`;

      const header = document.createElement('div');
      header.className = 'module-header';

      const titleBlock = document.createElement('div');
      titleBlock.className = 'module-title-block';

      const title = document.createElement('h3');
      title.className = 'module-title';
      title.textContent = meta.name;

      const tags = document.createElement('div');
      tags.className = 'module-tags';

      const catTag = document.createElement('span');
      catTag.className = 'tag';
      catTag.textContent = meta.category;
      tags.appendChild(catTag);

      const siteTag = document.createElement('span');
      siteTag.className = 'tag';
      siteTag.textContent = meta.siteLabel;
      tags.appendChild(siteTag);

      if (isMatched) {
        const matchTag = document.createElement('span');
        matchTag.className = 'tag matched';
        matchTag.textContent = '匹配当前页';
        tags.appendChild(matchTag);
      }

      titleBlock.append(title, tags);

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'switch small';
      toggleLabel.title = `开启或关闭 ${meta.shortName}`;

      const toggleInput = document.createElement('input');
      toggleInput.type = 'checkbox';
      toggleInput.checked = Boolean(modCfg.enabled);
      toggleInput.addEventListener('change', async () => {
        currentConfig = await Storage.updateConfig((draft) => {
          draft.modules[meta.id].enabled = toggleInput.checked;
        });
        showToast(toggleInput.checked ? '已开启模块' : '已关闭模块');
        await refreshStatsAndRender();
      });

      const toggleSlider = document.createElement('span');
      toggleSlider.className = 'slider';
      toggleLabel.append(toggleInput, toggleSlider);

      header.append(titleBlock, toggleLabel);

      const desc = document.createElement('p');
      desc.className = 'module-desc';
      desc.textContent = meta.description;

      card.append(header, desc);

      if (Array.isArray(meta.optionSchema) && meta.optionSchema.length > 0) {
        const isExpanded = expandedModules.has(meta.id);

        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'options-toggle-btn';
        expandBtn.textContent = isExpanded ? '收起配置 ▴' : '展开配置 ▾';
        expandBtn.addEventListener('click', () => {
          if (expandedModules.has(meta.id)) {
            expandedModules.delete(meta.id);
          } else {
            expandedModules.add(meta.id);
          }
          renderModules();
        });
        card.appendChild(expandBtn);

        const optionsBox = document.createElement('div');
        optionsBox.className = 'module-options';
        optionsBox.hidden = !isExpanded;

        for (const field of meta.optionSchema) {
          const row = document.createElement('div');
          row.className = field.type === 'select' ? 'option-row stacked' : 'option-row';

          const info = document.createElement('div');
          info.className = 'option-info';

          const label = document.createElement('span');
          label.className = 'option-label';
          label.textContent = field.label;

          info.appendChild(label);
          if (field.description) {
            const fieldDesc = document.createElement('span');
            fieldDesc.className = 'option-desc';
            fieldDesc.textContent = field.description;
            info.appendChild(fieldDesc);
          }

          row.appendChild(info);

          if (field.type === 'select') {
            const select = document.createElement('select');
            select.className = 'option-select';
            for (const choice of field.choices || []) {
              const opt = document.createElement('option');
              opt.value = choice.value;
              opt.textContent = choice.label;
              opt.selected = modCfg.options[field.key] === choice.value;
              select.appendChild(opt);
            }
            select.addEventListener('change', async () => {
              currentConfig = await Storage.updateConfig((draft) => {
                draft.modules[meta.id].options[field.key] = select.value;
              });
              showToast('配置已生效');
              await refreshStatsAndRender();
            });
            row.appendChild(select);
          } else if (field.type === 'boolean') {
            const optSwitch = document.createElement('label');
            optSwitch.className = 'switch small';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = Boolean(modCfg.options[field.key]);
            checkbox.addEventListener('change', async () => {
              currentConfig = await Storage.updateConfig((draft) => {
                draft.modules[meta.id].options[field.key] = checkbox.checked;
              });
              showToast('配置已生效');
              await refreshStatsAndRender();
            });

            const slider = document.createElement('span');
            slider.className = 'slider';
            optSwitch.append(checkbox, slider);
            row.appendChild(optSwitch);
          }

          optionsBox.appendChild(row);
        }

        card.appendChild(optionsBox);
      }

      modulesListEl.appendChild(card);
    }
  }

  async function refreshStatsAndRender() {
    // Allow content script a brief moment to apply newly toggled config before querying live stats.
    await new Promise((resolve) => setTimeout(resolve, 160));
    currentStats = await fetchLiveStats(activeTab);
    renderStatus();
    renderModules();
    renderActivity();
  }

  async function init() {
    versionPill.textContent = `v${VERSION}`;
    activeTab = await queryActiveTab();
    currentConfig = await Storage.getConfig();
    masterToggle.checked = Boolean(currentConfig.enabled);
    currentStats = await fetchLiveStats(activeTab);

    // Auto-expand modules matching the active tab so relevant settings are immediately visible.
    const activeUrl = activeTab ? activeTab.url || '' : '';
    const matched = getMatchingModulesForUrl(activeUrl);
    for (const meta of matched) {
      expandedModules.add(meta.id);
    }

    renderStatus();
    renderModules();
    renderActivity();

    masterToggle.addEventListener('change', async () => {
      currentConfig = await Storage.updateConfig((draft) => {
        draft.enabled = masterToggle.checked;
      });
      showToast(masterToggle.checked ? 'Michael 已启用' : 'Michael 已暂停');
      await refreshStatsAndRender();
    });

    runNowBtn.addEventListener('click', async () => {
      if (!activeTab || typeof activeTab.id !== 'number') return;
      runNowBtn.disabled = true;
      try {
        const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'MICHAEL_RUN_NOW' });
        if (res && res.ok && res.data) {
          currentStats = res.data;
          renderStatus();
          renderActivity();
          showToast(`扫描完成 · 共 ${currentStats.totalCount || 0} 条`);
        }
      } catch {
        showToast('请先刷新当前页面');
      } finally {
        renderStatus();
      }
    });
  }

  init();
})();
