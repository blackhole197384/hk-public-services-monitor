'use strict';

const tls = require('tls');

const DEFAULT_TIMEOUT_MS = 10000;
const RETRY_DELAYS_MS = [1500, 3500];
const USER_AGENT = 'HK-Public-Services-Monitor/1.0 (+https://github.com; Automated Status Wallboard)';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}, retries = 2) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
    const started = Date.now();
    try {
      const res = await fetch(url, {
        method: options.method || 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': options.accept || '*/*',
          ...(options.headers || {})
        },
        redirect: 'follow',
        signal: controller.signal,
        body: options.body
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - started;
      return { res, latencyMs, error: null };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await sleep(RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]);
      }
    }
  }
  const code = lastError && lastError.name === 'AbortError' ? 'API_TIMEOUT' : 'NETWORK_ERROR';
  return { res: null, latencyMs: null, error: code, errorDetail: lastError ? lastError.message : 'Unknown error' };
}

async function probeHttpEndpoints(urls) {
  if (!Array.isArray(urls) || urls.length === 0) {
    return { ok: false, status: 0, latencyMs: null, errorCode: 'NO_PROBE_URL' };
  }
  let lastResult = null;
  for (const url of urls) {
    const { res, latencyMs, error } = await fetchWithRetry(url, { timeoutMs: 9000 }, 2);
    if (res) {
      // HTTP 2xx, 3xx, or 401/403/405/429/466 on anti-bot login walls still proves TLS + origin HTTP server is alive
      const alive = (res.status >= 200 && res.status < 400) || [401, 403, 405, 429, 466].includes(res.status);
      if (alive) {
        return {
          ok: true,
          degraded: latencyMs > 4500,
          httpStatus: res.status,
          latencyMs,
          errorCode: null
        };
      }
      lastResult = {
        ok: false,
        degraded: false,
        httpStatus: res.status,
        latencyMs,
        errorCode: `HTTP_${res.status}`
      };
    } else {
      lastResult = {
        ok: false,
        degraded: false,
        httpStatus: 0,
        latencyMs: null,
        errorCode: error || 'PROBE_FAILED'
      };
    }
  }
  return lastResult;
}

function probeTlsPort(host, port = 993, timeoutMs = 7000) {
  return new Promise((resolve) => {
    const started = Date.now();
    let settled = false;
    const finish = (result) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    const socket = tls.connect(
      { host, port, servername: host, rejectUnauthorized: true },
      () => {
        const latencyMs = Date.now() - started;
        socket.destroy();
        finish({ ok: true, latencyMs, errorCode: null });
      }
    );

    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => {
      socket.destroy();
      finish({ ok: false, latencyMs: null, errorCode: 'TLS_TIMEOUT' });
    });
    socket.on('error', () => {
      socket.destroy();
      finish({ ok: false, latencyMs: null, errorCode: 'TLS_CONNECT_ERROR' });
    });
  });
}

async function probeGlobalpingHttp(targetHost) {
  if (!targetHost) return null;
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.GLOBALPING_TOKEN) {
    headers['Authorization'] = `Bearer ${process.env.GLOBALPING_TOKEN}`;
  }

  const createPayload = JSON.stringify({
    type: 'http',
    target: targetHost,
    limit: 1,
    locations: [{ country: 'HK' }],
    measurementOptions: {
      protocol: 'HTTPS',
      request: { method: 'HEAD', path: '/' }
    }
  });

  const created = await fetchWithRetry(
    'https://api.globalping.io/v1/measurements',
    { method: 'POST', headers, body: createPayload, timeoutMs: 8000 },
    1
  );

  // Fallback without strict HK probe filter if HK probe pool is temporarily busy
  let measurementId = null;
  if (created.res && created.res.status === 202) {
    const body = await created.res.json().catch(() => null);
    measurementId = body && body.id;
  } else if (created.res && created.res.status === 422) {
    const fallbackPayload = JSON.stringify({
      type: 'http',
      target: targetHost,
      limit: 1,
      measurementOptions: {
        protocol: 'HTTPS',
        request: { method: 'HEAD', path: '/' }
      }
    });
    const retryAny = await fetchWithRetry(
      'https://api.globalping.io/v1/measurements',
      { method: 'POST', headers, body: fallbackPayload, timeoutMs: 8000 },
      0
    );
    if (retryAny.res && retryAny.res.status === 202) {
      const body = await retryAny.res.json().catch(() => null);
      measurementId = body && body.id;
    }
  }

  if (!measurementId) return null;

  for (let i = 0; i < 4; i++) {
    await sleep(1200);
    const poll = await fetchWithRetry(
      `https://api.globalping.io/v1/measurements/${measurementId}`,
      { headers: process.env.GLOBALPING_TOKEN ? { Authorization: headers.Authorization } : {}, timeoutMs: 7000 },
      0
    );
    if (!poll.res || !poll.res.ok) continue;
    const data = await poll.res.json().catch(() => null);
    if (data && data.status !== 'in-progress' && Array.isArray(data.results) && data.results.length > 0) {
      const r = data.results[0].result || {};
      const statusCode = r.statusCode || 0;
      const totalMs = r.timings && typeof r.timings.total === 'number' ? r.timings.total : null;
      const ok = r.status === 'finished' && ((statusCode >= 200 && statusCode < 400) || [401, 403, 405].includes(statusCode));
      return {
        ok,
        httpStatus: statusCode,
        latencyMs: totalMs,
        errorCode: ok ? null : `GLOBALPING_${statusCode || r.status || 'ERR'}`
      };
    }
  }
  return null;
}

module.exports = {
  sleep,
  fetchWithRetry,
  probeHttpEndpoints,
  probeTlsPort,
  probeGlobalpingHttp
};
