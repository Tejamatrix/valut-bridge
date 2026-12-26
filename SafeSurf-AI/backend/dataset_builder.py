"""
SafeSurf AI - Dataset Builder
Generates a comprehensive labeled dataset for training the trust scoring model.
Includes diverse distributions of safe (1) and malicious/phishing (0) websites
with realistic DOM and network telemetry.
"""

import random
from typing import List, Tuple, Dict, Any
from feature_extractor import (
    extract_features_from_url_and_dom,
    FEATURE_NAMES
)

# Representative safe base domains
SAFE_DOMAINS = [
    ("https://www.google.com", "tech"),
    ("https://www.microsoft.com", "tech"),
    ("https://www.apple.com", "tech"),
    ("https://github.com", "dev"),
    ("https://stackoverflow.com", "dev"),
    ("https://en.wikipedia.org", "edu"),
    ("https://www.mit.edu", "edu"),
    ("https://www.harvard.edu", "edu"),
    ("https://www.stanford.edu", "edu"),
    ("https://www.ox.ac.uk", "edu"),
    ("https://www.nih.gov", "gov"),
    ("https://www.nasa.gov", "gov"),
    ("https://www.whitehouse.gov", "gov"),
    ("https://www.irs.gov", "gov"),
    ("https://www.india.gov.in", "gov"),
    ("https://www.amazon.com", "ecommerce"),
    ("https://www.walmart.com", "ecommerce"),
    ("https://www.target.com", "ecommerce"),
    ("https://www.netflix.com", "media"),
    ("https://www.spotify.com", "media"),
    ("https://www.nytimes.com", "news"),
    ("https://www.bbc.com", "news"),
    ("https://www.reuters.com", "news"),
    ("https://www.cnn.com", "news"),
    ("https://www.paypal.com", "finance"),
    ("https://www.chase.com", "finance"),
    ("https://www.bankofamerica.com", "finance"),
    ("https://www.fidelity.com", "finance"),
    ("https://www.cloudflare.com", "infra"),
    ("https://aws.amazon.com", "cloud"),
    ("https://azure.microsoft.com", "cloud"),
    ("https://www.salesforce.com", "saas"),
    ("https://www.dropbox.com", "storage"),
    ("https://www.linkedin.com", "social"),
    ("https://www.reddit.com", "social"),
    ("https://www.medium.com", "blog"),
    ("https://news.ycombinator.com", "tech"),
    ("https://pypi.org", "dev"),
    ("https://www.coursera.org", "edu"),
    ("https://www.khanacademy.org", "edu")
]

SAFE_PATHS = [
    "", "/", "/about", "/contact", "/privacy-policy", "/terms",
    "/products/overview", "/docs/getting-started", "/blog/post/2026/05/security-updates",
    "/research/publications", "/admissions/apply", "/catalog/search?q=laptops",
    "/help/articles/10948", "/press/releases/new-announcement"
]

# Patterns for malicious / phishing creation
PHISHING_BRANDS = [
    "paypal", "appleid", "amazon", "chase", "microsoft", "google-drive",
    "netflix", "bankofamerica", "metamask", "binance", "coinbase", "steam-community"
]

PHISHING_HOOKS = [
    "login-secure", "verify-account", "auth-portal", "update-billing",
    "password-reset", "unusual-activity-confirm", "claim-bonus", "wallet-validation",
    "suspended-unlock", "security-alert-resolve", "free-reward-claim"
]

PHISHING_TLDS = [
    "xyz", "top", "tk", "ml", "ga", "cf", "gq", "buzz", "fit", "work", "icu", "cam", "cfd"
]

def generate_safe_samples(count: int = 1500) -> List[Dict[str, Any]]:
    """Generate high-quality safe website samples with genuine DOM characteristics."""
    samples = []
    for _ in range(count):
        base, category = random.choice(SAFE_DOMAINS)
        path = random.choice(SAFE_PATHS)
        url = f"{base}{path}"

        # Safe DOM traits: proper HTTPS, valid SSL, security headers, few hidden elements
        is_gov_or_edu = ".gov" in base or ".edu" in base or "ac.uk" in base
        has_hsts = 1 if (is_gov_or_edu or random.random() > 0.15) else 0
        has_csp = 1 if (is_gov_or_edu or random.random() > 0.3) else 0
        has_xframe = 1 if random.random() > 0.2 else 0

        has_pwd = 1 if ("login" in path or "signin" in path or random.random() < 0.15) else 0
        insecure_form = 0 # Safe sites never submit passwords over HTTP or off-origin

        dom = {
            "ssl_valid": 1,
            "has_hsts": has_hsts,
            "has_csp": has_csp,
            "has_xframe": has_xframe,
            "has_password_field": has_pwd,
            "insecure_form_action": insecure_form,
            "hidden_inputs_count": random.randint(0, 3),
            "external_script_ratio": round(random.uniform(0.05, 0.4), 2),
            "external_link_ratio": round(random.uniform(0.05, 0.35), 2),
            "iframe_count": random.randint(0, 2),
            "right_click_disabled": 0,
            "redirect_count": random.choice([0, 0, 0, 1])
        }

        features = extract_features_from_url_and_dom(url, dom, live_network_check=False)
        features["label"] = 1 # 1 = SAFE
        features["target_trust"] = round(random.uniform(0.82, 0.99), 3)
        samples.append(features)
    return samples

