/**
 * SafeSurf AI - Popup Dashboard Controller
 * Connects with background service worker, renders gauge, XAI factors,
 * vulnerability diagnostics, live scanning, and active learning feedback.
 */

document.addEventListener("DOMContentLoaded", async () => {
  // DOM Elements
  const siteDomainEl = document.getElementById("site-domain");
  const siteSslIconEl = document.getElementById("site-ssl-icon");
  const engineLabelEl = document.getElementById("engine-label");
  const trustScoreValEl = document.getElementById("trust-score-val");
  const gaugeProgressEl = document.getElementById("gauge-progress");
  const riskBadgeEl = document.getElementById("risk-badge");
  const alertSummaryEl = document.getElementById("alert-summary");

  const riskFactorsListEl = document.getElementById("risk-factors-list");
  const trustFactorsListEl = document.getElementById("trust-factors-list");

  const statSslEl = document.getElementById("stat-ssl");
  const statHstsEl = document.getElementById("stat-hsts");
  const statCspEl = document.getElementById("stat-csp");
  const statXframeEl = document.getElementById("stat-xframe");
  const vulnItemsListEl = document.getElementById("vuln-items-list");

  const manualUrlInput = document.getElementById("manual-url-input");
  const btnManualScan = document.getElementById("btn-manual-scan");
  const manualResultDiv = document.getElementById("manual-scan-result");
  const manualScoreTag = document.getElementById("manual-score-tag");
  const manualRiskTag = document.getElementById("manual-risk-tag");
  const manualReasonsDiv = document.getElementById("manual-reasons");

  const btnSubmitFeedback = document.getElementById("btn-submit-feedback");
  const feedbackNotes = document.getElementById("feedback-notes");
  const feedbackSuccessMsg = document.getElementById("feedback-success-msg");
  const btnRefresh = document.getElementById("btn-refresh");

  let currentUrl = "";
  let currentScore = 0.5;

  // 1. Initialize Tabs
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));

      btn.classList.add("active");
      const targetId = btn.getAttribute("data-tab");
      document.getElementById(targetId)?.classList.add("active");
    });
  });

  // 2. Fetch current active tab and safety report
  async function loadCurrentTabReport(forceRefresh = false) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url) {
        siteDomainEl.textContent = "No active page";
        return;
      }

      currentUrl = tab.url;

      try {
        const parsed = new URL(tab.url);
        siteDomainEl.textContent = parsed.hostname || tab.url;
        siteSslIconEl.textContent = parsed.protocol === "https:" ? "🔒" : "🔓";
      } catch (e) {
        siteDomainEl.textContent = tab.url;
      }

      chrome.runtime.sendMessage({
        action: "get_current_tab_assessment",
        tabId: tab.id,
        forceRefresh: forceRefresh
      }, response => {
        if (response && response.assessment) {
          renderAssessment(response.assessment);
        } else {
          trustScoreValEl.textContent = "0.50";
          riskBadgeEl.textContent = "Pending Scan";
        }
      });
    } catch (err) {
      console.error("Failed to query tab:", err);
    }
  }

  // 3. Render assessment data to UI
  function renderAssessment(assessment) {
    const score = Number(assessment.trust_score);
    currentScore = score;
    const scoreStr = score.toFixed(2);
    const color = assessment.risk_color || "#10b981";

    // Engine Label
    if (assessment.engine) {
      engineLabelEl.textContent = assessment.engine.includes("FastAPI") ? "Backend ML" : "Local ML";
    }

    // Numerical Score
    trustScoreValEl.textContent = scoreStr;
    trustScoreValEl.style.color = color;

    // SVG Gauge Progress (Circumference ~ 314.16)
    const circumference = 314.16;
    const offset = circumference * (1 - Math.max(0.01, Math.min(1.0, score)));
    gaugeProgressEl.style.strokeDashoffset = offset;
    gaugeProgressEl.style.stroke = color;

    // Risk Badge
    riskBadgeEl.textContent = assessment.risk_level || "Evaluating";
    riskBadgeEl.style.color = color;
    riskBadgeEl.style.borderColor = color;
    riskBadgeEl.style.background = `${color}22`; // 13% opacity hex

    // Alert Message
    alertSummaryEl.textContent = assessment.alert_message || "Assessment complete.";

    // Render XAI Risk Factors
    const xai = assessment.explainable_ai || { risk_factors: [], trust_factors: [] };
    if (xai.risk_factors && xai.risk_factors.length > 0) {
      riskFactorsListEl.innerHTML = xai.risk_factors.map(rf => `
        <div class="factor-item">
          <div class="factor-header">
            <span class="factor-title">${rf.title}</span>
            <span class="factor-impact impact-risk">-${rf.impact} Risk</span>
          </div>
          <div class="factor-desc">${rf.description}</div>
        </div>
      `).join("");
    } else {
      riskFactorsListEl.innerHTML = `<div class="empty-state">✓ No critical risk anomalies detected.</div>`;
    }

    // Render XAI Trust Factors
    if (xai.trust_factors && xai.trust_factors.length > 0) {
      trustFactorsListEl.innerHTML = xai.trust_factors.map(tf => `
        <div class="factor-item">
          <div class="factor-header">
            <span class="factor-title">${tf.title}</span>
            <span class="factor-impact impact-trust">+${tf.impact} Trust</span>
          </div>
          <div class="factor-desc">${tf.description}</div>
        </div>
      `).join("");
    } else {
      trustFactorsListEl.innerHTML = `<div class="empty-state">No verified trust credentials.</div>`;
    }

    // Render Vulnerabilities Tab
    const isHttps = currentUrl.startsWith("https://");
    statSslEl.innerHTML = isHttps
      ? `<span class="status-pass">Enforced (TLS)</span>`
      : `<span class="status-fail">Insecure (HTTP)</span>`;

    const raw = assessment.raw_features || {};
    statHstsEl.innerHTML = raw.has_hsts
      ? `<span class="status-pass">Enabled</span>`
      : `<span class="status-fail">Missing</span>`;
    statCspEl.innerHTML = raw.has_csp
      ? `<span class="status-pass">Configured</span>`
      : `<span class="status-fail">Missing</span>`;
    statXframeEl.innerHTML = raw.has_xframe
      ? `<span class="status-pass">Protected</span>`
      : `<span class="status-fail">Vulnerable</span>`;

    const vulns = assessment.vulnerabilities || [];
    if (vulns.length > 0) {
      vulnItemsListEl.innerHTML = vulns.map(v => `
        <div class="factor-item">
          <div class="factor-header">
            <span class="factor-title">${v.title}</span>
            <span class="factor-impact impact-risk">${v.level}</span>
          </div>
          <div class="factor-desc">${v.detail}</div>
        </div>
      `).join("");
    } else {
      vulnItemsListEl.innerHTML = `<div class="empty-state">✓ No critical security weaknesses identified.</div>`;
    }
  }

  // 4. Refresh button
  btnRefresh?.addEventListener("click", () => {
    siteDomainEl.textContent = "Re-analyzing...";
    loadCurrentTabReport(true);
  });

  // 5. Manual URL Scan in Tab 3
  btnManualScan?.addEventListener("click", () => {
    const urlToScan = manualUrlInput.value.trim();
    if (!urlToScan) return;

    btnManualScan.textContent = "Scanning...";
    chrome.runtime.sendMessage({
      action: "manual_scan",
      url: urlToScan
    }, response => {
      btnManualScan.textContent = "Scan";
      if (response && response.assessment) {
        const res = response.assessment;
        manualResultDiv.classList.remove("hidden");
        manualScoreTag.textContent = `Score: ${Number(res.trust_score).toFixed(2)}`;
        manualRiskTag.textContent = res.risk_level;
        manualRiskTag.style.color = res.risk_color;

        const xai = res.explainable_ai || {};
        const reasons = [];
        if (xai.risk_factors) reasons.push(...xai.risk_factors.map(r => `• ⚠️ ${r.title}`));
        if (xai.trust_factors) reasons.push(...xai.trust_factors.map(t => `• 🛡️ ${t.title}`));
        manualReasonsDiv.innerHTML = reasons.join("<br>") || "Standard domain structure.";
      }
    });
  });

  // 6. Submit Continuous Learning Feedback in Tab 4
  btnSubmitFeedback?.addEventListener("click", () => {
    const selectedRadio = document.querySelector('input[name="feedback-type"]:checked');
    const feedbackType = selectedRadio ? selectedRadio.value : "false_positive";
    const notes = feedbackNotes.value.trim();

    btnSubmitFeedback.disabled = true;
    btnSubmitFeedback.textContent = "Submitting...";

    chrome.runtime.sendMessage({
      action: "submit_feedback",
      feedback: {
        url: currentUrl,
        feedback_type: feedbackType,
        user_notes: notes,
        assigned_score: currentScore
      }
    }, response => {
      btnSubmitFeedback.disabled = false;
      btnSubmitFeedback.textContent = "Submit Report to Model";
      feedbackSuccessMsg.classList.remove("hidden");
      feedbackNotes.value = "";
      setTimeout(() => feedbackSuccessMsg.classList.add("hidden"), 4000);
    });
  });

  // Initial load
  loadCurrentTabReport();
});
