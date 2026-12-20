# Hong Kong Public Services Monitoring Dashboard (Zero-Server Edition)

A **$0/month, zero-server enterprise NOC status wallboard** powered entirely by **GitHub Actions** (automated 5-minute collector) and **GitHub Pages** (responsive 2K–4K static SPA dashboard).

## Monitored Services (23 Services Across 6 Categories)
- **Telecom (3):** PCCW, HKBN, HGC *(IODA v2 ASN Outage API + Optional Cloudflare Radar + HTTPS probes)*
- **Mobile Network (4):** SmarTone, 3HK, CSL, China Mobile HK *(IODA v2 ASN Outage API + Optional Cloudflare Radar + HTTPS probes)*
- **Microsoft (4):** M365, Teams, Copilot, OneDrive *(HTTPS/TLS multi-endpoint & OpenID health probes)*
- **Cloud Platform (5):** AWS (`ap-east-1` HK), Azure, Google Cloud, Google Search, Cloudflare (`HKG` PoP) *(Official RSS & JSON APIs)*
- **Free Email (3):** Gmail, Yahoo Mail, Hotmail *(Google Workspace JSON + Globalping + HTTPS & IMAPS TLS:993 probes)*
- **Social Media (4):** WhatsApp, Instagram, Facebook, Threads *(Meta Status JSON + Globalping + HTTPS probes)*

## Quick Setup on GitHub
1. Create a **Public** GitHub repository (public repositories receive unlimited free GitHub Actions minutes and free GitHub Pages hosting).
2. Upload all files from this package (making sure `.github/workflows/collect-status.yml` and `.github/workflows/deploy-pages.yml` are included).
3. Go to **Settings → Pages → Build and deployment → Source**, and select **GitHub Actions**.
4. Go to **Actions → Collect Public Services Status (Every 5 Minutes)**, enable workflows if prompted, and click **Run workflow** once to trigger your first live collection immediately.
5. Open your live dashboard URL: `https://<your-github-username>.github.io/<your-repo-name>/`

## Optional Free API Tokens (GitHub Repository Secrets)
The collector works out-of-the-box with **zero API keys required**. For higher rate limits or supplementary Cloudflare Radar annotations, you may optionally add either secret under **Settings → Secrets and variables → Actions**:
- `CF_RADAR_API_TOKEN` — Free Cloudflare API token with `Radar:Read` permission.
- `GLOBALPING_TOKEN` — Free Globalping account token (raises hourly probe limit from 250 to 500 tests/hour).

## Unattended NOC TV / Browser Kiosk Mode
Append `?kiosk=1` to lock the viewport for 24/7 wallboards (`2048×1536` up to `3840×2160` 4K UHD), and launch Microsoft Edge or Chrome with autoplay unlocked so audible alarms sound without requiring a mouse click:

```bash
msedge --kiosk "https://<your-username>.github.io/<your-repo>/?kiosk=1" --edge-kiosk-type=fullscreen --autoplay-policy=no-user-gesture-required --disable-pinch --overscroll-history-navigation=0
```
