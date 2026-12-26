/**
 * SafeSurf AI - Real-Time In-Page Content Script
 * Extracts live DOM parameters and security indicators, sends them
 * to the background ML engine, and renders protective warning banners if high risk.
 */

(function () {
  // Prevent duplicate execution
  if (window.__safesurf_injected) return;
  window.__safesurf_injected = true;

  function extractDomSecurityData() {
    const hostname = window.location.hostname.toLowerCase();
    const isHttps = window.location.protocol === "https:";

    // 1. Password field detection
    const passwordInputs = document.querySelectorAll('input[type="password"]');
    const hasPasswordField = passwordInputs.length > 0 ? 1 : 0;

    // 2. Form submission destination analysis
    const forms = document.querySelectorAll('form');
    let insecureFormAction = 0;
    forms.forEach(form => {
      const action = (form.getAttribute('action') || '').toLowerCase().trim();
      const method = (form.getAttribute('method') || 'get').toLowerCase();

      // Check if password form submits via HTTP or empty
      if (form.querySelector('input[type="password"]')) {
        if (action.startsWith('http://')) {
          insecureFormAction = 1;
        } else if (action.startsWith('https://')) {
          try {
            const targetHost = new URL(action).hostname.toLowerCase();
            // Flag if submitting credentials to a foreign root domain
            const pageRoot = hostname.split('.').slice(-2).join('.');
            const targetRoot = targetHost.split('.').slice(-2).join('.');
            if (pageRoot && targetRoot && pageRoot !== targetRoot) {
              insecureFormAction = 1;
            }
          } catch (e) {
            // invalid URL in action
            insecureFormAction = 1;
          }
        }
      }
    });

    // 3. Hidden inputs
    const hiddenInputs = document.querySelectorAll('input[type="hidden"]');
    const hiddenInputsCount = hiddenInputs.length;

    // 4. External script ratio
    const scripts = document.querySelectorAll('script[src]');
    let extScripts = 0;
    scripts.forEach(s => {
      try {
        const srcUrl = new URL(s.src, window.location.href);
        if (srcUrl.hostname !== hostname) extScripts++;
      } catch (e) {}
    });
    const externalScriptRatio = scripts.length > 0 ? Math.round((extScripts / scripts.length) * 100) / 100 : 0.0;

    // 5. External links ratio
    const links = document.querySelectorAll('a[href]');
    let extLinks = 0;
    links.forEach(a => {
      try {
        const h = new URL(a.href, window.location.href);
        if (h.hostname && h.hostname !== hostname) extLinks++;
      } catch (e) {}
    });
    const externalLinkRatio = links.length > 0 ? Math.round((extLinks / links.length) * 100) / 100 : 0.0;

    // 6. IFrame count
    const iframeCount = document.querySelectorAll('iframe').length;

    // 7. Right click context menu check
    let rightClickDisabled = 0;
    if (document.body && (document.body.oncontextmenu || document.oncontextmenu)) {
      rightClickDisabled = 1;
    }

    // 8. Meta tags for CSP
    const metaCsp = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const hasCsp = metaCsp ? 1 : 0;

    return {
      ssl_valid: isHttps ? 1 : 0,
      has_password_field: hasPasswordField,
      insecure_form_action: insecureFormAction,
      hidden_inputs_count: hiddenInputsCount,
      external_script_ratio: externalScriptRatio,
      external_link_ratio: externalLinkRatio,
      iframe_count: iframeCount,
      right_click_disabled: rightClickDisabled,
      has_csp: hasCsp,
      has_hsts: isHttps ? 1 : 0,
      has_xframe: 0
    };
  }

  function displayWarningBanner(assessment) {
    if (document.getElementById('safesurf-alert-banner')) return;

    const banner = document.createElement('div');
    banner.id = 'safesurf-alert-banner';

    const score = Number(assessment.trust_score).toFixed(2);
    const risk = assessment.risk_level || "Extremely Dangerous";

    banner.innerHTML = `
      <div class="safesurf-banner-inner">
        <div class="safesurf-banner-left">
          <div class="safesurf-badge-icon">🚨</div>
          <div>
            <div class="safesurf-banner-title">
              <span>SafeSurf AI: Potential Phishing or Malicious Website</span>
              <span class="safesurf-score-tag">Trust Score: ${score} / 1.00</span>
            </div>
            <div class="safesurf-banner-desc">
              Warning: This site exhibits high-risk indicators (${risk}). Avoid entering credentials or payment cards.
            </div>
          </div>
        </div>
        <div class="safesurf-banner-actions">
          <button class="safesurf-btn safesurf-btn-details" id="safesurf-banner-details-btn">
            Open SafeSurf AI Shield
          </button>
          <button class="safesurf-btn safesurf-btn-dismiss" id="safesurf-banner-dismiss-btn">
            Dismiss
          </button>
        </div>
      </div>
    `;

    document.body.prepend(banner);

    // Push down body margin slightly so banner doesn't cover top navbar
    const prevMargin = document.body.style.marginTop;
    document.body.style.marginTop = '60px';

    document.getElementById('safesurf-banner-dismiss-btn')?.addEventListener('click', () => {
      banner.remove();
      document.body.style.marginTop = prevMargin;
    });

    document.getElementById('safesurf-banner-details-btn')?.addEventListener('click', () => {
      chrome.runtime.sendMessage({ action: "open_popup_request" });
      alert(`SafeSurf AI Telemetry:\n• Trust Score: ${score}\n• Risk Level: ${risk}\n\nClick the SafeSurf shield icon in your browser toolbar to inspect complete Explainable AI factors!`);
    });
  }

  // Execute extraction on load
  function init() {
    const domData = extractDomSecurityData();
    chrome.runtime.sendMessage({
      action: "page_analyzed",
      url: window.location.href,
      domData: domData
    }, response => {
      if (response && response.assessment) {
        if (response.assessment.is_dangerous || response.assessment.trust_score < 0.40) {
          displayWarningBanner(response.assessment);
        }
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // Listen for manual inspection trigger
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === "get_dom_data") {
      sendResponse(extractDomSecurityData());
    } else if (msg.action === "show_warning_banner" && msg.assessment) {
      displayWarningBanner(msg.assessment);
    }
  });
})();
