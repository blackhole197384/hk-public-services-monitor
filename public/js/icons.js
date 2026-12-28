/* ==========================================================================
   Company Logos & UI Icons for All 23 Services & 6 Categories
   Logo Loading Order:
     1. Local custom PNG in ./logos/<logoKey>.png (e.g. pccw.png, hkbn.png, hgc.png)
     2. Remote official brand icon (Simple Icons CDN or high-res site favicon)
     3. Built-in inline SVG badge fallback (never displays a broken image)
   ========================================================================== */
window.MonitorIcons = (function () {
  const UI = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    unknown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>',
    volumeOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    volumeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
    fullscreen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
    history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
  };

  const CATEGORY = {
    telecom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    mobile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>',
    microsoft: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
    social: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>'
  };

  // Remote company logo URLs used automatically if ./logos/<logoKey>.png is not uploaded yet
  const REMOTE_LOGO_URLS = {
    pccw: 'https://www.google.com/s2/favicons?domain=pccw.com&sz=128',
    hkbn: 'https://www.google.com/s2/favicons?domain=hkbn.net&sz=128',
    hgc: 'https://www.google.com/s2/favicons?domain=hgc.com.hk&sz=128',
    smartone: 'https://www.google.com/s2/favicons?domain=smartone.com&sz=128',
    '3hk': 'https://www.google.com/s2/favicons?domain=three.com.hk&sz=128',
    csl: 'https://www.google.com/s2/favicons?domain=hkcsl.com&sz=128',
    cmhk: 'https://www.google.com/s2/favicons?domain=hk.chinamobile.com&sz=128',
    m365: 'https://www.google.com/s2/favicons?domain=microsoft.com&sz=128',
    teams: 'https://www.google.com/s2/favicons?domain=teams.microsoft.com&sz=128',
    copilot: 'https://www.google.com/s2/favicons?domain=copilot.microsoft.com&sz=128',
    onedrive: 'https://www.google.com/s2/favicons?domain=onedrive.live.com&sz=128',
    aws: 'https://www.google.com/s2/favicons?domain=aws.amazon.com&sz=128',
    azure: 'https://www.google.com/s2/favicons?domain=azure.microsoft.com&sz=128',
    gcp: 'https://cdn.simpleicons.org/googlecloud',
    google: 'https://cdn.simpleicons.org/google',
    cloudflare: 'https://cdn.simpleicons.org/cloudflare',
    gmail: 'https://cdn.simpleicons.org/gmail',
    yahoo: 'https://www.google.com/s2/favicons?domain=mail.yahoo.com&sz=128',
    hotmail: 'https://www.google.com/s2/favicons?domain=outlook.live.com&sz=128',
    whatsapp: 'https://cdn.simpleicons.org/whatsapp',
    instagram: 'https://cdn.simpleicons.org/instagram',
    facebook: 'https://cdn.simpleicons.org/facebook',
    threads: 'https://cdn.simpleicons.org/threads'
  };

  // Full-bleed square icons that look best edge-to-edge without inner padding
  const FULL_BLEED_KEYS = new Set(['pccw']);

  function badgeSvg(bg, fg, text) {
    return `<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
      <rect width="36" height="36" rx="8" fill="${bg}"/>
      <text x="18" y="22.5" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-weight="800" font-size="12.5" fill="${fg}">${text}</text>
    </svg>`;
  }

  const FALLBACK_SVGS = {
    pccw: badgeSvg('#004791', '#FFFFFF', 'PC'),
    hkbn: badgeSvg('#ECFDF5', '#047857', 'HK'),
    hgc: badgeSvg('#FEF2F2', '#DC2626', 'HG'),
    smartone: badgeSvg('#FEF2F2', '#DC2626', 'Sm'),
    '3hk': badgeSvg('#FFF7ED', '#EA580C', '3H'),
    csl: badgeSvg('#FEFCE8', '#CA8A04', 'CS'),
    cmhk: badgeSvg('#EFF6FF', '#0284C7', 'CM'),
    m365: `<svg viewBox="0 0 36 36"><rect width="36" height="36" rx="8" fill="#EFF6FF"/><rect x="8" y="8" width="9" height="9" fill="#F25022" rx="1"/><rect x="19" y="8" width="9" height="9" fill="#7FBA00" rx="1"/><rect x="8" y="19" width="9" height="9" fill="#00A4EF" rx="1"/><rect x="19" y="19" width="9" height="9" fill="#FFB900" rx="1"/></svg>`,
    teams: badgeSvg('#EEF2FF', '#4F46E5', 'Te'),
    copilot: badgeSvg('#F5F3FF', '#7C3AED', 'Co'),
    onedrive: badgeSvg('#EFF6FF', '#0078D4', 'OD'),
    aws: badgeSvg('#FFF7ED', '#EA580C', 'AW'),
    azure: badgeSvg('#EFF6FF', '#0078D4', 'Az'),
    gcp: badgeSvg('#FEF2F2', '#1A73E8', 'GC'),
    google: badgeSvg('#F8FAFC', '#1A73E8', 'G'),
    cloudflare: badgeSvg('#FFF7ED', '#F38020', 'CF'),
    gmail: badgeSvg('#FEF2F2', '#DC2626', 'Gm'),
    yahoo: badgeSvg('#F5F3FF', '#6D28D9', 'Y!'),
    hotmail: badgeSvg('#EFF6FF', '#0284C7', 'Ho'),
    whatsapp: badgeSvg('#ECFDF5', '#16A34A', 'WA'),
    instagram: badgeSvg('#FDF2F8', '#DB2777', 'IG'),
    facebook: badgeSvg('#EFF6FF', '#1877F2', 'FB'),
    threads: badgeSvg('#F1F5F9', '#0F172A', '@')
  };

  function getFallbackSvg(logoKey, fallbackName) {
    if (FALLBACK_SVGS[logoKey]) return FALLBACK_SVGS[logoKey];
    const abbr = String(fallbackName || 'SV').slice(0, 2).toUpperCase();
    return badgeSvg('#EFF6FF', '#1E40AF', abbr);
  }

  function handleLogoError(imgEl) {
    const step = imgEl.getAttribute('data-logo-step');
    const key = imgEl.getAttribute('data-logo-key') || '';
    const name = imgEl.getAttribute('data-logo-name') || '';

    if (step === 'local' && REMOTE_LOGO_URLS[key]) {
      imgEl.setAttribute('data-logo-step', 'remote');
      imgEl.classList.remove('logo-bleed');
      imgEl.src = REMOTE_LOGO_URLS[key];
      return;
    }

    // Final fallback: swap in crisp inline SVG monogram so no broken image ever shows
    const parent = imgEl.parentElement;
    if (parent) {
      parent.classList.remove('service-logo-has-img', 'service-logo-bleed');
      parent.innerHTML = getFallbackSvg(key, name);
    }
  }

  function getServiceLogo(logoKey, fallbackName) {
    const safeKey = String(logoKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = String(fallbackName || 'Service').replace(/"/g, '&quot;');
    const localSrc = `./logos/${safeKey}.png`;
    const bleedCls = FULL_BLEED_KEYS.has(safeKey) ? ' logo-bleed' : '';

    return `<img class="service-logo-img${bleedCls}" src="${localSrc}" alt="${safeName} logo" loading="lazy" decoding="async" data-logo-step="local" data-logo-key="${safeKey}" data-logo-name="${safeName}" onerror="window.MonitorIcons.handleLogoError(this)" />`;
  }

  // DownDetector HK status pages opened when clicking a company logo
  const DOWNDETECTOR_URLS = {
      "pccw": "https://downdetector.hk/status/pccw/",
      "hkbn": "https://downdetector.hk/status/hong-kong-broadband/",
      "hgc": "https://downdetector.hk/status/hgc_broadband/",
      "smartone": "https://downdetector.hk/status/smartone/",
      "3hk": "https://downdetector.hk/status/3/",
      "csl": "https://downdetector.hk/status/csl/",
      "cmhk": "https://downdetector.hk/status/china-mobile/",
      "m365": "https://downdetector.hk/status/microsoft-365/",
      "teams": "https://downdetector.hk/status/teams/",
      "copilot": "https://downdetector.hk/status/microsoft-copilot/",
      "onedrive": "https://downdetector.hk/status/microsoftonedrive/",
      "aws": "https://downdetector.hk/status/aws-amazon-web-services/",
      "azure": "https://downdetector.hk/status/windows-azure/",
      "gcp": "https://downdetector.hk/status/google-cloud/",
      "google": "https://downdetector.hk/status/google/",
      "cloudflare": "https://downdetector.hk/status/cloudflare/",
      "gmail": "https://downdetector.hk/status/gmail/",
      "yahoo_mail": "https://downdetector.hk/status/yahoo-mail/",
      "hotmail": "https://downdetector.hk/status/outlook/",
      "whatsapp": "https://downdetector.hk/status/whatsapp/",
      "instagram": "https://downdetector.hk/status/instagram/",
      "facebook": "https://downdetector.hk/status/facebook/",
      "threads": "https://downdetector.hk/status/threads/"
  };

  function getDownDetectorUrl(serviceId, logoKey, fallbackName) {
    if (DOWNDETECTOR_URLS[serviceId]) return DOWNDETECTOR_URLS[serviceId];
    if (DOWNDETECTOR_URLS[logoKey]) return DOWNDETECTOR_URLS[logoKey];
    return `https://downdetector.hk/search/?q=${encodeURIComponent(fallbackName || serviceId || '')}`;
  }

  return { UI, CATEGORY, getServiceLogo, handleLogoError, getDownDetectorUrl };
})();
