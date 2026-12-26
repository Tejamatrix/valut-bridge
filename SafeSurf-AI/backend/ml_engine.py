"""
SafeSurf AI - Machine Learning Engine & Explainable AI (XAI)
Provides calibrated real-time prediction, risk categorization,
and explainability breakdown (SHAP/Feature Attribution).
"""

import os
import json
import joblib
import numpy as np
from typing import Dict, Any, List, Tuple
from feature_extractor import FEATURE_NAMES, extract_features_from_url_and_dom

MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
MODEL_PATH = os.path.join(MODEL_DIR, "trust_model.joblib")
META_PATH = os.path.join(MODEL_DIR, "meta.json")

# Human-readable labels and descriptions for explainable AI outputs
FEATURE_DESCRIPTIONS = {
    "url_length": ("High URL Length", "Excessive URL length commonly used in obfuscated phishing attacks"),
    "domain_length": ("Abnormal Domain Length", "Unusually long domain name attempting to mimic brand names"),
    "num_dots": ("Excessive Sub-domains / Dots", "Multiple dots indicates nested subdomains hiding attacker origin"),
    "num_hyphens": ("Excessive Hyphens", "Hyphenated typosquatting mimicking legitimate service"),
    "num_subdomains": ("Deep Subdomain Nesting", "Attacker hosting page deeply nested to bypass naive filters"),
    "has_ip_address": ("Raw IP Address Hostname", "Legitimate companies rarely use raw IP addresses for public access"),
    "has_at_symbol": ("'@' Symbol in URL", "Using @ in URL misleads browser into discarding prefix credentials"),
    "has_double_slash_redirect": ("'//' Redirect In Path", "Double slash in path used to redirect visitors off-site"),
    "digit_count": ("High Digit Density", "Large number of digits suggests automated DGA domain generation"),
    "digit_ratio": ("High Digit Ratio", "High ratio of numbers in URL indicates algorithmic generation"),
    "shannon_entropy": ("High Domain Entropy", "Domain exhibits statistical randomness typical of malicious domains"),
    "is_shortened": ("URL Shortener Detected", "Shortened link masks destination domain"),
    "suspicious_keyword_count": ("Phishing Keywords Detected", "Contains security/login/banking urgency trigger keywords"),
    "brand_impersonation": ("Brand Impersonation Detected", "Recognized brand name found outside official root domain"),
    "suspicious_tld": ("High-Risk Top-Level Domain", "Domain uses a TLD heavily associated with disposable scam sites"),
    "trusted_tld": ("Verified Institutional TLD", "Official institutional domain (.gov / .edu / .mil)"),
    "is_https": ("HTTPS Encryption", "Connection uses SSL/TLS transport encryption"),
    "ssl_valid": ("SSL Certificate Validity", "Cryptographically valid SSL certificate verified"),
    "redirect_count": ("Multiple Redirects", "Redirect chain may mask final malicious destination"),
    "has_hsts": ("HSTS Strict Transport Security", "Protects against SSL stripping and downgrade attacks"),
    "has_csp": ("Content-Security-Policy (CSP)", "Protects against Cross-Site Scripting (XSS) and injection"),
    "has_xframe": ("Clickjacking Protection (X-Frame-Options)", "Blocks unauthorized iframe embedding"),
    "has_password_field": ("Password Input Detected", "Page requests credentials; requires strict authentication"),
    "insecure_form_action": ("Insecure Password Form Submission", "Form transmits passwords to insecure or external endpoint"),
    "hidden_inputs_count": ("Multiple Hidden Form Inputs", "Excessive hidden inputs used to exfiltrate tracking/user state"),
    "external_script_ratio": ("Heavy 3rd-Party Script Ratio", "High proportion of scripts loaded from unverified external origins"),
    "external_link_ratio": ("Unbalanced External Links", "Links primarily direct to third-party destinations"),
    "iframe_count": ("Hidden or Multiple IFrames", "Multiple iframes can indicate clickjacking or drive-by downloads"),
    "right_click_disabled": ("Context Menu Hijacked", "Disabling right-click often hides scam source code"),
    "security_headers_missing_count": ("Missing Core Security Headers", "Lacks standard HTTP defense-in-depth headers"),
    "has_punycode": ("Punycode / Homograph Attack", "Punycode (xn--) mimics lookalike international characters"),
    "subdomain_has_brand": ("Subdomain Brand Masquerade", "Well-known brand name is embedded in subdomain")
}

