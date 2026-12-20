/* ==========================================================================
   Main Application Controller
   - Polling loop, countdown timer, exponential retry & auto-reconnect
   - Kiosk mode (?kiosk=1 & ?refresh=N), Fullscreen toggle, Audio unlock
   ========================================================================== */
(function () {
  const params = new URLSearchParams(window.location.search);
  const isKiosk = params.get('kiosk') === '1' || params.get('kiosk') === 'true';

  const settings = MonitorStorage.load();
  const urlRefreshMin = Number(params.get('refresh'));
  if (urlRefreshMin >= 1 && urlRefreshMin <= 60) {
    settings.refreshIntervalSeconds = Math.round(urlRefreshMin * 60);
  }

  const appState = {
    settings,
    rawPayload: null,
    activePayload: null,
    remoteHistory: [],
    simulationMode: null // null | 'critical'
  };

  const fetchHealth = {
    lastSuccessIso: null,
    fetchError: null,
    consecutiveFailures: 0,
    retryInSeconds: 0
  };

  let countdownSeconds = appState.settings.refreshIntervalSeconds;
  let isFetching = false;
  let lastManualRefreshMs = 0;

  function applySimulationOverlay(basePayload) {
    if (!basePayload) return null;
    const cloned = JSON.parse(JSON.stringify(basePayload));
    if (appState.simulationMode === 'critical') {
      const nowIso = new Date().toISOString();
      cloned.services = cloned.services.map((svc) => {
        if (svc.id === 'pccw') {
          return {
            ...svc,
            status: 'warning',
            severity: 'critical',
            incidentId: 'sim_crit_pccw_drill',
            message: '[DRILL] Simulated IODA critical BGP routing drop on AS4760',
            checkedAt: nowIso
          };
        }
        if (svc.id === 'whatsapp') {
          return {
            ...svc,
            status: 'warning',
            severity: 'warning',
            incidentId: 'sim_warn_whatsapp_drill',
            message: '[DRILL] Simulated elevated Globalping HTTPS latency (4,820 ms)',
            checkedAt: nowIso
          };
        }
        return svc;
      });
    }
    return cloned;
  }

  function refreshView() {
    appState.activePayload = applySimulationOverlay(appState.rawPayload);
    MonitorRenderer.renderAudioButton(
      document.getElementById('audioToggleBtn'),
      appState.settings.audio,
      MonitorAudio.isUnlocked()
    );

    if (!appState.activePayload) return;

    MonitorStorage.pruneResolvedAcknowledgements(appState.settings, appState.activePayload.services);
    const unackedWarnings = MonitorRenderer.renderDashboard(appState.activePayload, appState, fetchHealth);
    MonitorAudio.syncAlertLoop(unackedWarnings, appState.settings.audio);
  }

  async function fetchHistoryData() {
    try {
      const res = await fetch(`./data/history.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const doc = await res.json();
        if (doc && Array.isArray(doc.events)) {
          appState.remoteHistory = doc.events;
        }
      }
    } catch (_) {
      // Retain previously cached history
    }
  }

  async function pollStatus(isManual = false) {
    if (isFetching) return;
    isFetching = true;
    const refreshBtn = document.getElementById('manualRefreshBtn');
    if (refreshBtn) refreshBtn.classList.add('spin-active');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(`./data/status.json?t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`HTTP_${res.status}`);
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.services)) {
        throw new Error('INVALID_SCHEMA');
      }

      appState.rawPayload = data;
      fetchHealth.lastSuccessIso = new Date().toISOString();
      fetchHealth.fetchError = null;
      fetchHealth.consecutiveFailures = 0;
      fetchHealth.retryInSeconds = 0;
      countdownSeconds = appState.settings.refreshIntervalSeconds;
      refreshView();
    } catch (err) {
      fetchHealth.consecutiveFailures += 1;
      const errCode = err.name === 'AbortError' ? 'FETCH_TIMEOUT' : (err.message || 'NETWORK_OFFLINE');
      fetchHealth.fetchError = errCode;
      // Automatic exponential retry backoff: 15s -> 30s -> 60s
      const retrySec = Math.min(60, 15 * Math.pow(2, fetchHealth.consecutiveFailures - 1));
      fetchHealth.retryInSeconds = retrySec;
      countdownSeconds = retrySec;
      refreshView();
    } finally {
      isFetching = false;
      if (refreshBtn) {
        setTimeout(() => refreshBtn.classList.remove('spin-active'), 350);
      }
    }
  }

  function setupToolbarAndEvents() {
    if (isKiosk) {
      document.body.classList.add('kiosk-mode');
      const kioskPill = document.getElementById('kioskModePill');
      if (kioskPill) kioskPill.hidden = false;
      MonitorAudio.tryUnlock();
    }

    // Unlock Web Audio automatically on first click anywhere on the dashboard
    document.addEventListener('click', async () => {
      if (!MonitorAudio.isUnlocked()) {
        const ok = await MonitorAudio.tryUnlock();
        if (ok) refreshView();
      }
    }, { passive: true });

    // Delegate Acknowledge button clicks (from Top Banner or Service Card)
    document.addEventListener('click', (e) => {
      const ackBtn = e.target.closest('[data-ack-service]');
      if (!ackBtn || !appState.activePayload) return;
      const serviceId = ackBtn.getAttribute('data-ack-service');
      const svc = appState.activePayload.services.find((s) => s.id === serviceId);
      if (svc) {
        MonitorModals.openAckModal(svc, appState);
      }
    });

    // Clear simulation badge click
    const simBadge = document.getElementById('simActiveIndicator');
    if (simBadge) {
      simBadge.addEventListener('click', () => {
        appState.simulationMode = null;
        refreshView();
      });
    }

    // Audio Mute / Unmute Header Control (Q6, Q13)
    document.getElementById('audioToggleBtn').addEventListener('click', async (e) => {
      e.stopPropagation();
      const wasUnlocked = MonitorAudio.isUnlocked();
      await MonitorAudio.tryUnlock();

      if (!appState.settings.audio.enabled) {
        appState.settings.audio.enabled = true;
        appState.settings.audio.muted = false;
      } else if (!wasUnlocked && !appState.settings.audio.muted) {
        // First click when locked simply unlocks audio without muting
        appState.settings.audio.muted = false;
      } else {
        appState.settings.audio.muted = !appState.settings.audio.muted;
      }
      MonitorStorage.save(appState.settings);
      refreshView();
    });

    // Manual Refresh Button with 5s cooldown (Q13)
    document.getElementById('manualRefreshBtn').addEventListener('click', () => {
      const now = Date.now();
      if (now - lastManualRefreshMs < 5000) return;
      lastManualRefreshMs = now;
      pollStatus(true);
    });

    // Fullscreen Mode Toggle (Q13)
    const fsBtn = document.getElementById('fullscreenBtn');
    const updateFsLabel = () => {
      const active = Boolean(document.fullscreenElement);
      fsBtn.querySelector('span').textContent = active ? 'Exit Fullscreen' : 'Fullscreen';
    };
    fsBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (_) {
        // Ignore fullscreen restriction if embedded
      }
      updateFsLabel();
    });
    document.addEventListener('fullscreenchange', updateFsLabel);

    // Auto-Reconnect when network comes back online (Q13)
    window.addEventListener('online', () => {
      pollStatus(true);
    });
    window.addEventListener('offline', () => {
      fetchHealth.fetchError = 'BROWSER_OFFLINE';
      fetchHealth.retryInSeconds = 15;
      countdownSeconds = 15;
      refreshView();
    });
  }

  function startTimers() {
    const clockEl = document.getElementById('hkLiveClock');
    const countdownEl = document.getElementById('nextRefreshCountdown');

    const tick = () => {
      if (clockEl) clockEl.textContent = MonitorClock.formatHeaderNow();
      countdownSeconds -= 1;
      if (countdownSeconds <= 0) {
        countdownSeconds = appState.settings.refreshIntervalSeconds;
        pollStatus(false);
      }
      if (countdownEl) {
        countdownEl.textContent = MonitorClock.formatCountdown(countdownSeconds);
      }
    };

    if (clockEl) clockEl.textContent = MonitorClock.formatHeaderNow();
    if (countdownEl) countdownEl.textContent = MonitorClock.formatCountdown(countdownSeconds);
    setInterval(tick, 1000);
  }

  // Initialize Modals & Boot Application
  MonitorModals.init(appState, {
    onAcknowledge(serviceId, operatorName) {
      if (!appState.activePayload) return;
      const svc = appState.activePayload.services.find((s) => s.id === serviceId);
      if (svc) {
        MonitorStorage.acknowledgeService(appState.settings, svc, operatorName);
        refreshView();
      }
    },
    onSettingsUpdated() {
      refreshView();
    },
    onRefreshIntervalChanged() {
      countdownSeconds = appState.settings.refreshIntervalSeconds;
      refreshView();
    },
    onRunSimulation(mode) {
      appState.simulationMode = mode;
      if (mode) {
        delete appState.settings.acknowledgements['pccw'];
        delete appState.settings.acknowledgements['whatsapp'];
      }
      refreshView();
    },
    async onLoadHistory() {
      await fetchHistoryData();
    }
  });

  setupToolbarAndEvents();
  startTimers();
  pollStatus(false);
  fetchHistoryData();
})();
