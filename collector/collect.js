'use strict';

const fs = require('fs');
const path = require('path');
const services = require('./config/services.json');
const { probeHttpEndpoints, probeTlsPort, probeGlobalpingHttp } = require('./providers/httpProbe');
const { fetchIodaAsnAlerts } = require('./providers/ioda');
const { fetchCloudflareRadarHkOutages } = require('./providers/cloudflareRadar');
const {
  checkCloudflareFeed,
  checkGoogleIncidentsJson,
  checkRssFeed,
  fetchMetaStatusSummary
} = require('./providers/statusFeeds');

const DATA_DIR = path.resolve(__dirname, '..', 'public', 'data');
const STATUS_FILE = path.join(DATA_DIR, 'status.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const MAX_HISTORY_EVENTS = 1000;

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    console.warn(`Warning: Could not parse ${filePath}: ${err.message}`);
  }
  return fallback;
}

function evaluateMetaOrgMatch(metaSummary, keyword) {
  if (!metaSummary || !metaSummary.available || !Array.isArray(metaSummary.raw)) return null;
  const regex = new RegExp(keyword, 'i');
  const serialized = JSON.stringify(metaSummary.raw);
  if (!regex.test(serialized)) return null;

  for (const org of metaSummary.raw) {
    const subServices = org && Array.isArray(org.services) ? org.services : [];
    for (const svc of subServices) {
      const targetMatch = regex.test(org.name || '') || regex.test(svc.name || '');
      if (!targetMatch) continue;
      const st = String(svc.status || '').toLowerCase();
      if (st && !st.includes('no known issues') && !st.includes('operational') && !st.includes('good')) {
        const isCrit = /major|outage|down/i.test(st);
        return {
          status: 'warning',
          severity: isCrit ? 'critical' : 'warning',
          incidentId: `meta_${keyword.toLowerCase()}_${st.replace(/\s+/g, '_')}`,
          message: `${svc.name || keyword}: ${svc.status}`
        };
      }
    }
  }
  return { status: 'normal', severity: 'ok', incidentId: null, message: 'No significant problem reported' };
}

