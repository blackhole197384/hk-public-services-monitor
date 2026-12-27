'use strict';

const { fetchWithRetry } = require('./httpProbe');

/**
 * Checks Cloudflare Statuspage JSON API (overall + HKG Hong Kong PoP).
 */
async function checkCloudflareFeed(feedUrl) {
  const { res, latencyMs, error } = await fetchWithRetry(feedUrl, { accept: 'application/json' }, 2);
  if (!res || !res.ok) {
    return { available: false, errorCode: error || `HTTP_${res ? res.status : 0}` };
  }
  try {
    const data = await res.json();
    const indicator = (data.status && data.status.indicator) || 'none';
    const desc = (data.status && data.status.description) || 'All Systems Operational';
    const hkgComp = (data.components || []).find((c) => /hong kong|\(hkg\)/i.test(c.name || ''));
    const hkgDegraded = hkgComp && hkgComp.status && !['operational', 'under_maintenance'].includes(hkgComp.status);

    if (indicator === 'critical' || indicator === 'major' || (hkgComp && hkgComp.status === 'major_outage')) {
      return {
        available: true,
        status: 'warning',
        severity: 'critical',
        incidentId: `cf_${indicator}_${hkgComp ? hkgComp.status : 'global'}`,
        message: hkgDegraded ? `Hong Kong (HKG): ${hkgComp.status.replace(/_/g, ' ')}` : desc,
        latencyMs
      };
    }
    if (indicator === 'minor' || hkgDegraded) {
      return {
        available: true,
        status: 'warning',
        severity: 'warning',
        incidentId: `cf_minor_${hkgComp ? hkgComp.status : 'global'}`,
        message: hkgDegraded ? `Hong Kong (HKG): ${hkgComp.status.replace(/_/g, ' ')}` : desc,
        latencyMs
      };
    }
    return { available: true, status: 'normal', severity: 'ok', incidentId: null, message: 'No significant problem reported', latencyMs };
  } catch (_) {
    return { available: false, errorCode: 'JSON_PARSE_ERROR' };
  }
}

/**
 * Checks Google JSON incident feeds (GCP, Google Search, Google Workspace/Gmail).
 */
async function checkGoogleIncidentsJson(feedUrl, options = {}) {
  const { res, latencyMs, error } = await fetchWithRetry(feedUrl, { accept: 'application/json' }, 2);
  if (!res || !res.ok) {
    return { available: false, errorCode: error || `HTTP_${res ? res.status : 0}` };
  }
  try {
    const incidents = await res.json();
    if (!Array.isArray(incidents)) {
      return { available: false, errorCode: 'INVALID_FEED_FORMAT' };
    }
    const nowMs = Date.now();
    const recentCutoff = nowMs - 7 * 24 * 3600 * 1000;

    const active = incidents.filter((inc) => {
      if (!inc || inc.end) return false;
      const beginMs = inc.begin ? Date.parse(inc.begin) : nowMs;
      if (beginMs < recentCutoff) return false;
      if (options.productKeyword) {
        const blob = JSON.stringify(inc.affected_products || inc.service_name || inc.external_desc || '');
        if (!new RegExp(options.productKeyword, 'i').test(blob)) return false;
      }
      return true;
    });

    if (active.length === 0) {
      return { available: true, status: 'normal', severity: 'ok', incidentId: null, message: 'No significant problem reported', latencyMs };
    }

    const top = active[0];
    const sevRaw = String(top.severity || top.status_impact || '').toLowerCase();
    const isCritical = sevRaw === 'high' || sevRaw.includes('outage');
    return {
      available: true,
      status: 'warning',
      severity: isCritical ? 'critical' : 'warning',
      incidentId: String(top.id || top.number || top.uri || `google_inc_${active.length}`),
      message: String(top.external_desc || top.service_name || 'Active service incident reported').slice(0, 140),
      latencyMs
    };
  } catch (_) {
    return { available: false, errorCode: 'JSON_PARSE_ERROR' };
  }
}

/**
 * Checks RSS XML status feeds (AWS ap-east-1 Hong Kong & Azure Status).
 */
async function checkRssFeed(feedUrl, providerLabel) {
  const { res, latencyMs, error } = await fetchWithRetry(feedUrl, { accept: 'application/rss+xml, application/xml, text/xml' }, 2);
  if (!res || !res.ok) {
    return { available: false, errorCode: error || `HTTP_${res ? res.status : 0}` };
  }
  try {
    const xml = await res.text();
    if (!xml.includes('<rss') && !xml.includes('<feed')) {
      return { available: false, errorCode: 'INVALID_XML_FEED' };
    }
    const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
    const recentWindowMs = 6 * 3600 * 1000; // Last 6 hours
    for (const itemXml of items.slice(0, 5)) {
      const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const pubMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const guidMatch = itemXml.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i);
      const title = (titleMatch ? titleMatch[1] : '').trim();
      const pubMs = pubMatch ? Date.parse(pubMatch[1].trim()) : 0;

      if (pubMs && Date.now() - pubMs <= recentWindowMs) {
        if (!/resolved|informational|operating normally|recovered/i.test(title)) {
          const isCritical = /outage|down|critical|major|severe/i.test(title);
          return {
            available: true,
            status: 'warning',
            severity: isCritical ? 'critical' : 'warning',
            incidentId: (guidMatch ? guidMatch[1].trim() : `${providerLabel}_${pubMs}`).slice(0, 80),
            message: title.slice(0, 140) || `${providerLabel} active alert`,
            latencyMs
          };
        }
      }
    }
    return { available: true, status: 'normal', severity: 'ok', incidentId: null, message: 'No significant problem reported', latencyMs };
  } catch (_) {
    return { available: false, errorCode: 'XML_PARSE_ERROR' };
  }
}

/**
 * Fetches Meta Status public orgs JSON once per cycle for WhatsApp, Instagram, Facebook, Threads.
 */
async function fetchMetaStatusSummary() {
  const { res } = await fetchWithRetry('https://metastatus.com/data/orgs.json', { accept: 'application/json', timeoutMs: 8000 }, 1);
  if (!res || !res.ok) return { available: false, services: [] };
  try {
    const data = await res.json();
    return { available: true, raw: Array.isArray(data) ? data : [] };
  } catch (_) {
    return { available: false, raw: [] };
  }
}

module.exports = {
  checkCloudflareFeed,
  checkGoogleIncidentsJson,
  checkRssFeed,
  fetchMetaStatusSummary
};
