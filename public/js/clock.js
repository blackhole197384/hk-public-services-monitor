/* ==========================================================================
   Hong Kong Time (Asia/Hong_Kong, UTC+8) Formatter & Live Clock
   ========================================================================== */
window.MonitorClock = (function () {
  const HK_TZ = 'Asia/Hong_Kong';

  const headerFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: HK_TZ,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const stampFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: HK_TZ,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const shortTimeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: HK_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  function formatHeaderNow() {
    return headerFormatter.format(new Date());
  }

  function formatHkTimestamp(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return stampFormatter.format(d);
  }

  function formatHkShortTime(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return shortTimeFormatter.format(d);
  }

  function formatCountdown(secondsRemaining) {
    const s = Math.max(0, Math.floor(secondsRemaining));
    const mins = String(Math.floor(s / 60)).padStart(2, '0');
    const secs = String(s % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  return {
    formatHeaderNow,
    formatHkTimestamp,
    formatHkShortTime,
    formatCountdown
  };
})();
