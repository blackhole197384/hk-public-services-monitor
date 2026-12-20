/* ==========================================================================
   DOM Renderer for Header Controls, KPI Strip, Banners & 6 Category Panels
   ========================================================================== */
window.MonitorRenderer = (function () {
  const CATEGORY_ORDER = [
    { key: 'telecom', label: 'Telecom' },
    { key: 'mobile', label: 'Mobile Network' },
    { key: 'microsoft', label: 'Microsoft' },
    { key: 'cloud', label: 'Cloud Platform' },
    { key: 'email', label: 'Free Email' },
    { key: 'social', label: 'Social Media' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAudioButton(btnEl, audioConfig, isUnlocked) {
    if (!btnEl) return;
    btnEl.classList.remove('btn-audio-prompt', 'btn-audio-active', 'btn-audio-muted');

    if (!audioConfig.enabled || audioConfig.muted) {
      btnEl.classList.add('btn-audio-muted');
      btnEl.innerHTML = `${MonitorIcons.UI.volumeOff}<span>Muted</span>`;
      btnEl.title = 'Alert sound is muted. Click to unmute.';
    } else if (!isUnlocked) {
      btnEl.classList.add('btn-audio-prompt');
      btnEl.innerHTML = `${MonitorIcons.UI.warning}<span>Enable audio</span>`;
      btnEl.title = 'Click once to enable browser audible alert chimes.';
    } else {
      btnEl.classList.add('btn-audio-active');
      btnEl.innerHTML = `${MonitorIcons.UI.volumeOn}<span>Audio: On</span>`;
      btnEl.title = 'Audible alerts active. Click to mute.';
    }
  }

  function renderDashboard(payload, appState, fetchHealth) {
    const services = (payload && Array.isArray(payload.services)) ? payload.services : [];
    const total = services.length;
    const normalCount = services.filter((s) => s.status === 'normal').length;
    const warningCount = services.filter((s) => s.status === 'warning').length;
    const unknownCount = services.filter((s) => s.status === 'unknown').length;

    // 1. KPI Cards
    document.getElementById('kpiTotal').textContent = total;
    document.getElementById('kpiNormal').textContent = normalCount;
    document.getElementById('kpiWarning').textContent = warningCount;
    document.getElementById('kpiUnknown').textContent = unknownCount;

    const warnCard = document.getElementById('kpiWarningCard');
    if (warnCard) {
      warnCard.classList.toggle('kpi-has-warning', warningCount > 0);
    }

    // 2. Collector Status Bar
    const dotEl = document.getElementById('collectorDot');
    const stateTextEl = document.getElementById('collectorStateText');
    const errorBadgeEl = document.getElementById('collectionErrorIndicator');
    const lastRefreshEl = document.getElementById('lastRefreshTime');
    const intervalLabelEl = document.getElementById('refreshIntervalLabel');
    const simBadgeEl = document.getElementById('simActiveIndicator');

    const mins = Math.round(appState.settings.refreshIntervalSeconds / 60);
    intervalLabelEl.textContent = mins === 1 ? 'Every 1 minute' : `Every ${mins} minutes`;
    lastRefreshEl.textContent = fetchHealth.lastSuccessIso
      ? MonitorClock.formatHkTimestamp(fetchHealth.lastSuccessIso)
      : (payload && payload.generatedAt ? MonitorClock.formatHkTimestamp(payload.generatedAt) : '—');

    dotEl.className = 'status-dot';
    if (fetchHealth.fetchError) {
      dotEl.classList.add('dot-crit');
      stateTextEl.textContent = 'Connection / Feed Error';
      errorBadgeEl.hidden = false;
      errorBadgeEl.textContent = `Data Collection Error (${fetchHealth.fetchError})`;
    } else if (unknownCount > 0) {
      dotEl.classList.add('dot-warn');
      stateTextEl.textContent = 'GitHub Actions Online (Partial)';
      errorBadgeEl.hidden = true;
    } else {
      dotEl.classList.add('dot-ok');
      stateTextEl.textContent = 'GitHub Actions Online';
      errorBadgeEl.hidden = true;
    }

    if (simBadgeEl) {
      simBadgeEl.hidden = !appState.simulationMode;
    }

    // 3. Top Alert & Stale Data Banners
    const bannersEl = document.getElementById('bannersStack');
    const bannerHtmlParts = [];

    const unacknowledgedWarnings = services.filter(
      (s) => s.status === 'warning' && !MonitorStorage.getAcknowledgement(appState.settings, s)
    );

    if (unacknowledgedWarnings.length > 0) {
      const hasCrit = unacknowledgedWarnings.some((s) => s.severity === 'critical');
      const cls = hasCrit ? 'alert-banner alert-banner-critical' : 'alert-banner alert-banner-warning';
      const rows = unacknowledgedWarnings.map((svc) => {
        const dotCls = svc.severity === 'critical' ? 'status-dot dot-crit flash-critical-dot' : 'status-dot dot-warn';
        const sevTag = svc.severity === 'critical' ? 'CRITICAL' : 'WARNING';
        return `<div class="alert-banner-row">
          <div class="alert-banner-text">
            <span class="${dotCls}"></span>
            <strong>[${sevTag}] ${escapeHtml(svc.name)}</strong>
            <span>(${escapeHtml(svc.categoryLabel)}) — ${escapeHtml(svc.message || 'Disruption reported')}</span>
            <span class="tabular-nums">· Checked ${escapeHtml(MonitorClock.formatHkTimestamp(svc.checkedAt))}</span>
          </div>
          <button type="button" class="btn-ack-inline" data-ack-service="${escapeHtml(svc.id)}">Acknowledge</button>
        </div>`;
      }).join('');
      bannerHtmlParts.push(`<div class="${cls}" role="alert">${rows}</div>`);
    }

    // Stale Data Warning check (Q7)
    const generatedMs = payload && payload.generatedAt ? Date.parse(payload.generatedAt) : 0;
    const staleThresholdMs = Math.max(appState.settings.refreshIntervalSeconds * 2 * 1000, 15 * 60 * 1000);
    const isSnapshotStale = generatedMs > 0 && (Date.now() - generatedMs > staleThresholdMs);

    if (fetchHealth.fetchError) {
      bannerHtmlParts.push(
        `<div class="alert-banner alert-banner-warning" role="status">
          <div class="alert-banner-row">
            <div class="alert-banner-text">
              <span class="status-dot dot-crit"></span>
              <strong>Stale-Data Warning:</strong>
              <span>Unable to retrieve latest data from source (${escapeHtml(fetchHealth.fetchError)}). Continuing to display last known status. Automatic retry scheduled (${fetchHealth.retryInSeconds}s).</span>
            </div>
          </div>
        </div>`
      );
    } else if (isSnapshotStale) {
      const ageMins = Math.round((Date.now() - generatedMs) / 60000);
      bannerHtmlParts.push(
        `<div class="alert-banner alert-banner-info" role="status">
          <div class="alert-banner-row">
            <div class="alert-banner-text">
              <span class="status-dot dot-warn"></span>
              <strong>Stale Snapshot Notice:</strong>
              <span>Displayed collector snapshot was generated ${ageMins} minutes ago (${escapeHtml(MonitorClock.formatHkTimestamp(payload.generatedAt))} HKT). Displaying last known statuses.</span>
            </div>
          </div>
        </div>`
      );
    }

    if (unknownCount > 0) {
      bannerHtmlParts.push(
        `<div class="alert-banner alert-banner-info" role="status">
          <div class="alert-banner-row">
            <div class="alert-banner-text">
              <span>⚠ <strong>${unknownCount} service(s) Unknown.</strong> Continuing to display last known status metadata where available. Last cycle completed ${escapeHtml(MonitorClock.formatHkTimestamp(payload.generatedAt))}.</span>
            </div>
          </div>
        </div>`
      );
    }

    bannersEl.innerHTML = bannerHtmlParts.join('');

    // 4. Render 6 Category Panels
    const gridEl = document.getElementById('categoriesGrid');
    const panelsHtml = CATEGORY_ORDER.map((cat) => {
      const catServices = services.filter((s) => s.category === cat.key);
      const hasCrit = catServices.some((s) => s.status === 'warning' && s.severity === 'critical' && !MonitorStorage.getAcknowledgement(appState.settings, s));
      const hasWarn = catServices.some((s) => s.status === 'warning' && !MonitorStorage.getAcknowledgement(appState.settings, s));

      const panelCls = [
        'category-panel',
        hasCrit ? 'panel-has-critical' : (hasWarn ? 'panel-has-warning' : '')
      ].filter(Boolean).join(' ');

      const cardsHtml = catServices.map((svc) => {
        const ack = MonitorStorage.getAcknowledgement(appState.settings, svc);
        let cardCls = 'service-card';
        let badgeCls = 'status-badge status-badge-normal';
        let dotCls = 'status-dot dot-ok';
        let statusLabel = 'NORMAL';

        if (svc.status === 'warning') {
          statusLabel = 'WARNING';
          if (svc.severity === 'critical') {
            cardCls += ' card-status-critical';
            badgeCls = 'status-badge status-badge-critical';
            dotCls = ack ? 'status-dot dot-crit' : 'status-dot dot-crit flash-critical-dot';
          } else {
            cardCls += ' card-status-warning';
            badgeCls = 'status-badge status-badge-warning';
            dotCls = 'status-dot dot-warn';
          }
          cardCls += ack ? ' card-acknowledged' : ' card-unacknowledged-highlight';
        } else if (svc.status === 'unknown') {
          statusLabel = 'UNKNOWN';
          cardCls += ' card-status-unknown';
          badgeCls = 'status-badge status-badge-unknown';
          dotCls = 'status-dot dot-unknown';
        }

        // Metadata line (Q7, Q8)
        let metaText = `Checked: ${MonitorClock.formatHkTimestamp(svc.checkedAt)}`;
        if (svc.status === 'unknown') {
          const lk = svc.lastKnownStatus ? svc.lastKnownStatus.toUpperCase() : 'N/A';
          const err = svc.errorCode || 'DATA_UNAVAILABLE';
          metaText += ` · Last known: ${lk} · ${err}`;
        } else if (svc.status === 'warning' && svc.message) {
          metaText += ` · ${svc.message}`;
        }

        const ackBadgeHtml = ack
          ? `<span class="ack-badge">✓ ACK · ${escapeHtml(ack.operatorName)} ${escapeHtml(MonitorClock.formatHkShortTime(ack.acknowledgedAt))}</span>`
          : '';

        const ackBtnHtml = (svc.status === 'warning' && !ack)
          ? `<button type="button" class="btn-card-ack" data-ack-service="${escapeHtml(svc.id)}">Ack</button>`
          : '';

        return `<div class="${cardCls}" data-service-id="${escapeHtml(svc.id)}">
          <div class="service-left">
            <div class="service-logo" aria-hidden="true">${MonitorIcons.getServiceLogo(svc.logoKey, svc.name)}</div>
            <div class="service-info">
              <div class="service-name-row">
                <span class="service-name">${escapeHtml(svc.name)}</span>
                ${ackBadgeHtml}
              </div>
              <div class="service-meta tabular-nums" title="${escapeHtml(metaText)}">${escapeHtml(metaText)}</div>
            </div>
          </div>
          <div class="service-right">
            ${ackBtnHtml}
            <span class="${badgeCls}">
              <span class="${dotCls}"></span>
              <span>${statusLabel}</span>
            </span>
            <a class="ext-link" href="${escapeHtml(svc.referenceUrl || '#')}" target="_blank" rel="noopener noreferrer" title="Open status reference for ${escapeHtml(svc.name)}">↗</a>
          </div>
        </div>`;
      }).join('');

      return `<section class="${panelCls}" aria-label="${escapeHtml(cat.label)}">
        <div class="panel-header">
          <div class="panel-title-group">
            ${MonitorIcons.CATEGORY[cat.key] || ''}
            <span>${escapeHtml(cat.label)}</span>
          </div>
          <span class="panel-count-pill">${catServices.length} services</span>
        </div>
        <div class="services-list">${cardsHtml}</div>
      </section>`;
    }).join('');

    gridEl.innerHTML = panelsHtml;
    return unacknowledgedWarnings;
  }

  return {
    escapeHtml,
    renderAudioButton,
    renderDashboard
  };
})();
