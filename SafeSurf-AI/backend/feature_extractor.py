"""
SafeSurf AI - Advanced Web Feature Extractor
Extracts 30+ lexical, structural, network, SSL, and DOM features
for real-time machine learning threat and trust scoring.
"""

import re
import math
import socket
import ssl
import urllib.parse
from datetime import datetime
from typing import Dict, Any, Optional

# High-profile brands frequently targeted by phishing
SUSPICIOUS_BRANDS = [
    "paypal", "google", "apple", "amazon", "microsoft", "netflix",
    "facebook", "instagram", "chase", "wellsfargo", "bankofamerica",
    "binance", "coinbase", "metamask", "steam", "roblox", "ebay",
    "dropbox", "yahoo", "outlook", "linkedin", "twitter", "x"
]

# Sensitive action/phishing keywords
PHISHING_KEYWORDS = [
    "login", "signin", "sign-in", "log-in", "verify", "verification",
    "account", "banking", "secure", "security", "update", "wallet",
    "recover", "recovery", "password", "credential", "confirm", "bonus",
    "gift", "claim", "free", "support", "billing", "invoice", "auth",
    "portal", "unusual-activity", "suspend", "unlock"
]

# High-risk TLDs often abused in automated phishing kits
SUSPICIOUS_TLDS = {
    "xyz", "top", "tk", "ml", "ga", "cf", "gq", "buzz", "fit", "work",
    "icu", "cam", "rest", "monster", "cfd", "sbs", "quest", "click", "site", "live"
}

# High-trust authoritative TLDs
TRUSTED_TLDS = {"gov", "edu", "mil", "gov.uk", "gov.in", "edu.au", "ac.uk"}

SHORTENER_DOMAINS = {
    "bit.ly", "goo.gl", "tinyurl.com", "t.co", "ow.ly", "is.gd",
    "buff.ly", "adf.ly", "bit.do", "cutt.ly"
}

FEATURE_NAMES = [
    "url_length",
    "domain_length",
    "num_dots",
    "num_hyphens",
    "num_subdomains",
    "has_ip_address",
    "has_at_symbol",
    "has_double_slash_redirect",
    "digit_count",
    "digit_ratio",
    "shannon_entropy",
    "is_shortened",
    "suspicious_keyword_count",
    "brand_impersonation",
    "suspicious_tld",
    "trusted_tld",
    "is_https",
    "ssl_valid",
    "redirect_count",
    "has_hsts",
    "has_csp",
    "has_xframe",
    "has_password_field",
    "insecure_form_action",
    "hidden_inputs_count",
    "external_script_ratio",
    "external_link_ratio",
    "iframe_count",
    "right_click_disabled",
    "security_headers_missing_count",
    "has_punycode",
    "subdomain_has_brand"
]

def calculate_shannon_entropy(string: str) -> float:
    """Calculate the Shannon entropy of a string (measures randomness/DGA)."""
    if not string:
        return 0.0
    prob_map = {}
    for char in string:
        prob_map[char] = prob_map.get(char, 0) + 1
    total = len(string)
    entropy = 0.0
    for count in prob_map.values():
        p = count / total
        entropy -= p * math.log2(p)
    return round(entropy, 4)

def check_ssl_live(hostname: str, port: int = 443, timeout: float = 2.0) -> Dict[str, Any]:
    """Check SSL certificate directly over socket."""
    ctx = ssl.create_default_context()
    ctx.check_hostname = True
    ctx.verify_mode = ssl.CERT_REQUIRED
    try:
        with socket.create_connection((hostname, port), timeout=timeout) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                cert = ssock.getpeercert()
                not_after = cert.get('notAfter')
                days_left = 0
                if not_after:
                    # Format: 'May 20 23:59:59 2026 GMT'
                    expiry_date = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z")
                    days_left = max(0, (expiry_date - datetime.utcnow()).days)
                return {
                    "valid": 1,
                    "days_left": days_left,
                    "issuer": str(cert.get('issuer', ''))
                }
    except Exception:
        return {"valid": 0, "days_left": 0, "issuer": ""}

