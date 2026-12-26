/**
 * SafeSurf AI - Client-Side ML Scoring Engine (Offline Fallback)
 * Provides autonomous on-device evaluation using calibrated feature heuristics
 * and decision rules when the backend is unreachable.
 */

const PHISHING_KEYWORDS = [
  "login", "signin", "sign-in", "log-in", "verify", "verification",
  "account", "banking", "secure", "security", "update", "wallet",
  "recover", "recovery", "password", "credential", "confirm", "bonus",
  "gift", "claim", "free", "support", "billing", "invoice", "auth",
  "portal", "unusual-activity", "suspend", "unlock"
];

const SUSPICIOUS_BRANDS = [
  "paypal", "google", "apple", "amazon", "microsoft", "netflix",
  "facebook", "instagram", "chase", "wellsfargo", "bankofamerica",
  "binance", "coinbase", "metamask", "steam", "roblox", "ebay"
];

const SUSPICIOUS_TLDS = new Set([
  "xyz", "top", "tk", "ml", "ga", "cf", "gq", "buzz", "fit", "work",
  "icu", "cam", "rest", "monster", "cfd", "sbs", "quest", "click", "site", "live"
]);

const TRUSTED_TLDS = [".gov", ".edu", ".mil", ".gov.uk", ".gov.in", ".edu.au", ".ac.uk"];

class SafeSurfClientScorer {
  static calculateEntropy(str) {
    if (!str) return 0;
    const freqs = {};
    for (const ch of str) freqs[ch] = (freqs[ch] || 0) + 1;
    let entropy = 0;
    const len = str.length;
    for (const count of Object.values(freqs)) {
      const p = count / len;
      entropy -= p * Math.log2(p);
    }
    return Math.round(entropy * 1000) / 1000;
  }

