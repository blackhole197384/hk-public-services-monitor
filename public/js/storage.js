/* ==========================================================================
   Browser localStorage State Manager (Operators, Audio, Refresh, Ack Log)
   ========================================================================== */
window.MonitorStorage = (function () {
  const STORAGE_KEY = 'hk_public_services_monitor_v1';

  const DEFAULT_STATE = {
    operators: ['John', 'Michael', 'Tony Li'],
    refreshIntervalSeconds: 300,
    audio: {
      enabled: true,
      muted: false,
      volume: 0.75,
      repeatSeconds: 8,
      triggerOn: 'all_warnings' // 'all_warnings' | 'critical_only'
    },
    acknowledgements: {},
    localAckHistory: []
  };

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        operators: Array.isArray(parsed.operators) && parsed.operators.length > 0
          ? parsed.operators
          : [...DEFAULT_STATE.operators],
        refreshIntervalSeconds: Number(parsed.refreshIntervalSeconds) >= 30
          ? Number(parsed.refreshIntervalSeconds)
          : DEFAULT_STATE.refreshIntervalSeconds,
        audio: {
          ...DEFAULT_STATE.audio,
          ...(parsed.audio || {})
        },
        acknowledgements: parsed.acknowledgements && typeof parsed.acknowledgements === 'object'
          ? parsed.acknowledgements
          : {},
        localAckHistory: Array.isArray(parsed.localAckHistory) ? parsed.localAckHistory : []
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

  function getActiveFingerprint(svc) {
    return svc.incidentId || `${svc.id}_${svc.status}_${svc.severity}`;
  }

  function getAcknowledgement(state, svc) {
    if (!svc || svc.status !== 'warning') return null;
    const ack = state.acknowledgements[svc.id];
    if (!ack) return null;
    const fp = getActiveFingerprint(svc);
    return ack.fingerprint === fp ? ack : null;
  }

  function pruneResolvedAcknowledgements(state, services) {
    let changed = false;
    const byId = new Map((services || []).map((s) => [s.id, s]));
    for (const serviceId of Object.keys(state.acknowledgements)) {
      const svc = byId.get(serviceId);
      if (!svc || svc.status === 'normal') {
        delete state.acknowledgements[serviceId];
        changed = true;
      }
    }
    if (changed) save(state);
  }

  function acknowledgeService(state, svc, operatorName) {
    const nowIso = new Date().toISOString();
    const fingerprint = getActiveFingerprint(svc);
    state.acknowledgements[svc.id] = {
      fingerprint,
      operatorName,
      acknowledgedAt: nowIso
    };
    state.localAckHistory.unshift({
      id: `ack_${Date.now()}_${svc.id}`,
      timestamp: nowIso,
      serviceId: svc.id,
      serviceName: svc.name,
      categoryLabel: svc.categoryLabel,
      operatorName,
      severity: svc.severity,
      reason: `Alert acknowledged by ${operatorName} (${svc.message || 'Disruption reported'})`
    });
    state.localAckHistory = state.localAckHistory.slice(0, 500);
    save(state);
  }

  return {
    DEFAULT_STATE,
    load,
    save,
    getActiveFingerprint,
    getAcknowledgement,
    pruneResolvedAcknowledgements,
    acknowledgeService
  };
})();