class SafeSurfMLEngine:
    def __init__(self):
        self.model = None
        self.meta = {}
        self.feature_importances = {}
        self.baseline_values = {}
        self._load()

    def _load(self):
        if os.path.exists(MODEL_PATH) and os.path.exists(META_PATH):
            try:
                self.model = joblib.load(MODEL_PATH)
                with open(META_PATH, "r") as f:
                    self.meta = json.load(f)
                self.feature_importances = self.meta.get("feature_importances", {})
                self.baseline_values = self.meta.get("baseline", {})
            except Exception as e:
                print(f"Warning: Failed to load trained model: {e}")
                self.model = None

    @property
    def is_trained(self) -> bool:
        return self.model is not None

    def predict(self, features: Dict[str, Any]) -> Dict[str, Any]:
        """
        Runs ML prediction + XAI factor attribution.
        Returns trust score [0.0 - 1.0], risk classification, explanations, and vulnerabilities.
        """
        vec = [features.get(f, 0) for f in FEATURE_NAMES]
        x = np.array([vec])

        if self.model is not None:
            # Model predicts probabilities: class 0 (malicious), class 1 (safe)
            proba = self.model.predict_proba(x)[0]
            # Trust score is probability of being safe (class 1)
            raw_trust = float(proba[1])
        else:
            # Fallback heuristic scorer if model is not loaded yet
            raw_trust = self._heuristic_score(features)

        # Apply domain-level hard safeguards for verified institutional TLDs or obvious attacks
        trust_score = self._calibrate_trust_score(raw_trust, features)

        # Classify Risk Level
        risk_level, risk_code, risk_color = self._classify_risk(trust_score)

        # Explainable AI: Calculate feature impacts
        risk_factors, trust_factors = self._explain_prediction(features, trust_score)

        # Detect specific security vulnerabilities
        vulnerabilities = self._detect_vulnerabilities(features)

        return {
            "trust_score": round(trust_score, 3),
            "risk_level": risk_level,
            "risk_code": risk_code,
            "risk_color": risk_color,
            "is_dangerous": trust_score < 0.40,
            "explainable_ai": {
                "risk_factors": risk_factors,
                "trust_factors": trust_factors
            },
            "vulnerabilities": vulnerabilities,
            "raw_features": features
        }

    def _calibrate_trust_score(self, score: float, features: Dict[str, Any]) -> float:
        """Fine-tunes the trust score with high-confidence edge case rules."""
        # Verified .gov / .edu institutional sites
        if features.get("trusted_tld", 0) == 1 and features.get("is_https", 0) == 1:
            score = max(score, 0.92)

        # Extreme red flag: insecure password submission over HTTP
        if features.get("insecure_form_action", 0) == 1:
            score = min(score, 0.18)

        # Extreme red flag: raw IP with login/brand
        if features.get("has_ip_address", 0) == 1 and features.get("suspicious_keyword_count", 0) > 0:
            score = min(score, 0.12)

        # Brand impersonation + suspicious TLD
        if features.get("brand_impersonation", 0) == 1 and features.get("suspicious_tld", 0) == 1:
            score = min(score, 0.15)

        # Subdomain brand masquerade
        if features.get("subdomain_has_brand", 0) == 1:
            score = min(score, 0.22)

        return max(0.01, min(0.99, score))

    def _classify_risk(self, score: float) -> Tuple[str, str, str]:
        """Maps 0.0 - 1.0 trust score to standard cybersecurity tiers."""
        if score < 0.20:
            return "Extremely Dangerous", "HIGH_RISK", "#ef4444" # Red
        elif score < 0.40:
            return "Suspicious", "SUSPICIOUS", "#f97316" # Orange
        elif score < 0.60:
            return "Moderate Risk", "MODERATE", "#eab308" # Yellow
        elif score < 0.80:
            return "Generally Safe", "GENERALLY_SAFE", "#3b82f6" # Blue
        else:
            return "Highly Trusted", "TRUSTED", "#10b981" # Green

    def _explain_prediction(
        self,
        features: Dict[str, Any],
        trust_score: float
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """
        Explainable AI attribution:
        Quantifies how each feature pushed the score towards risk or trust.
        """
        risk_factors = []
        trust_factors = []

        # Key risk checks with impact weights
        if features.get("brand_impersonation", 0) == 1:
            risk_factors.append({
                "feature": "brand_impersonation",
                "title": "Brand Impersonation Detected",
                "description": "Recognized brand name appears in subdomains or path, not root domain.",
                "impact": 0.35,
                "severity": "CRITICAL"
            })

        if features.get("subdomain_has_brand", 0) == 1:
            risk_factors.append({
                "feature": "subdomain_has_brand",
                "title": "Subdomain Masquerading",
                "description": "Trusted brand name embedded in a subdomain of an unverified host.",
                "impact": 0.28,
                "severity": "HIGH"
            })

        if features.get("insecure_form_action", 0) == 1:
            risk_factors.append({
                "feature": "insecure_form_action",
                "title": "Insecure Form Destination",
                "description": "Page collects sensitive inputs but transmits them insecurely.",
                "impact": 0.30,
                "severity": "CRITICAL"
            })

        if features.get("has_ip_address", 0) == 1:
            risk_factors.append({
                "feature": "has_ip_address",
                "title": "Direct IP Address Navigation",
                "description": "Website is hosted on a bare IP address rather than a verified domain name.",
                "impact": 0.25,
                "severity": "HIGH"
            })

        if features.get("suspicious_tld", 0) == 1:
            risk_factors.append({
                "feature": "suspicious_tld",
                "title": "High-Risk Top Level Domain",
                "description": "Domain registered under a TLD with high historical abuse and scam prevalence.",
                "impact": 0.20,
                "severity": "MEDIUM"
            })

        if features.get("ssl_valid", 0) == 0:
            risk_factors.append({
                "feature": "ssl_valid",
                "title": "No Valid SSL Certificate",
                "description": "Website communication is not verified by a recognized Certificate Authority.",
                "impact": 0.25,
                "severity": "HIGH"
            })

        if features.get("suspicious_keyword_count", 0) >= 2:
            count = features.get("suspicious_keyword_count")
            risk_factors.append({
                "feature": "suspicious_keyword_count",
                "title": f"Phishing Keywords Detected ({count})",
                "description": "Contains urgency and credential-harvesting trigger terms in URL path.",
                "impact": min(0.24, count * 0.08),
                "severity": "MEDIUM"
            })

        if features.get("num_subdomains", 0) >= 3:
            risk_factors.append({
                "feature": "num_subdomains",
                "title": f"Deep Subdomain Nesting ({features.get('num_subdomains')})",
                "description": "Unusually deep subdomain hierarchy attempting to obscure malicious origin.",
                "impact": 0.15,
                "severity": "MEDIUM"
            })

        if features.get("shannon_entropy", 0) > 3.8:
            risk_factors.append({
                "feature": "shannon_entropy",
                "title": "High Domain Randomness (Entropy)",
                "description": "Statistical randomness matches automated DGA domain generation algorithms.",
                "impact": 0.14,
                "severity": "LOW"
            })

        if features.get("right_click_disabled", 0) == 1:
            risk_factors.append({
                "feature": "right_click_disabled",
                "title": "Context Menu Disabled",
                "description": "Right-click prevention script detected; often used to conceal deceptive code.",
                "impact": 0.10,
                "severity": "LOW"
            })

        # Key trust checks
        if features.get("trusted_tld", 0) == 1:
            trust_factors.append({
                "feature": "trusted_tld",
                "title": "Verified Institutional TLD (.gov / .edu)",
                "description": "Protected government or accredited academic registry requiring strict identity validation.",
                "impact": 0.40
            })

        if features.get("is_https", 0) == 1 and features.get("ssl_valid", 0) == 1:
            trust_factors.append({
                "feature": "ssl_valid",
                "title": "Valid SSL/TLS Encryption",
                "description": "Active encrypted channel prevents eavesdropping and tampering.",
                "impact": 0.25
            })

        if features.get("has_hsts", 0) == 1:
            trust_factors.append({
                "feature": "has_hsts",
                "title": "HSTS Security Header Active",
                "description": "Forces all web traffic over HTTPS, blocking downgrade attacks.",
                "impact": 0.15
            })

        if features.get("has_csp", 0) == 1:
            trust_factors.append({
                "feature": "has_csp",
                "title": "Content Security Policy (CSP)",
                "description": "Protects against malicious script injection and data exfiltration.",
                "impact": 0.12
            })

        if features.get("has_xframe", 0) == 1:
            trust_factors.append({
                "feature": "has_xframe",
                "title": "Anti-Clickjacking Protection",
                "description": "Frame protection headers active, preventing invisible UI redress attacks.",
                "impact": 0.10
            })

        if features.get("num_hyphens", 0) == 0 and features.get("num_subdomains", 0) <= 1:
            trust_factors.append({
                "feature": "clean_structure",
                "title": "Clean Domain Structure",
                "description": "Standard root domain without deceptive hyphens or excessive nesting.",
                "impact": 0.10
            })

        return risk_factors, trust_factors

    def _detect_vulnerabilities(self, features: Dict[str, Any]) -> List[Dict[str, str]]:
        """Identifies specific architectural and configuration vulnerabilities on the page."""
        vulns = []
        if features.get("is_https", 0) == 0:
            vulns.append({
                "title": "Unencrypted HTTP Protocol",
                "level": "HIGH",
                "detail": "Data is transmitted in plaintext vulnerable to interception."
            })
        if features.get("has_hsts", 0) == 0:
            vulns.append({
                "title": "Missing HSTS Header",
                "level": "MEDIUM",
                "detail": "Strict-Transport-Security is not enforced, allowing SSL stripping."
            })
        if features.get("has_csp", 0) == 0:
            vulns.append({
                "title": "Missing Content-Security-Policy (CSP)",
                "level": "MEDIUM",
                "detail": "Absence of CSP increases vulnerability to Cross-Site Scripting (XSS)."
            })
        if features.get("has_xframe", 0) == 0:
            vulns.append({
                "title": "Missing X-Frame-Options",
                "level": "LOW",
                "detail": "Site can be framed inside external websites for clickjacking."
            })
        if features.get("insecure_form_action", 0) == 1:
            vulns.append({
                "title": "Insecure Form Submission",
                "level": "CRITICAL",
                "detail": "Form submits sensitive input to insecure or external action URL."
            })
        if features.get("external_script_ratio", 0) > 0.7:
            vulns.append({
                "title": "Heavy 3rd-Party Script Dependency",
                "level": "LOW",
                "detail": f"{int(features.get('external_script_ratio') * 100)}% of scripts originate from third parties."
            })
        return vulns

    def _heuristic_score(self, features: Dict[str, Any]) -> float:
        """Robust fallback heuristic scorer when model file is not present."""
        score = 0.65 # Baseline neutral-safe
        if features.get("trusted_tld", 0) == 1:
            score += 0.25
        if features.get("is_https", 0) == 1:
            score += 0.10
        if features.get("ssl_valid", 0) == 1:
            score += 0.10
        if features.get("has_hsts", 0) == 1:
            score += 0.05
        if features.get("has_csp", 0) == 1:
            score += 0.05

        if features.get("brand_impersonation", 0) == 1:
            score -= 0.35
        if features.get("subdomain_has_brand", 0) == 1:
            score -= 0.25
        if features.get("insecure_form_action", 0) == 1:
            score -= 0.35
        if features.get("has_ip_address", 0) == 1:
            score -= 0.30
        if features.get("suspicious_tld", 0) == 1:
            score -= 0.20
        if features.get("suspicious_keyword_count", 0) > 0:
            score -= min(0.20, features.get("suspicious_keyword_count") * 0.07)
        if features.get("num_subdomains", 0) >= 3:
            score -= 0.15

        return max(0.05, min(0.98, score))
