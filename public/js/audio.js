/* ==========================================================================
   Web Audio API Enterprise Alert Synthesizer (Zero External Audio Files)
   Repeats alert chime until all active alerts are acknowledged or muted.
   ========================================================================== */
window.MonitorAudio = (function () {
  let audioCtx = null;
  let unlocked = false;
  let loopTimer = null;
  let currentlyAlerting = false;
  let activeSeverity = 'warning';

  function ensureContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'running') {
      unlocked = true;
    }
    return audioCtx;
  }

  async function tryUnlock() {
    const ctx = ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      unlocked = ctx.state === 'running';
      return unlocked;
    } catch (_) {
      return false;
    }
  }

  function isUnlocked() {
    ensureContext();
    return unlocked;
  }

  function playChime(severity = 'critical', volume = 0.75) {
    const ctx = ensureContext();
    if (!ctx || ctx.state !== 'running') return false;

    const now = ctx.currentTime;
    const safeVol = Math.max(0.02, Math.min(1, Number(volume) || 0.75)) * 0.35;

    if (severity === 'critical') {
      // High-priority dual-pulse NOC alarm tone (880Hz -> 1174Hz -> 880Hz)
      const freqs = [880, 1174.66, 880];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.19);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.19);
        gain.gain.exponentialRampToValueAtTime(safeVol, now + idx * 0.19 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.19 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.19);
        osc.stop(now + idx * 0.19 + 0.17);
      });
    } else {
      // Warning gentle double chime (587Hz -> 784Hz)
      const freqs = [587.33, 783.99];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.22);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.22);
        gain.gain.exponentialRampToValueAtTime(safeVol * 0.8, now + idx * 0.22 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.22 + 0.19);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.22);
        osc.stop(now + idx * 0.22 + 0.2);
      });
    }
    return true;
  }

  function stopLoop() {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    currentlyAlerting = false;
  }

  function syncAlertLoop(unacknowledgedAlerts, audioConfig) {
    if (!audioConfig || !audioConfig.enabled || audioConfig.muted) {
      stopLoop();
      return;
    }

    const qualifying = (unacknowledgedAlerts || []).filter((svc) => {
      if (audioConfig.triggerOn === 'critical_only') {
        return svc.severity === 'critical';
      }
      return svc.status === 'warning';
    });

    if (qualifying.length === 0) {
      stopLoop();
      return;
    }

    const hasCritical = qualifying.some((s) => s.severity === 'critical');
    const nextSeverity = hasCritical ? 'critical' : 'warning';
    const cadenceMs = Math.max(4, Number(audioConfig.repeatSeconds) || 8) * 1000;

    if (!currentlyAlerting || activeSeverity !== nextSeverity) {
      stopLoop();
      currentlyAlerting = true;
      activeSeverity = nextSeverity;
      playChime(activeSeverity, audioConfig.volume);
      loopTimer = setInterval(() => {
        playChime(activeSeverity, audioConfig.volume);
      }, cadenceMs);
    }
  }

  return {
    tryUnlock,
    isUnlocked,
    playChime,
    stopLoop,
    syncAlertLoop
  };
})();