async function evaluateService(svc, sharedContext) {
  const checkedAt = new Date().toISOString();
  const { iodaMap, radarData, metaSummary } = sharedContext;

  // 1. Hong Kong Fixed Telecom & Mobile Networks (ASN Outage APIs + HTTPS Probe)
  if (svc.providerType === 'hk_asn') {
    const probe = await probeHttpEndpoints(svc.probeUrls);
    let iodaAnyAvailable = false;
    let activeAlerts = [];

    for (const asn of svc.asns || []) {
      const entry = iodaMap.get(asn);
      if (entry && entry.available) {
        iodaAnyAvailable = true;
        if (entry.alerts.length > 0) {
          activeAlerts = activeAlerts.concat(entry.alerts.map((a) => ({ asn, ...a })));
        }
      }
    }

    // Check optional Cloudflare Radar annotations for matching ASN
    let radarHit = null;
    if (radarData && radarData.available) {
      radarHit = radarData.outages.find((o) =>
        Array.isArray(o.asns) && o.asns.some((a) => (svc.asns || []).includes(Number(a)))
      );
    }

    if (radarHit || activeAlerts.some((a) => String(a.level).toLowerCase() === 'critical')) {
      const asnLabel = radarHit ? `AS${(svc.asns || [])[0]}` : `AS${activeAlerts[0].asn}`;
      return {
        status: 'warning',
        severity: 'critical',
        incidentId: `asn_crit_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: radarHit
          ? `Cloudflare Radar outage annotation active (${asnLabel})`
          : `IODA critical network anomaly detected (${asnLabel})`,
        sourceUsed: radarHit ? 'cloudflare_radar+ioda_v2' : 'ioda_v2+http_probe',
        checkedAt,
        errorCode: null,
        latencyMs: probe.latencyMs
      };
    }

    if (activeAlerts.length > 0) {
      return {
        status: 'warning',
        severity: 'warning',
        incidentId: `asn_warn_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: `IODA routing/traffic degradation signal on AS${activeAlerts[0].asn}`,
        sourceUsed: 'ioda_v2+http_probe',
        checkedAt,
        errorCode: null,
        latencyMs: probe.latencyMs
      };
    }

    if (probe.ok) {
      return {
        status: probe.degraded ? 'warning' : 'normal',
        severity: probe.degraded ? 'warning' : 'ok',
        incidentId: probe.degraded ? `latency_${svc.id}_${checkedAt.slice(0, 13)}` : null,
        message: probe.degraded ? `Elevated HTTP response time (${probe.latencyMs} ms)` : 'No significant problem reported',
        sourceUsed: iodaAnyAvailable ? 'ioda_v2+http_probe' : 'http_probe',
        checkedAt,
        errorCode: null,
        latencyMs: probe.latencyMs
      };
    }

    if (iodaAnyAvailable) {
      // ASN BGP/Ping signals are healthy on IODA, but carrier web portal probe timed out
      return {
        status: 'warning',
        severity: 'warning',
        incidentId: `portal_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: `ASN routing normal; web endpoint unreachable (${probe.errorCode})`,
        sourceUsed: 'ioda_v2+http_probe',
        checkedAt,
        errorCode: probe.errorCode,
        latencyMs: null
      };
    }

    return {
      status: 'unknown',
      severity: 'unknown',
      incidentId: null,
      message: 'Monitoring data unavailable',
      sourceUsed: 'ioda_v2+http_probe',
      checkedAt,
      errorCode: probe.errorCode || 'SOURCE_UNREACHABLE',
      latencyMs: null
    };
  }

  // 2. Cloudflare Statuspage JSON
  if (svc.providerType === 'cloudflare') {
    const feed = await checkCloudflareFeed(svc.feedUrl);
    if (feed.available) {
      return { ...feed, sourceUsed: 'cloudflare_json_api', checkedAt, errorCode: null };
    }
    const probe = await probeHttpEndpoints(svc.probeUrls);
    if (probe.ok) {
      return { status: 'normal', severity: 'ok', incidentId: null, message: 'Edge probe normal (status API unreachable)', sourceUsed: 'http_probe_fallback', checkedAt, errorCode: null, latencyMs: probe.latencyMs };
    }
    return { status: 'unknown', severity: 'unknown', incidentId: null, message: 'Monitoring data unavailable', sourceUsed: 'cloudflare_json_api', checkedAt, errorCode: feed.errorCode, latencyMs: null };
  }

  // 3. Google Cloud / Google Search / Gmail (Workspace)
  if (['gcp', 'google_search', 'gworkspace'].includes(svc.providerType)) {
    const feed = await checkGoogleIncidentsJson(svc.feedUrl, { productKeyword: svc.productKeyword });
    const probe = await probeHttpEndpoints(svc.probeUrls);
    let tlsOk = true;
    if (svc.tlsHost) {
      const tlsRes = await probeTlsPort(svc.tlsHost, svc.tlsPort || 993);
      tlsOk = tlsRes.ok;
    }

    if (feed.available) {
      if (feed.status === 'warning') {
        return { ...feed, sourceUsed: `${svc.providerType}_json+probe`, checkedAt, errorCode: null, latencyMs: probe.latencyMs || feed.latencyMs };
      }
      if (!probe.ok || !tlsOk) {
        return {
          status: 'warning',
          severity: !probe.ok && !tlsOk ? 'critical' : 'warning',
          incidentId: `probe_${svc.id}_${checkedAt.slice(0, 13)}`,
          message: !tlsOk ? 'IMAPS TLS port 993 unreachable' : `Endpoint probe error (${probe.errorCode})`,
          sourceUsed: `${svc.providerType}_json+probe`,
          checkedAt,
          errorCode: probe.errorCode,
          latencyMs: probe.latencyMs
        };
      }
      return { status: 'normal', severity: 'ok', incidentId: null, message: 'No significant problem reported', sourceUsed: `${svc.providerType}_json`, checkedAt, errorCode: null, latencyMs: probe.latencyMs || feed.latencyMs };
    }

    if (probe.ok && tlsOk) {
      return { status: 'normal', severity: 'ok', incidentId: null, message: 'Endpoint reachable (feed fallback)', sourceUsed: 'http_probe_fallback', checkedAt, errorCode: null, latencyMs: probe.latencyMs };
    }
    return { status: 'unknown', severity: 'unknown', incidentId: null, message: 'Monitoring data unavailable', sourceUsed: svc.providerType, checkedAt, errorCode: feed.errorCode || probe.errorCode, latencyMs: null };
  }

  // 4. AWS & Azure RSS Feeds + Probe
  if (svc.providerType === 'aws' || svc.providerType === 'azure') {
    const feed = await checkRssFeed(svc.feedUrl, svc.name);
    const probe = await probeHttpEndpoints(svc.probeUrls);
    if (feed.available) {
      if (feed.status === 'warning') {
        return { ...feed, sourceUsed: `${svc.providerType}_rss`, checkedAt, errorCode: null, latencyMs: probe.latencyMs || feed.latencyMs };
      }
      return { status: 'normal', severity: 'ok', incidentId: null, message: 'No significant problem reported', sourceUsed: `${svc.providerType}_rss+probe`, checkedAt, errorCode: null, latencyMs: probe.latencyMs || feed.latencyMs };
    }
    if (probe.ok) {
      return { status: 'normal', severity: 'ok', incidentId: null, message: 'Portal reachable (RSS fallback)', sourceUsed: 'http_probe_fallback', checkedAt, errorCode: null, latencyMs: probe.latencyMs };
    }
    return { status: 'unknown', severity: 'unknown', incidentId: null, message: 'Monitoring data unavailable', sourceUsed: `${svc.providerType}_rss`, checkedAt, errorCode: feed.errorCode || probe.errorCode, latencyMs: null };
  }

  // 5. Microsoft Suite (M365, Teams, Copilot, OneDrive, Hotmail)
  if (svc.providerType === 'microsoft') {
    const probe = await probeHttpEndpoints(svc.probeUrls);
    let tlsRes = { ok: true, latencyMs: null, errorCode: null };
    if (svc.tlsHost) {
      tlsRes = await probeTlsPort(svc.tlsHost, svc.tlsPort || 993);
    }

    if (probe.ok && tlsRes.ok) {
      return {
        status: probe.degraded ? 'warning' : 'normal',
        severity: probe.degraded ? 'warning' : 'ok',
        incidentId: probe.degraded ? `ms_slow_${svc.id}_${checkedAt.slice(0, 13)}` : null,
        message: probe.degraded ? `Elevated endpoint latency (${probe.latencyMs} ms)` : 'No significant problem reported',
        sourceUsed: svc.tlsHost ? 'https_probe+imaps_tls' : 'https_tls_probe',
        checkedAt,
        errorCode: null,
        latencyMs: probe.latencyMs
      };
    }

    if (probe.errorCode && probe.errorCode.startsWith('HTTP_5')) {
      return {
        status: 'warning',
        severity: 'critical',
        incidentId: `ms_5xx_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: `Service returned ${probe.errorCode}`,
        sourceUsed: 'https_tls_probe',
        checkedAt,
        errorCode: probe.errorCode,
        latencyMs: probe.latencyMs
      };
    }

    if (!tlsRes.ok && probe.ok) {
      return {
        status: 'warning',
        severity: 'warning',
        incidentId: `ms_imap_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: `Web portal up; IMAPS port 993 failed (${tlsRes.errorCode})`,
        sourceUsed: 'https_probe+imaps_tls',
        checkedAt,
        errorCode: tlsRes.errorCode,
        latencyMs: probe.latencyMs
      };
    }

    return {
      status: 'unknown',
      severity: 'unknown',
      incidentId: null,
      message: 'Monitoring data unavailable',
      sourceUsed: 'https_tls_probe',
      checkedAt,
      errorCode: probe.errorCode || tlsRes.errorCode || 'PROBE_TIMEOUT',
      latencyMs: null
    };
  }

  // 6. Yahoo Mail (Globalping + HTTPS + IMAPS TLS:993)
  if (svc.providerType === 'email_probe') {
    const [gp, probe, tlsRes] = await Promise.all([
      probeGlobalpingHttp(svc.globalpingTarget),
      probeHttpEndpoints(svc.probeUrls),
      svc.tlsHost ? probeTlsPort(svc.tlsHost, svc.tlsPort || 993) : Promise.resolve({ ok: true })
    ]);

    const webOk = (gp && gp.ok) || probe.ok;
    const latency = (gp && gp.latencyMs) || probe.latencyMs;

    if (webOk && tlsRes.ok) {
      return {
        status: 'normal',
        severity: 'ok',
        incidentId: null,
        message: 'No significant problem reported',
        sourceUsed: gp ? 'globalping+imaps_tls' : 'https+imaps_tls',
        checkedAt,
        errorCode: null,
        latencyMs: latency
      };
    }
    if (webOk !== tlsRes.ok) {
      return {
        status: 'warning',
        severity: 'warning',
        incidentId: `email_partial_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: !tlsRes.ok ? 'Webmail reachable; IMAPS 993 degraded' : 'IMAPS 993 reachable; Webmail degraded',
        sourceUsed: 'https+imaps_tls',
        checkedAt,
        errorCode: probe.errorCode || tlsRes.errorCode,
        latencyMs: latency
      };
    }
    if (probe.errorCode && probe.errorCode.startsWith('HTTP_5')) {
      return {
        status: 'warning',
        severity: 'critical',
        incidentId: `email_down_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: `Mail endpoint error (${probe.errorCode})`,
        sourceUsed: 'https+imaps_tls',
        checkedAt,
        errorCode: probe.errorCode,
        latencyMs: null
      };
    }
    return {
      status: 'unknown',
      severity: 'unknown',
      incidentId: null,
      message: 'Monitoring data unavailable',
      sourceUsed: 'https+imaps_tls',
      checkedAt,
      errorCode: probe.errorCode || tlsRes.errorCode || 'PROBE_FAILED',
      latencyMs: null
    };
  }

  // 7. Meta Social Services (Meta Status Feed + Globalping + Direct HTTPS Probe)
  if (svc.providerType === 'meta') {
    const metaFeedState = evaluateMetaOrgMatch(metaSummary, svc.metaKeyword);
    const [gp, probe] = await Promise.all([
      probeGlobalpingHttp(svc.globalpingTarget),
      probeHttpEndpoints(svc.probeUrls)
    ]);

    if (metaFeedState && metaFeedState.status === 'warning') {
      return {
        ...metaFeedState,
        sourceUsed: 'metastatus+globalping',
        checkedAt,
        errorCode: null,
        latencyMs: (gp && gp.latencyMs) || probe.latencyMs
      };
    }

    const reachable = (gp && gp.ok) || probe.ok;
    if (reachable) {
      return {
        status: 'normal',
        severity: 'ok',
        incidentId: null,
        message: 'No significant problem reported',
        sourceUsed: gp ? 'metastatus+globalping' : 'metastatus+https_probe',
        checkedAt,
        errorCode: null,
        latencyMs: (gp && gp.latencyMs) || probe.latencyMs
      };
    }

    if ((probe.errorCode && probe.errorCode.startsWith('HTTP_5')) || (gp && gp.httpStatus >= 500)) {
      return {
        status: 'warning',
        severity: 'critical',
        incidentId: `meta_5xx_${svc.id}_${checkedAt.slice(0, 13)}`,
        message: `Platform HTTP error (${(gp && gp.errorCode) || probe.errorCode})`,
        sourceUsed: 'globalping+https_probe',
        checkedAt,
        errorCode: probe.errorCode,
        latencyMs: null
      };
    }

    return {
      status: 'unknown',
      severity: 'unknown',
      incidentId: null,
      message: 'Monitoring data unavailable',
      sourceUsed: 'metastatus+https_probe',
      checkedAt,
      errorCode: probe.errorCode || 'PROBE_RESTRICTED',
      latencyMs: null
    };
  }

  return {
    status: 'unknown',
    severity: 'unknown',
    incidentId: null,
    message: 'Unconfigured provider',
    sourceUsed: 'none',
    checkedAt,
    errorCode: 'UNCONFIGURED',
    latencyMs: null
  };
}

async function main() {
  const startedAt = Date.now();
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const prevStatusDoc = readJsonSafe(STATUS_FILE, { services: [] });
  const prevById = new Map((prevStatusDoc.services || []).map((s) => [s.id, s]));
  const historyDoc = readJsonSafe(HISTORY_FILE, {
    schemaVersion: '1.0',
    updatedAt: null,
    maxEntries: MAX_HISTORY_EVENTS,
    events: []
  });

  // Collect shared batch data first (IODA paced ASNs, optional CF Radar, Meta Status JSON)
  const allHkAsns = services
    .filter((s) => s.providerType === 'hk_asn')
    .flatMap((s) => s.asns || []);

  console.log(`Starting status collection for ${services.length} services...`);
  const [iodaMap, radarData, metaSummary] = await Promise.all([
    fetchIodaAsnAlerts(allHkAsns),
    fetchCloudflareRadarHkOutages(),
    fetchMetaStatusSummary()
  ]);

  const sharedContext = { iodaMap, radarData, metaSummary };

  // Evaluate all 23 services
  const evaluated = await Promise.all(
    services.map(async (svc) => {
      const prev = prevById.get(svc.id);
      const current = await evaluateService(svc, sharedContext);

      let lastKnownStatus = current.status !== 'unknown' ? current.status : (prev ? prev.lastKnownStatus : null);
      let lastKnownAt = current.status !== 'unknown' ? current.checkedAt : (prev ? prev.lastKnownAt : null);

      // Preserve stable incidentId across consecutive warning cycles of same severity
      let incidentId = current.incidentId;
      if (current.status === 'warning' && prev && prev.status === 'warning' && prev.severity === current.severity && prev.incidentId) {
        incidentId = prev.incidentId;
      }

      // Record status transition in rolling history
      if (prev && prev.status && prev.status !== current.status) {
        historyDoc.events.unshift({
          id: `evt_${Date.now()}_${svc.id}`,
          timestamp: current.checkedAt,
          serviceId: svc.id,
          serviceName: svc.name,
          categoryLabel: svc.categoryLabel,
          fromStatus: prev.status,
          toStatus: current.status,
          severity: current.severity,
          reason: current.errorCode ? `${current.message} (${current.errorCode})` : current.message
        });
      }

      return {
        id: svc.id,
        name: svc.name,
        category: svc.category,
        categoryLabel: svc.categoryLabel,
        logoKey: svc.logoKey,
        status: current.status,
        severity: current.severity,
        incidentId,
        message: current.message,
        sourceUsed: current.sourceUsed,
        checkedAt: current.checkedAt,
        lastKnownStatus,
        lastKnownAt,
        errorCode: current.errorCode,
        latencyMs: current.latencyMs,
        referenceUrl: svc.referenceUrl,
        downdetectorUrl: svc.downdetectorUrl || null
      };
    })
  );

  // Trim rolling history
  historyDoc.events = historyDoc.events.slice(0, MAX_HISTORY_EVENTS);
  historyDoc.updatedAt = new Date().toISOString();

  const summary = {
    total: evaluated.length,
    normal: evaluated.filter((s) => s.status === 'normal').length,
    warning: evaluated.filter((s) => s.status === 'warning').length,
    unknown: evaluated.filter((s) => s.status === 'unknown').length
  };

  const collectorStatus = summary.unknown === summary.total ? 'error' : (summary.unknown > 0 ? 'partial' : 'ok');

  const statusOutput = {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    collectorStatus,
    cycleDurationMs: Date.now() - startedAt,
    recommendedPollSeconds: 300,
    summary,
    services: evaluated
  };

  fs.writeFileSync(STATUS_FILE, JSON.stringify(statusOutput, null, 2), 'utf8');
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(historyDoc, null, 2), 'utf8');

  console.log(
    `Collection complete in ${statusOutput.cycleDurationMs}ms -> Normal: ${summary.normal}, Warning: ${summary.warning}, Unknown: ${summary.unknown}`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal collector error:', err);
  process.exit(1);
});
