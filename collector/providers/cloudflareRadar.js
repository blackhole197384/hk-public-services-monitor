'use strict';

const { fetchWithRetry } = require('./httpProbe');

/**
 * Optional Cloudflare Radar Outage Annotations check for Hong Kong (HK).
 * Enabled automatically if CF_RADAR_API_TOKEN secret is set in GitHub Actions.
 */
async function fetchCloudflareRadarHkOutages() {
  const token = process.env.CF_RADAR_API_TOKEN;
  if (!token) {
    return { enabled: false, available: false, outages: [] };
  }

  const url = 'https://api.cloudflare.com/client/v4/radar/annotations/outages?location=HK&dateRange=1d&format=json';
  const { res } = await fetchWithRetry(
    url,
    {
      accept: 'application/json',
      headers: { Authorization: `Bearer ${token}` },
      timeoutMs: 9000
    },
    1
  );

  if (!res || !res.ok) {
    return { enabled: true, available: false, outages: [] };
  }

  try {
    const json = await res.json();
    const annotations = (json && json.result && json.result.annotations) || [];
    const active = annotations.filter((a) => !a.endDate);
    return { enabled: true, available: true, outages: active };
  } catch (_) {
    return { enabled: true, available: false, outages: [] };
  }
}

module.exports = { fetchCloudflareRadarHkOutages };
