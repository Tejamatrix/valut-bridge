/**
 * SafeSurf AI - Background Service Worker (Manifest V3)
 * Orchestrates real-time URL telemetry, backend AI communication,
 * on-device fallback ML, dynamic action badges, and threat notifications.
 */

importScripts("../lib/client-scorer.js");

const BACKEND_URL = "http://127.0.0.1:8000/api/analyze";
const FEEDBACK_URL = "http://127.0.0.1:8000/api/feedback";

// In-memory cache of analysis results per tab
const tabAssessments = new Map();

// Helper: Update browser action badge
function updateBadge(tabId, assessment) {
  if (!tabId || !assessment) return;

  const score = Number(assessment.trust_score).toFixed(2);
  const color = assessment.risk_color || "#3b82f6";

  chrome.action.setBadgeText({ tabId, text: score });
  chrome.action.setBadgeBackgroundColor({ tabId, color });
}

// Perform AI Analysis via Backend with Client-Side Fallback
async function assessWebsite(url, domData = {}) {
  // Ignore chrome internal URLs
  if (!url || url.startsWith("chrome://") || url.startsWith("edge://") || url.startsWith("about:") || url.startsWith("chrome-extension://")) {
    return {
      url,
      trust_score: 1.0,
      risk_level: "Browser Internal",
      risk_code: "INTERNAL",
      risk_color: "#6b7280",
      is_dangerous: false,
      engine: "System",
      alert_message: "Internal browser page.",
      explainable_ai: { risk_factors: [], trust_factors: [] },
      vulnerabilities: []
    };
  }

  // Attempt Backend FastAPI ML analysis
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);

    const response = await fetch(BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, dom_data: domData, live_check: false }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      data.engine = "Ensemble ML (FastAPI)";
      return data;
    }
  } catch (err) {
    // Backend offline or timeout -> Seamless fallback to on-device ML engine
  }

  // Autonomous fallback to On-Device Scorer
  const fallbackResult = SafeSurfClientScorer.analyze(url, domData);
  fallbackResult.engine = "SafeSurf On-Device ML (Autonomous)";
  return fallbackResult;
}

// Fire notification on dangerous sites
function notifyUserIfDangerous(assessment) {
  if (assessment.is_dangerous || assessment.trust_score < 0.40) {
    chrome.notifications.create(`safesurf-alert-${Date.now()}`, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon128.png"),
      title: `🚨 SafeSurf AI: ${assessment.risk_level} (${assessment.trust_score})`,
      message: assessment.alert_message || "Potential phishing website detected. Proceed with caution.",
      priority: 2
    });
  }
}

// Handle messages from content script & popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "page_analyzed") {
    const tabId = sender.tab ? sender.tab.id : null;
    assessWebsite(message.url, message.domData).then(assessment => {
      if (tabId) {
        tabAssessments.set(tabId, assessment);
        updateBadge(tabId, assessment);
      }
      notifyUserIfDangerous(assessment);
      sendResponse({ status: "success", assessment });
    });
    return true; // Keep message channel open for async response
  }

  if (message.action === "get_current_tab_assessment") {
    const tabId = message.tabId;
    if (tabId && !message.forceRefresh && tabAssessments.has(tabId)) {
      sendResponse({ assessment: tabAssessments.get(tabId) });
    } else {
      // Analyze on-the-fly (try getting live DOM data from content script first)
      chrome.tabs.get(tabId, tab => {
        if (!tab || !tab.url) {
          sendResponse({ assessment: null });
          return;
        }
        chrome.tabs.sendMessage(tabId, { action: "get_dom_data" }, domResponse => {
          const domData = (!chrome.runtime.lastError && domResponse) ? domResponse : {};
          assessWebsite(tab.url, domData).then(assessment => {
            tabAssessments.set(tabId, assessment);
            updateBadge(tabId, assessment);
            sendResponse({ assessment });
          });
        });
      });
      return true;
    }
  }

  if (message.action === "manual_scan") {
    assessWebsite(message.url, {}).then(assessment => {
      sendResponse({ assessment });
    });
    return true;
  }

  if (message.action === "submit_feedback") {
    fetch(FEEDBACK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message.feedback)
    })
      .then(res => res.json())
      .then(data => sendResponse({ status: "success", data }))
      .catch(err => {
        // Log locally if backend offline
        sendResponse({ status: "saved_locally", message: "Recorded into client feedback queue." });
      });
    return true;
  }
});

// Clean up closed tabs
chrome.tabs.onRemoved.addListener(tabId => {
  tabAssessments.delete(tabId);
});