def extract_features_from_url_and_dom(
    url: str,
    dom_data: Optional[Dict[str, Any]] = None,
    live_network_check: bool = False
) -> Dict[str, Any]:
    """
    Extracts all 32 numerical/categorical features from the URL and client-provided DOM stats.
    """
    if not dom_data:
        dom_data = {}

    parsed = urllib.parse.urlparse(url)
    scheme = parsed.scheme.lower()
    netloc = parsed.netloc.lower()
    path = parsed.path.lower()
    query = parsed.query.lower()
    full_url = url.lower()

    # Hostname clean
    hostname = netloc.split(':')[0]

    # IP address check
    has_ip = 1 if re.match(r"^(\d{1,3}\.){3}\d{1,3}$", hostname) else 0

    # Dots & Hyphens
    num_dots = full_url.count('.')
    num_hyphens = hostname.count('-')

    # Subdomains
    parts = hostname.split('.')
    if has_ip:
        num_subdomains = 0
        tld = ""
    elif len(parts) >= 2:
        tld = parts[-1]
        num_subdomains = max(0, len(parts) - 2)
    else:
        tld = ""
        num_subdomains = 0

    # Check Punycode / IDN homograph attack
    has_punycode = 1 if "xn--" in hostname else 0

    # Digits
    digits = sum(c.isdigit() for c in full_url)
    digit_ratio = round(digits / len(full_url), 4) if len(full_url) > 0 else 0.0

    # Shannon Entropy
    entropy = calculate_shannon_entropy(hostname)

    # Shortener check
    is_shortened = 1 if any(short in hostname for short in SHORTENER_DOMAINS) else 0

    # Suspicious keywords
    keyword_hits = sum(1 for kw in PHISHING_KEYWORDS if kw in full_url)

    # Brand impersonation detection:
    # Brand is in the subdomain or path, but primary domain is NOT the brand's official domain
    brand_hit = 0
    subdomain_has_brand = 0
    for brand in SUSPICIOUS_BRANDS:
        if brand in full_url:
            # Check if brand is the root domain (e.g. google.com vs google.verify-user.com)
            root_domain = ".".join(parts[-2:]) if len(parts) >= 2 else hostname
            if brand not in root_domain:
                brand_hit = 1
                if brand in hostname:
                    subdomain_has_brand = 1
                break

    # TLD assessment
    suspicious_tld = 1 if tld in SUSPICIOUS_TLDS else 0
    trusted_tld = 1 if any(hostname.endswith(t) for t in TRUSTED_TLDS) else 0

    # HTTPS & SSL
    is_https = 1 if scheme == "https" else 0
    ssl_valid = dom_data.get("ssl_valid", 1 if is_https else 0)

    if live_network_check and is_https and not has_ip and hostname:
        ssl_res = check_ssl_live(hostname)
        ssl_valid = ssl_res["valid"]

    # DOM-based signals provided by extension content script
    has_pwd = int(dom_data.get("has_password_field", 0))
    insecure_form = int(dom_data.get("insecure_form_action", 0))
    hidden_inputs = int(dom_data.get("hidden_inputs_count", 0))
    ext_script_ratio = float(dom_data.get("external_script_ratio", 0.0))
    ext_link_ratio = float(dom_data.get("external_link_ratio", 0.0))
    iframe_count = int(dom_data.get("iframe_count", 0))
    right_click = int(dom_data.get("right_click_disabled", 0))
    redirect_count = int(dom_data.get("redirect_count", 0))

    # Security headers
    has_hsts = int(dom_data.get("has_hsts", 0))
    has_csp = int(dom_data.get("has_csp", 0))
    has_xframe = int(dom_data.get("has_xframe", 0))
    missing_headers = (1 - has_hsts) + (1 - has_csp) + (1 - has_xframe)

    features = {
        "url_length": len(full_url),
        "domain_length": len(hostname),
        "num_dots": num_dots,
        "num_hyphens": num_hyphens,
        "num_subdomains": num_subdomains,
        "has_ip_address": has_ip,
        "has_at_symbol": 1 if "@" in full_url else 0,
        "has_double_slash_redirect": 1 if "//" in path else 0,
        "digit_count": digits,
        "digit_ratio": digit_ratio,
        "shannon_entropy": entropy,
        "is_shortened": is_shortened,
        "suspicious_keyword_count": keyword_hits,
        "brand_impersonation": brand_hit,
        "suspicious_tld": suspicious_tld,
        "trusted_tld": trusted_tld,
        "is_https": is_https,
        "ssl_valid": ssl_valid,
        "redirect_count": redirect_count,
        "has_hsts": has_hsts,
        "has_csp": has_csp,
        "has_xframe": has_xframe,
        "has_password_field": has_pwd,
        "insecure_form_action": insecure_form,
        "hidden_inputs_count": hidden_inputs,
        "external_script_ratio": ext_script_ratio,
        "external_link_ratio": ext_link_ratio,
        "iframe_count": iframe_count,
        "right_click_disabled": right_click,
        "security_headers_missing_count": missing_headers,
        "has_punycode": has_punycode,
        "subdomain_has_brand": subdomain_has_brand
    }

    return features

def features_to_vector(features: Dict[str, Any]) -> list:
    """Convert dictionary to ordered vector for ML model input."""
    return [features[name] for name in FEATURE_NAMES]