def generate_phishing_samples(count: int = 1500) -> List[Dict[str, Any]]:
    """Generate representative phishing & scam samples."""
    samples = []
    for _ in range(count):
        brand = random.choice(PHISHING_BRANDS)
        hook = random.choice(PHISHING_HOOKS)
        tld = random.choice(PHISHING_TLDS)
        attack_style = random.choice(["subdomain_squat", "typo_domain", "ip_address", "long_chain", "free_host"])

        if attack_style == "subdomain_squat":
            # e.g., http://paypal.com.verify-security-check.xyz/login
            scheme = random.choice(["http", "https"])
            url = f"{scheme}://{brand}.com.{hook}-{random.randint(10, 999)}.{tld}/login/verify.php?token={random.randint(100000, 999999)}"
        elif attack_style == "typo_domain":
            # e.g., https://paypa1-security-update.buzz/account
            scheme = random.choice(["http", "https"])
            url = f"{scheme}://{brand}-{hook}.{tld}/index.html"
        elif attack_style == "ip_address":
            # e.g., http://192.168.1.45/secure-apple/login
            ip = f"{random.randint(11, 210)}.{random.randint(1, 254)}.{random.randint(1, 254)}.{random.randint(1, 254)}"
            url = f"http://{ip}/{brand}/{hook}/auth"
        elif attack_style == "long_chain":
            # e.g., http://secure.login.portal.account.verify.appleid.top/user/login
            scheme = random.choice(["http", "https"])
            url = f"{scheme}://secure.auth.verify.{brand}.portal.{tld}/update-password?id={random.randint(1000, 9999)}"
        else: # free_host
            scheme = random.choice(["http", "https"])
            url = f"{scheme}://free-{brand}-{hook}.weebly-fake.xyz/submit?ref={random.randint(100, 999)}"

        # Malicious DOM traits: invalid SSL, missing headers, insecure forms, high external scripts
        has_pwd = 1 if random.random() > 0.25 else 0
        insecure_form = 1 if (has_pwd and random.random() > 0.4) else 0

        dom = {
            "ssl_valid": 1 if (url.startswith("https") and random.random() > 0.5) else 0,
            "has_hsts": 0,
            "has_csp": 0,
            "has_xframe": 0,
            "has_password_field": has_pwd,
            "insecure_form_action": insecure_form,
            "hidden_inputs_count": random.randint(2, 9),
            "external_script_ratio": round(random.uniform(0.4, 0.95), 2),
            "external_link_ratio": round(random.uniform(0.3, 0.8), 2),
            "iframe_count": random.randint(1, 6),
            "right_click_disabled": 1 if random.random() > 0.6 else 0,
            "redirect_count": random.randint(1, 4)
        }

        features = extract_features_from_url_and_dom(url, dom, live_network_check=False)
        features["label"] = 0 # 0 = MALICIOUS
        features["target_trust"] = round(random.uniform(0.02, 0.28), 3)
        samples.append(features)
    return samples

def generate_moderate_risk_samples(count: int = 600) -> List[Dict[str, Any]]:
    """Generate grey-zone / moderate risk samples (e.g. personal blogs, new small e-shops, misconfigured headers)."""
    samples = []
    adjectives = ["cool", "my", "best", "super", "daily", "simple", "prime", "fresh"]
    nouns = ["tech", "gadget", "shop", "forum", "club", "store", "deal", "space"]
    tlds = ["com", "net", "org", "co", "io", "me"]

    for _ in range(count):
        domain = f"{random.choice(adjectives)}{random.choice(nouns)}{random.randint(1, 99)}.{random.choice(tlds)}"
        scheme = random.choice(["https", "https", "http"])
        url = f"{scheme}://{domain}/view/item?id={random.randint(1, 500)}"

        dom = {
            "ssl_valid": 1 if scheme == "https" else 0,
            "has_hsts": 0,
            "has_csp": 0,
            "has_xframe": random.choice([0, 1]),
            "has_password_field": random.choice([0, 1]),
            "insecure_form_action": 0,
            "hidden_inputs_count": random.randint(0, 3),
            "external_script_ratio": round(random.uniform(0.2, 0.6), 2),
            "external_link_ratio": round(random.uniform(0.2, 0.5), 2),
            "iframe_count": random.randint(0, 2),
            "right_click_disabled": 0,
            "redirect_count": random.choice([0, 1])
        }

        features = extract_features_from_url_and_dom(url, dom, live_network_check=False)
        features["label"] = 1 if scheme == "https" else 0
        features["target_trust"] = round(random.uniform(0.40, 0.65), 3)
        samples.append(features)
    return samples

def build_full_dataset() -> List[Dict[str, Any]]:
    """Builds balanced, robust dataset for model training."""
    safe = generate_safe_samples(1600)
    phishing = generate_phishing_samples(1600)
    moderate = generate_moderate_risk_samples(600)
    dataset = safe + phishing + moderate
    random.seed(42)
    random.shuffle(dataset)
    return dataset
