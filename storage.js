/* ==========================================================================
   Browser localStorage State Manager (Refresh Interval & Audio Preferences)
   ========================================================================== */
window.MonitorStorage = (function () {
  const STORAGE_KEY = 'hk_public_services_monitor_v1';

  const DEFAULT_STATE = {
    refreshIntervalSeconds: 300,
    audio: {
      enabled: true,
      muted: false,
      volume: 0.75,
      repeatSeconds: 8,
      triggerOn: 'all_warnings' // 'all_warnings' | 'critical_only'
    }
  };

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
      const parsed = JSON.parse(raw);
      return {
        refreshIntervalSeconds: Number(parsed.refreshIntervalSeconds) >= 30
          ? Number(parsed.refreshIntervalSeconds)
          : DEFAULT_STATE.refreshIntervalSeconds,
        audio: {
          ...DEFAULT_STATE.audio,
          ...(parsed.audio || {})
        }
      };
    } catch (_) {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('Unable to persist settings to localStorage:', err);
    }
  }

  return {
    DEFAULT_STATE,
    load,
    save
  };
})();