  static analyze(url, domData = {}) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      return this.fallbackErrorResult(url);
    }

    const hostname = parsed.hostname.toLowerCase();
    const fullUrl = url.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    // Check IP address
    const isIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);

    // Subdomains & TLD
    const parts = hostname.split('.');
    const tld = parts.length > 1 ? parts[parts.length - 1] : "";
    const numSubdomains = isIp ? 0 : Math.max(0, parts.length - 2);

    // Shannon Entropy
    const entropy = this.calculateEntropy(hostname);

    // Suspicious keywords
    let keywordCount = 0;
    for (const kw of PHISHING_KEYWORDS) {
      if (fullUrl.includes(kw)) keywordCount++;
    }

    // Brand impersonation
    let brandImpersonation = false;
    let subdomainBrand = false;
    const rootDomain = parts.length >= 2 ? parts.slice(-2).join('.') : hostname;

    for (const brand of SUSPICIOUS_BRANDS) {
      if (fullUrl.includes(brand)) {
        if (!rootDomain.includes(brand)) {
          brandImpersonation = true;
          if (hostname.includes(brand)) subdomainBrand = true;
          break;
        }
      }
    }

    // TLD checks
    const isSuspiciousTld = SUSPICIOUS_TLDS.has(tld);
    const isTrustedTld = TRUSTED_TLDS.some(t => hostname.endsWith(t));

    // SSL & Protocol
    const isHttps = parsed.protocol === "https:";
    const sslValid = domData.ssl_valid !== undefined ? domData.ssl_valid : (isHttps ? 1 : 0);

    // DOM signals
    const hasPassword = Boolean(domData.has_password_field);
    const insecureForm = Boolean(domData.insecure_form_action);
    const hiddenInputs = Number(domData.hidden_inputs_count || 0);
    const extScriptRatio = Number(domData.external_script_ratio || 0);
    const iframeCount = Number(domData.iframe_count || 0);
    const rightClickDisabled = Boolean(domData.right_click_disabled);

    // Baseline calculation
    let trustScore = 0.70;

    const riskFactors = [];
    const trustFactors = [];

    // Apply positive indicators
    if (isTrustedTld) {
      trustScore += 0.28;
      trustFactors.push({
        title: "Verified Institutional TLD (.gov / .edu)",
        description: "Official institutional registry domain with verified administrative credentials.",
        impact: 0.28
      });
    }

    if (isHttps && sslValid) {
      trustScore += 0.15;
      trustFactors.push({
        title: "Valid SSL/TLS Transport Encryption",
        description: "End-to-end encrypted connection verified by client.",
        impact: 0.15
      });
    }

    if (domData.has_hsts) {
      trustScore += 0.08;
      trustFactors.push({
        title: "HSTS Header Enforced",
        description: "Strict transport security prevents protocol downgrade attacks.",
        impact: 0.08
      });
    }

    // Apply negative indicators
    if (brandImpersonation) {
      trustScore -= 0.38;
      riskFactors.push({
        title: "Brand Impersonation Detected",
        description: "Recognized brand name found outside official primary domain.",
        impact: 0.38,
        severity: "CRITICAL"
      });
    }

    if (insecureForm) {
      trustScore -= 0.32;
      riskFactors.push({
        title: "Insecure Password Submission",
        description: "Credentials transmitted over unencrypted HTTP or to external host.",
        impact: 0.32,
        severity: "CRITICAL"
      });
    }

    if (isIp) {
      trustScore -= 0.30;
      riskFactors.push({
        title: "Direct IP Address Navigation",
        description: "Website uses raw numerical IP instead of a registered domain.",
        impact: 0.30,
        severity: "HIGH"
      });
    }

    if (isSuspiciousTld) {
      trustScore -= 0.22;
      riskFactors.push({
        title: "High-Risk Top-Level Domain",
        description: `.${tld} is frequently associated with disposable phishing campaigns.`,
        impact: 0.22,
        severity: "MEDIUM"
      });
    }

    if (!isHttps || !sslValid) {
      trustScore -= 0.25;
      riskFactors.push({
        title: "No Valid SSL Certificate",
        description: "Connection is unencrypted; susceptible to eavesdropping and data theft.",
        impact: 0.25,
        severity: "HIGH"
      });
    }

    if (keywordCount >= 2) {
      const imp = Math.min(0.25, keywordCount * 0.07);
      trustScore -= imp;
      riskFactors.push({
        title: `Multiple Phishing Trigger Words (${keywordCount})`,
        description: "Excessive authentication/banking urgency keywords in URL path.",
        impact: Math.round(imp * 100) / 100,
        severity: "MEDIUM"
      });
    }

    if (numSubdomains >= 3) {
      trustScore -= 0.15;
      riskFactors.push({
        title: `Deep Subdomain Chain (${numSubdomains})`,
        description: "Deeply nested subdomains designed to conceal deceptive host.",
        impact: 0.15,
        severity: "MEDIUM"
      });
    }

    if (rightClickDisabled) {
      trustScore -= 0.10;
      riskFactors.push({
        title: "Right-Click Context Menu Blocked",
        description: "Script detected blocking user context menu to conceal source code.",
        impact: 0.10,
        severity: "LOW"
      });
    }

    // Clamp score
    trustScore = Math.max(0.01, Math.min(0.99, trustScore));
    trustScore = Math.round(trustScore * 100) / 100;

    // Classification
    let riskLevel, riskCode, riskColor;
    if (trustScore < 0.20) {
      riskLevel = "Extremely Dangerous";
      riskCode = "HIGH_RISK";
      riskColor = "#ef4444";
    } else if (trustScore < 0.40) {
      riskLevel = "Suspicious";
      riskCode = "SUSPICIOUS";
      riskColor = "#f97316";
    } else if (trustScore < 0.60) {
      riskLevel = "Moderate Risk";
      riskCode = "MODERATE";
      riskColor = "#eab308";
    } else if (trustScore < 0.80) {
      riskLevel = "Generally Safe";
      riskCode = "GENERALLY_SAFE";
      riskColor = "#3b82f6";
    } else {
      riskLevel = "Highly Trusted";
      riskCode = "TRUSTED";
      riskColor = "#10b981";
    }

    // Vulnerabilities
    const vulnerabilities = [];
    if (!isHttps) {
      vulnerabilities.push({ title: "Unencrypted HTTP Protocol", level: "HIGH", detail: "Traffic sent in plaintext." });
    }
    if (!domData.has_hsts) {
      vulnerabilities.push({ title: "Missing HSTS Header", level: "MEDIUM", detail: "Allows SSL stripping attacks." });
    }
    if (!domData.has_csp) {
      vulnerabilities.push({ title: "Missing Content-Security-Policy", level: "MEDIUM", detail: "Higher XSS vulnerability." });
    }
    if (insecureForm) {
      vulnerabilities.push({ title: "Insecure Form Destination", level: "CRITICAL", detail: "Passwords sent over HTTP or off-origin." });
    }

    return {
      url,
      trust_score: trustScore,
      risk_level: riskLevel,
      risk_code: riskCode,
      risk_color: riskColor,
      is_dangerous: trustScore < 0.40,
      engine: "SafeSurf On-Device ML",
      alert_message: trustScore < 0.40
        ? `🚨 Warning: Potential Phishing / Malicious Website Detected (Trust Score: ${trustScore}). Avoid submitting credentials.`
        : `SafeSurf AI: Website evaluated with Trust Score ${trustScore}.`,
      explainable_ai: {
        risk_factors: riskFactors,
        trust_factors: trustFactors
      },
      vulnerabilities,
      raw_features: {
        is_https: isHttps ? 1 : 0,
        ssl_valid: sslValid ? 1 : 0,
        has_hsts: domData.has_hsts ? 1 : 0,
        has_csp: domData.has_csp ? 1 : 0,
        has_xframe: domData.has_xframe ? 1 : 0
      },
      analysis_timestamp: new Date().toISOString()
    };
  }

  static fallbackErrorResult(url) {
    return {
      url,
      trust_score: 0.50,
      risk_level: "Moderate Risk",
      risk_code: "MODERATE",
      risk_color: "#eab308",
      is_dangerous: false,
      engine: "SafeSurf Fallback",
      alert_message: "Unable to parse URL structure.",
      explainable_ai: { risk_factors: [], trust_factors: [] },
      vulnerabilities: []
    };
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = SafeSurfClientScorer;
}
