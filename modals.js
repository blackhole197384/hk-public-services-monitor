/* ==========================================================================
   Modal Controllers:
   1. Setting Modal (Refresh Frequency, Sound Alerts, Alert Drill & Sync)
   2. Service Status History Modal (Default: Last 2 Days, Descending Order)
   ========================================================================== */
window.MonitorModals = (function () {
  const TWO_DAYS_MS = 48 * 60 * 60 * 1000;
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  function populateSettingsControls(appState) {
    document.getElementById('settingRefreshSelect').value = String(appState.settings.refreshIntervalSeconds);
    document.getElementById('settingAudioEnabled').checked = Boolean(appState.settings.audio.enabled);
    document.getElementById('settingAudioTrigger').value = appState.settings.audio.triggerOn || 'all_warnings';
    document.getElementById('settingAudioRepeat').value = String(appState.settings.audio.repeatSeconds || 8);
    const volPct = Math.round((Number(appState.settings.audio.volume) || 0.75) * 100);
    document.getElementById('settingAudioVolume').value = String(volPct);
    document.getElementById('settingAudioVolumeLabel').textContent = `${volPct}%`;
  }

  function getFilteredDescendingHistory(appState) {
    const rangeFilter = document.getElementById('historyFilterRange').value;
    const catFilter = document.getElementById('historyFilterCategory').value;
    const typeFilter = document.getElementById('historyFilterType').value;

    const nowMs = Date.now();
    let cutoffMs = 0;
    if (rangeFilter === '48h') {
      cutoffMs = nowMs - TWO_DAYS_MS;
    } else if (rangeFilter === '24h') {
      cutoffMs = nowMs - ONE_DAY_MS;
    }

    const mapped = (appState.remoteHistory || []).map((e) => ({
      timestamp: e.timestamp,
      tsMs: Date.parse(e.timestamp || 0) || 0,
      serviceName: e.serviceName || e.serviceId,
      categoryLabel: e.categoryLabel || '—',
      eventType: e.toStatus === 'normal' ? 'recovery' : (e.toStatus === 'warning' ? 'warning' : 'unknown'),
      badge: `${String(e.fromStatus || '—').toUpperCase()} → ${String(e.toStatus || '—').toUpperCase()}`,
      detail: e.reason || ''
    }));

    return mapped
      .filter((row) => {
        if (cutoffMs > 0 && row.tsMs > 0 && row.tsMs < cutoffMs) return false;
        if (catFilter !== 'all' && row.categoryLabel !== catFilter) return false;
        if (typeFilter !== 'all' && row.eventType !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => b.tsMs - a.tsMs); // Strictly descending (newest first)
  }

  function renderHistoryTable(appState) {
    const tbody = document.getElementById('historyTableBody');
    const countLabel = document.getElementById('historyCountLabel');
    const rows = getFilteredDescendingHistory(appState);

    if (countLabel) {
      countLabel.textContent = `${rows.length} ${rows.length === 1 ? 'record' : 'records'} · Newest first`;
    }

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.2rem;">No matching status changes recorded in this time window.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((r) => `<tr>
      <td class="tabular-nums" style="white-space:nowrap;">${MonitorRenderer.escapeHtml(MonitorClock.formatHkTimestamp(r.timestamp))}</td>
      <td><strong>${MonitorRenderer.escapeHtml(r.serviceName)}</strong><br/><span style="color:var(--text-muted);font-size:0.7rem;">${MonitorRenderer.escapeHtml(r.categoryLabel)}</span></td>
      <td><strong>${MonitorRenderer.escapeHtml(r.badge)}</strong></td>
      <td>${MonitorRenderer.escapeHtml(r.detail)}</td>
    </tr>`).join('');
  }

  function exportHistoryCsv(appState) {
    const rows = getFilteredDescendingHistory(appState);
    const header = ['Timestamp_HKT', 'Timestamp_UTC', 'Service', 'Category', 'Status_Transition', 'Details'];
    const lines = [header.join(',')];
    for (const r of rows) {
      const cols = [
        MonitorClock.formatHkTimestamp(r.timestamp),
        r.timestamp || '',
        r.serviceName || '',
        r.categoryLabel || '',
        r.badge || '',
        r.detail || ''
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(cols.join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hk-public-services-history-2days-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function init(appState, callbacks) {
    // Close modal on backdrop click or Escape key
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.hidden = true;
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((bd) => { bd.hidden = true; });
      }
    });

    // Settings modal tabs
    document.querySelectorAll('[data-settings-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.getAttribute('data-settings-tab');
        document.querySelectorAll('[data-settings-tab]').forEach((b) => b.classList.toggle('active', b === tabBtn));
        document.querySelectorAll('[data-settings-pane]').forEach((pane) => {
          pane.hidden = pane.getAttribute('data-settings-pane') !== target;
        });
      });
    });

    // Open Setting modal
    document.getElementById('openSettingsBtn').addEventListener('click', () => {
      populateSettingsControls(appState);
      openModal('settingsModalBackdrop');
    });

    document.getElementById('closeSettingsBtn').addEventListener('click', () => {
      closeModal('settingsModalBackdrop');
    });

    // Refresh & Audio settings handlers
    document.getElementById('settingRefreshSelect').addEventListener('change', (e) => {
      appState.settings.refreshIntervalSeconds = Number(e.target.value) || 300;
      MonitorStorage.save(appState.settings);
      callbacks.onRefreshIntervalChanged();
    });

    document.getElementById('settingAudioEnabled').addEventListener('change', (e) => {
      appState.settings.audio.enabled = e.target.checked;
      MonitorStorage.save(appState.settings);
      callbacks.onSettingsUpdated();
    });

    document.getElementById('settingAudioTrigger').addEventListener('change', (e) => {
      appState.settings.audio.triggerOn = e.target.value;
      MonitorStorage.save(appState.settings);
      callbacks.onSettingsUpdated();
    });

    document.getElementById('settingAudioRepeat').addEventListener('change', (e) => {
      appState.settings.audio.repeatSeconds = Number(e.target.value) || 8;
      MonitorStorage.save(appState.settings);
      callbacks.onSettingsUpdated();
    });

    document.getElementById('settingAudioVolume').addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      document.getElementById('settingAudioVolumeLabel').textContent = `${pct}%`;
      appState.settings.audio.volume = pct / 100;
      MonitorStorage.save(appState.settings);
    });

    document.getElementById('testSoundBtn').addEventListener('click', async () => {
      await MonitorAudio.tryUnlock();
      MonitorAudio.playChime('critical', appState.settings.audio.volume);
      callbacks.onSettingsUpdated();
    });

    // Simulation Drill Buttons
    document.getElementById('simCriticalBtn').addEventListener('click', () => {
      callbacks.onRunSimulation('critical');
      closeModal('settingsModalBackdrop');
    });

    document.getElementById('simClearBtn').addEventListener('click', () => {
      callbacks.onRunSimulation(null);
      closeModal('settingsModalBackdrop');
    });

    // Export / Import Settings JSON
    document.getElementById('exportSettingsBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(appState.settings, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hk-monitor-settings.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('importSettingsInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result));
          if (imported.refreshIntervalSeconds) {
            appState.settings.refreshIntervalSeconds = Number(imported.refreshIntervalSeconds);
          }
          if (imported.audio) {
            appState.settings.audio = { ...appState.settings.audio, ...imported.audio };
          }
          MonitorStorage.save(appState.settings);
          populateSettingsControls(appState);
          callbacks.onRefreshIntervalChanged();
        } catch (_) {
          // Ignore malformed JSON silently without blocking kiosk
        }
      };
      reader.readAsText(file);
    });

    // History Modal (defaults to Last 2 Days, descending order)
    document.getElementById('openHistoryBtn').addEventListener('click', async () => {
      await callbacks.onLoadHistory();
      renderHistoryTable(appState);
      openModal('historyModalBackdrop');
    });

    document.getElementById('closeHistoryBtn').addEventListener('click', () => {
      closeModal('historyModalBackdrop');
    });

    document.getElementById('historyFilterRange').addEventListener('change', () => renderHistoryTable(appState));
    document.getElementById('historyFilterCategory').addEventListener('change', () => renderHistoryTable(appState));
    document.getElementById('historyFilterType').addEventListener('change', () => renderHistoryTable(appState));
    document.getElementById('exportHistoryCsvBtn').addEventListener('click', () => exportHistoryCsv(appState));
  }

  return {
    init
  };
})();
