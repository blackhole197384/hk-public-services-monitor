/* ==========================================================================
   Modal Controllers:
   1. Operator Alert Acknowledgement Popup (Dropdown -> Yes) (Q11)
   2. Operator & Dashboard Settings Modal (Add/Rename/Remove + Refresh + Sound)
   3. Alert History & Audit Log Modal (Status Changes + CSV Export) (Q13)
   ========================================================================== */
window.MonitorModals = (function () {
  let pendingAckServiceId = null;
  let renamingIndex = null;
  let confirmingRemoveIndex = null;

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  // 1. Alert Acknowledgement Modal (Q11)
  function openAckModal(svc, appState) {
    if (!svc) return;
    pendingAckServiceId = svc.id;
    document.getElementById('ackServiceName').textContent = `${svc.name} (${svc.categoryLabel})`;
    document.getElementById('ackServiceDetail').textContent = svc.message || 'Service disruption reported';

    const selectEl = document.getElementById('ackOperatorSelect');
    const operators = appState.settings.operators.length > 0
      ? appState.settings.operators
      : ['Operator'];

    selectEl.innerHTML = operators
      .map((op) => `<option value="${MonitorRenderer.escapeHtml(op)}">${MonitorRenderer.escapeHtml(op)}</option>`)
      .join('');

    openModal('ackModalBackdrop');
    selectEl.focus();
  }

  // 2. Operator & System Settings Modal (Q4, Q6, Q11)
  function renderOperatorsList(appState, onChange) {
    const container = document.getElementById('operatorRowsContainer');
    if (!container) return;

    const ops = appState.settings.operators;
    if (ops.length === 0) {
      container.innerHTML = '<p class="form-hint">No operators configured. Add an operator below.</p>';
      return;
    }

    container.innerHTML = ops.map((name, idx) => {
      if (renamingIndex === idx) {
        return `<div class="operator-row">
          <input type="text" class="form-input" id="renameInput_${idx}" value="${MonitorRenderer.escapeHtml(name)}" style="max-width:14rem;" maxlength="40" />
          <button type="button" class="btn btn-primary" data-op-save="${idx}">Save</button>
          <button type="button" class="btn" data-op-cancel>Cancel</button>
        </div>`;
      }
      const removeBtn = confirmingRemoveIndex === idx
        ? `<button type="button" class="btn btn-danger" data-op-confirm-remove="${idx}">Confirm Remove</button>
           <button type="button" class="btn" data-op-cancel>Cancel</button>`
        : `<button type="button" class="btn" data-op-remove="${idx}" ${ops.length <= 1 ? 'disabled title="At least one operator is required"' : ''}>Remove</button>`;

      return `<div class="operator-row">
        <span class="operator-name-label">${MonitorRenderer.escapeHtml(name)}</span>
        <button type="button" class="btn" data-op-rename="${idx}">Rename</button>
        ${removeBtn}
      </div>`;
    }).join('');

    // Wire row events
    container.querySelectorAll('[data-op-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renamingIndex = Number(btn.getAttribute('data-op-rename'));
        confirmingRemoveIndex = null;
        renderOperatorsList(appState, onChange);
        const inp = document.getElementById(`renameInput_${renamingIndex}`);
        if (inp) inp.focus();
      });
    });

    container.querySelectorAll('[data-op-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-op-save'));
        const inp = document.getElementById(`renameInput_${idx}`);
        const val = inp ? inp.value.trim() : '';
        if (val) {
          appState.settings.operators[idx] = val;
          MonitorStorage.save(appState.settings);
          renamingIndex = null;
          renderOperatorsList(appState, onChange);
          onChange();
        }
      });
    });

    container.querySelectorAll('[data-op-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        confirmingRemoveIndex = Number(btn.getAttribute('data-op-remove'));
        renamingIndex = null;
        renderOperatorsList(appState, onChange);
      });
    });

    container.querySelectorAll('[data-op-confirm-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-op-confirm-remove'));
        if (appState.settings.operators.length > 1) {
          appState.settings.operators.splice(idx, 1);
          MonitorStorage.save(appState.settings);
        }
        confirmingRemoveIndex = null;
        renderOperatorsList(appState, onChange);
        onChange();
      });
    });

    container.querySelectorAll('[data-op-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renamingIndex = null;
        confirmingRemoveIndex = null;
        renderOperatorsList(appState, onChange);
      });
    });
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

  // 3. Alert History & Audit Log Modal (Q13)
  function getMergedHistory(remoteHistoryEvents, localAckEvents) {
    const remote = (remoteHistoryEvents || []).map((e) => ({
      timestamp: e.timestamp,
      serviceName: e.serviceName || e.serviceId,
      categoryLabel: e.categoryLabel || '—',
      eventType: e.toStatus === 'normal' ? 'recovery' : (e.toStatus === 'warning' ? 'warning' : 'unknown'),
      badge: `${String(e.fromStatus || '—').toUpperCase()} → ${String(e.toStatus || '—').toUpperCase()}`,
      detail: e.reason || ''
    }));

    const acks = (localAckEvents || []).map((a) => ({
      timestamp: a.timestamp,
      serviceName: a.serviceName || a.serviceId,
      categoryLabel: a.categoryLabel || '—',
      eventType: 'ack',
      badge: `ACKNOWLEDGED (${a.operatorName})`,
      detail: a.reason || ''
    }));

    return [...remote, ...acks].sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0));
  }

  function renderHistoryTable(appState) {
    const catFilter = document.getElementById('historyFilterCategory').value;
    const typeFilter = document.getElementById('historyFilterType').value;
    const tbody = document.getElementById('historyTableBody');

    const merged = getMergedHistory(appState.remoteHistory, appState.settings.localAckHistory).filter((row) => {
      if (catFilter !== 'all' && row.categoryLabel !== catFilter) return false;
      if (typeFilter !== 'all' && row.eventType !== typeFilter) return false;
      return true;
    });

    if (merged.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.2rem;">No matching history events recorded yet.</td></tr>';
      return;
    }

    tbody.innerHTML = merged.map((r) => `<tr>
      <td class="tabular-nums" style="white-space:nowrap;">${MonitorRenderer.escapeHtml(MonitorClock.formatHkTimestamp(r.timestamp))}</td>
      <td><strong>${MonitorRenderer.escapeHtml(r.serviceName)}</strong><br/><span style="color:var(--text-muted);font-size:0.7rem;">${MonitorRenderer.escapeHtml(r.categoryLabel)}</span></td>
      <td><strong>${MonitorRenderer.escapeHtml(r.badge)}</strong></td>
      <td>${MonitorRenderer.escapeHtml(r.detail)}</td>
    </tr>`).join('');
  }

  function exportHistoryCsv(appState) {
    const merged = getMergedHistory(appState.remoteHistory, appState.settings.localAckHistory);
    const header = ['Timestamp_HKT', 'Timestamp_UTC', 'Service', 'Category', 'Transition_Or_Action', 'Details'];
    const lines = [header.join(',')];
    for (const r of merged) {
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
    a.download = `hk-public-services-alert-history-${new Date().toISOString().slice(0, 10)}.csv`;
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

    // Acknowledge modal buttons
    document.getElementById('ackConfirmYesBtn').addEventListener('click', () => {
      const op = document.getElementById('ackOperatorSelect').value;
      if (pendingAckServiceId && op) {
        callbacks.onAcknowledge(pendingAckServiceId, op);
      }
      pendingAckServiceId = null;
      closeModal('ackModalBackdrop');
    });

    document.getElementById('ackCancelBtn').addEventListener('click', () => {
      pendingAckServiceId = null;
      closeModal('ackModalBackdrop');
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

    // Open Settings button
    document.getElementById('openSettingsBtn').addEventListener('click', () => {
      renamingIndex = null;
      confirmingRemoveIndex = null;
      renderOperatorsList(appState, callbacks.onSettingsUpdated);
      populateSettingsControls(appState);
      openModal('settingsModalBackdrop');
    });

    document.getElementById('closeSettingsBtn').addEventListener('click', () => {
      closeModal('settingsModalBackdrop');
    });

    // Add Operator
    const addOpHandler = () => {
      const inp = document.getElementById('newOperatorInput');
      const name = inp.value.trim();
      if (!name) return;
      if (!appState.settings.operators.includes(name)) {
        appState.settings.operators.push(name);
        MonitorStorage.save(appState.settings);
        renderOperatorsList(appState, callbacks.onSettingsUpdated);
        callbacks.onSettingsUpdated();
      }
      inp.value = '';
      inp.focus();
    };
    document.getElementById('addOperatorBtn').addEventListener('click', addOpHandler);
    document.getElementById('newOperatorInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addOpHandler();
      }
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
      a.download = 'hk-monitor-operator-settings.json';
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
          if (Array.isArray(imported.operators) && imported.operators.length > 0) {
            appState.settings.operators = imported.operators;
          }
          if (imported.refreshIntervalSeconds) {
            appState.settings.refreshIntervalSeconds = Number(imported.refreshIntervalSeconds);
          }
          if (imported.audio) {
            appState.settings.audio = { ...appState.settings.audio, ...imported.audio };
          }
          MonitorStorage.save(appState.settings);
          renderOperatorsList(appState, callbacks.onSettingsUpdated);
          populateSettingsControls(appState);
          callbacks.onRefreshIntervalChanged();
        } catch (_) {
          // Ignore malformed JSON silently without blocking kiosk
        }
      };
      reader.readAsText(file);
    });

    // History Modal
    document.getElementById('openHistoryBtn').addEventListener('click', async () => {
      await callbacks.onLoadHistory();
      renderHistoryTable(appState);
      openModal('historyModalBackdrop');
    });

    document.getElementById('closeHistoryBtn').addEventListener('click', () => {
      closeModal('historyModalBackdrop');
    });

    document.getElementById('historyFilterCategory').addEventListener('change', () => renderHistoryTable(appState));
    document.getElementById('historyFilterType').addEventListener('change', () => renderHistoryTable(appState));
    document.getElementById('exportHistoryCsvBtn').addEventListener('click', () => exportHistoryCsv(appState));
  }

  return {
    init,
    openAckModal
  };
})();
