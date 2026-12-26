"""
SafeSurf AI - Comprehensive Test Bench
Evaluates accuracy, trust scores, XAI explanations, and risk levels
across both legitimate and malicious/phishing scenarios.
"""

import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")))

from feature_extractor import extract_features_from_url_and_dom
from ml_engine import SafeSurfMLEngine

def run_tests():
    engine = SafeSurfMLEngine()
    assert engine.is_trained, "Model must be trained before testing!"

    test_cases = [
        # SAFE SITES
        {
            "name": "MIT University Portal",
            "url": "https://www.mit.edu/research/technology",
            "dom": {
                "ssl_valid": 1, "has_hsts": 1, "has_csp": 1, "has_xframe": 1,
                "has_password_field": 0, "insecure_form_action": 0, "hidden_inputs_count": 0,
                "external_script_ratio": 0.1, "external_link_ratio": 0.15, "iframe_count": 0,
                "right_click_disabled": 0, "redirect_count": 0
            },
            "expected_safe": True
        },
        {
            "name": "Official White House Portal",
            "url": "https://www.whitehouse.gov/briefing-room",
            "dom": {
                "ssl_valid": 1, "has_hsts": 1, "has_csp": 1, "has_xframe": 1,
                "has_password_field": 0, "insecure_form_action": 0, "hidden_inputs_count": 1,
                "external_script_ratio": 0.2, "external_link_ratio": 0.1, "iframe_count": 0,
                "right_click_disabled": 0, "redirect_count": 0
            },
            "expected_safe": True
        },
        {
            "name": "GitHub Developer Platform",
            "url": "https://github.com/login",
            "dom": {
                "ssl_valid": 1, "has_hsts": 1, "has_csp": 1, "has_xframe": 1,
                "has_password_field": 1, "insecure_form_action": 0, "hidden_inputs_count": 2,
                "external_script_ratio": 0.15, "external_link_ratio": 0.05, "iframe_count": 0,
                "right_click_disabled": 0, "redirect_count": 0
            },
            "expected_safe": True
        },
        # MALICIOUS / PHISHING SITES
        {
            "name": "Targeted Amazon Scam (from problem prompt)",
            "url": "http://secure-amazon-login-free.net/verify",
            "dom": {
                "ssl_valid": 0, "has_hsts": 0, "has_csp": 0, "has_xframe": 0,
                "has_password_field": 1, "insecure_form_action": 1, "hidden_inputs_count": 5,
                "external_script_ratio": 0.85, "external_link_ratio": 0.6, "iframe_count": 2,
                "right_click_disabled": 1, "redirect_count": 3
            },
            "expected_safe": False
        },
        {
            "name": "Subdomain PayPal Squatting Phish",
            "url": "http://paypal.com.verify-security-check.xyz/login/verify.php?token=928471",
            "dom": {
                "ssl_valid": 0, "has_hsts": 0, "has_csp": 0, "has_xframe": 0,
                "has_password_field": 1, "insecure_form_action": 1, "hidden_inputs_count": 4,
                "external_script_ratio": 0.9, "external_link_ratio": 0.75, "iframe_count": 3,
                "right_click_disabled": 1, "redirect_count": 2
            },
            "expected_safe": False
        },
        {
            "name": "Direct IP Chase Bank Credential Harvester",
            "url": "http://192.168.1.55/chase/bank/login/auth.php",
            "dom": {
                "ssl_valid": 0, "has_hsts": 0, "has_csp": 0, "has_xframe": 0,
                "has_password_field": 1, "insecure_form_action": 1, "hidden_inputs_count": 3,
                "external_script_ratio": 0.7, "external_link_ratio": 0.5, "iframe_count": 1,
                "right_click_disabled": 1, "redirect_count": 1
            },
            "expected_safe": False
        },
        {
            "name": "AppleID Disposable TLD Account Recovery",
            "url": "http://appleid-support-account-recovery.cam/auth",
            "dom": {
                "ssl_valid": 0, "has_hsts": 0, "has_csp": 0, "has_xframe": 0,
                "has_password_field": 1, "insecure_form_action": 1, "hidden_inputs_count": 6,
                "external_script_ratio": 0.88, "external_link_ratio": 0.8, "iframe_count": 2,
                "right_click_disabled": 0, "redirect_count": 2
            },
            "expected_safe": False
        }
    ]

    print("\n" + "=" * 70)
    print("SafeSurf AI - Validation Test Run")
    print("=" * 70)

    passed_count = 0
    for case in test_cases:
        feat = extract_features_from_url_and_dom(case["url"], case["dom"], live_network_check=False)
        result = engine.predict(feat)

        trust = result["trust_score"]
        risk_lvl = result["risk_level"]
        is_safe_pred = trust >= 0.50

        status = "PASSED" if is_safe_pred == case["expected_safe"] else "FAILED"
        if status == "PASSED":
            passed_count += 1

        print(f"\n[TEST CASE]: {case['name']}")
        print(f"  URL         : {case['url']}")
        print(f"  Trust Score : {trust:.2f} / 1.0  ({risk_lvl})")
        print(f"  Status      : {status}")
        print("  XAI Factors :")
        if result["explainable_ai"]["risk_factors"]:
            for r in result["explainable_ai"]["risk_factors"][:3]:
                print(f"    - [RISK]  {r['title']} (Impact: {r['impact']})")
        if result["explainable_ai"]["trust_factors"]:
            for t in result["explainable_ai"]["trust_factors"][:2]:
                print(f"    - [TRUST] {t['title']} (Impact: {t['impact']})")

    print("\n" + "=" * 70)
    print(f"Test Summary: {passed_count}/{len(test_cases)} Passed ({(passed_count/len(test_cases))*100:.1f}%)")
    print("=" * 70)

if __name__ == "__main__":
    run_tests()
