"""
SafeSurf AI - Backend REST API Service
Powered by FastAPI, Scikit-learn, and Explainable AI.
Provides real-time website analysis, trust scoring, and active learning feedback.
"""

import os
import sqlite3
import datetime
from typing import Optional, Dict, Any, List
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from feature_extractor import extract_features_from_url_and_dom
from ml_engine import SafeSurfMLEngine

DB_PATH = os.path.join(os.path.dirname(__file__), "feedback.db")

# Initialize database for Continuous Learning
def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS feedback_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            url TEXT NOT NULL,
            feedback_type TEXT NOT NULL,
            user_notes TEXT,
            assigned_score REAL,
            timestamp TEXT NOT NULL
        )
    """)
    conn.commit()
    conn.close()

init_db()

# Initialize FastAPI App & ML Engine
app = FastAPI(
    title="SafeSurf AI - Website Vulnerability & Trust Assessment API",
    description="Real-time ML-powered web security scoring, XAI factor attribution, and vulnerability detection.",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ml_engine = SafeSurfMLEngine()

# Pydantic Schemas
class DomData(BaseModel):
    ssl_valid: Optional[int] = 1
    has_password_field: Optional[int] = 0
    insecure_form_action: Optional[int] = 0
    hidden_inputs_count: Optional[int] = 0
    external_script_ratio: Optional[float] = 0.0
    external_link_ratio: Optional[float] = 0.0
    iframe_count: Optional[int] = 0
    right_click_disabled: Optional[int] = 0
    redirect_count: Optional[int] = 0
    has_hsts: Optional[int] = 0
    has_csp: Optional[int] = 0
    has_xframe: Optional[int] = 0

class AnalyzeRequest(BaseModel):
    url: str = Field(..., example="http://secure-amazon-login-free.net/verify")
    dom_data: Optional[DomData] = None
    live_check: Optional[bool] = False

class FeedbackRequest(BaseModel):
    url: str
    feedback_type: str = Field(..., example="false_positive", description="'false_positive' or 'reported_malicious'")
    user_notes: Optional[str] = None
    assigned_score: Optional[float] = None

@app.get("/")
def root():
    return {
        "service": "SafeSurf AI Security Engine",
        "status": "online",
        "model_loaded": ml_engine.is_trained,
        "docs_url": "/docs"
    }

@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "model_trained": ml_engine.is_trained,
        "timestamp": datetime.datetime.utcnow().isoformat()
    }

@app.post("/api/analyze")
def analyze_website(request: AnalyzeRequest):
    """
    Primary endpoint called by the Chrome Extension service worker and popup.
    Extracts 30+ features, predicts Trust Score [0.0 - 1.0], and generates XAI explanations.
    """
    url = request.url.strip()
    if not url.startswith("http://") and not url.startswith("https://"):
        url = "https://" + url

    dom_dict = request.dom_data.dict() if request.dom_data else {}

    # Extract numerical and categorical features
    try:
        features = extract_features_from_url_and_dom(
            url=url,
            dom_data=dom_dict,
            live_network_check=request.live_check
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Feature extraction failed: {str(e)}")

    # Run ML prediction + Explainable AI
    assessment = ml_engine.predict(features)

    # Human-readable security alert advice
    if assessment["trust_score"] < 0.20:
        alert_msg = "🚨 CRITICAL WARNING: High-confidence phishing or malicious website detected! Do NOT enter passwords, credit card info, or download files."
    elif assessment["trust_score"] < 0.40:
        alert_msg = "⚠️ SUSPICIOUS WEBSITE: Significant anomalies and phishing indicators detected. Proceed with extreme caution."
    elif assessment["trust_score"] < 0.60:
        alert_msg = "⚡ MODERATE RISK: Missing standard security headers or unverified identity. Double-check the URL before submitting sensitive information."
    elif assessment["trust_score"] < 0.80:
        alert_msg = "🛡️ GENERALLY SAFE: Standard website with secure communications. Standard web hygiene applies."
    else:
        alert_msg = "✅ HIGHLY TRUSTED: Verified website with strong transport security and reputable domain infrastructure."

    response = {
        "url": url,
        "trust_score": assessment["trust_score"],
        "risk_level": assessment["risk_level"],
        "risk_code": assessment["risk_code"],
        "risk_color": assessment["risk_color"],
        "is_dangerous": assessment["is_dangerous"],
        "alert_message": alert_msg,
        "explainable_ai": assessment["explainable_ai"],
        "vulnerabilities": assessment["vulnerabilities"],
        "raw_features": assessment["raw_features"],
        "analysis_timestamp": datetime.datetime.utcnow().isoformat()
    }
    return response

@app.get("/demo", response_class=HTMLResponse)
def demo_phishing_page():
    """Serves the mock phishing demonstration page over HTTP for live browser extension testing."""
    demo_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "test_bench", "demo_phishing_page.html"))
    if not os.path.exists(demo_path):
        raise HTTPException(status_code=404, detail="Demo page not found")
    with open(demo_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read())

@app.get("/api/quick-scan")
def quick_scan(url: str):
    """Convenience GET endpoint to scan any URL via browser or curl."""
    req = AnalyzeRequest(url=url, live_check=True)
    return analyze_website(req)

@app.post("/api/feedback")
def submit_feedback(report: FeedbackRequest):
    """
    Continuous Learning: Store user-reported false positives or malicious sites.
    """
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO feedback_reports (url, feedback_type, user_notes, assigned_score, timestamp)
        VALUES (?, ?, ?, ?, ?)
    """, (
        report.url,
        report.feedback_type,
        report.user_notes or "",
        report.assigned_score or 0.0,
        datetime.datetime.utcnow().isoformat()
    ))
    conn.commit()
    conn.close()

    return {
        "status": "success",
        "message": "Thank you for contributing to SafeSurf AI continuous model learning!",
        "report_type": report.feedback_type
    }

@app.get("/api/feedback/stats")
def feedback_stats():
    """Retrieve community feedback statistics."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT feedback_type, COUNT(*) FROM feedback_reports GROUP BY feedback_type")
    rows = cursor.fetchall()
    conn.close()
    return {"feedback_counts": dict(rows)}

@app.get("/api/model/metrics")
def model_metrics():
    """Return model evaluation metrics and feature importances."""
    return ml_engine.meta
