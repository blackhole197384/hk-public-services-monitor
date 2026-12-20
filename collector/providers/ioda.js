'use strict';

const { fetchWithRetry, sleep } = require('./httpProbe');

/**
 * Queries IODA v2 Outages API for Hong Kong ASNs.
 * Paces requests gently (>= 2.1s apart) per IODA v2 API client guidelines.
 */
async function fetchIodaAsnAlerts(asnList) {
  const uniqueAsns = Array.from(new Set(asnList));
  const resultsByAsn = new Map();
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - 1800; // Last 30 minutes window

  for (let i = 0; i < uniqueAsns.length; i++) {
    const asn = uniqueAsns[i];
    if (i > 0) {
      await sleep(2100);
    }
    const url = `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts?entityType=asn&entityCode=${asn}&from=${fromSec}&until=${nowSec}`;
    const { res, error } = await fetchWithRetry(url, { accept: 'application/json', timeoutMs: 10000 }, 1);

    if (!res || !res.ok) {
      resultsByAsn.set(asn, { available: false, alerts: [], errorCode: error || (res ? `IODA_HTTP_${res.status}` : 'IODA_UNAVAILABLE') });
      continue;
    }

    try {
      const json = await res.json();
      const rawAlerts = Array.isArray(json && json.data) ? json.data : [];
      const activeAlerts = rawAlerts.filter((a) => a && a.level && a.level !== 'normal');
      resultsByAsn.set(asn, { available: true, alerts: activeAlerts, errorCode: null });
    } catch (_) {
      resultsByAsn.set(asn, { available: false, alerts: [], errorCode: 'IODA_PARSE_ERROR' });
    }
  }

  return resultsByAsn;
}

module.exports = { fetchIodaAsnAlerts };
