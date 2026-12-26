"""
SafeSurf AI - Model Training Pipeline
Trains an ensemble Random Forest & Gradient Boosting classifier on diverse
web security telemetry, evaluates metrics, and serializes artifacts for production inference.
"""

import os
import json
import numpy as np
import joblib
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier, VotingClassifier
from sklearn.metrics import classification_report, accuracy_score, roc_auc_score, f1_score, confusion_matrix
from sklearn.calibration import CalibratedClassifierCV

from feature_extractor import FEATURE_NAMES
from dataset_builder import build_full_dataset

MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
MODEL_PATH = os.path.join(MODEL_DIR, "trust_model.joblib")
META_PATH = os.path.join(MODEL_DIR, "meta.json")

def train_and_evaluate():
    os.makedirs(MODEL_DIR, exist_ok=True)
    print("=" * 60)
    print("SafeSurf AI - Training Machine Learning Risk Assessment Model")
    print("=" * 60)

    # 1. Synthesize dataset
    print("[1/5] Synthesizing diverse cybersecurity telemetry dataset...")
    raw_data = build_full_dataset()
    print(f"      Total samples generated: {len(raw_data)}")

    # 2. Vectorize
    X = np.array([[sample[col] for col in FEATURE_NAMES] for sample in raw_data])
    y = np.array([sample["label"] for sample in raw_data])

    print(f"      Features count: {X.shape[1]}")
    print(f"      Safe (1) count: {sum(y == 1)}, Malicious/Suspicious (0) count: {sum(y == 0)}")

    # 3. Train-Test Split (80/20 Stratified)
    print("[2/5] Splitting dataset (80% train, 20% test)...")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    # 4. Train Ensemble Model
    print("[3/5] Training Random Forest + Gradient Boosting Ensemble...")
    rf = RandomForestClassifier(
        n_estimators=150,
        max_depth=16,
        min_samples_split=4,
        random_state=42,
        class_weight="balanced",
        n_jobs=-1
    )

    gb = GradientBoostingClassifier(
        n_estimators=120,
        learning_rate=0.08,
        max_depth=5,
        random_state=42
    )

    # Calibrated Voting Classifier for sharp, well-calibrated probabilities
    ensemble = VotingClassifier(
        estimators=[('rf', rf), ('gb', gb)],
        voting='soft'
    )

    calibrated_model = CalibratedClassifierCV(estimator=ensemble, cv=3)
    calibrated_model.fit(X_train, y_train)

    # 5. Evaluate Performance
    print("[4/5] Evaluating model performance...")
    y_pred = calibrated_model.predict(X_test)
    y_proba = calibrated_model.predict_proba(X_test)[:, 1]

    acc = accuracy_score(y_test, y_pred)
    f1 = f1_score(y_test, y_pred)
    roc_auc = roc_auc_score(y_test, y_proba)
    cm = confusion_matrix(y_test, y_pred)

    print("\n" + "-" * 50)
    print(f"Model Accuracy : {acc * 100:.2f}%")
    print(f"F1 Score       : {f1:.4f}")
    print(f"ROC-AUC Score  : {roc_auc:.4f}")
    print("-" * 50)
    print("Confusion Matrix:")
    print(f"  [TN: {cm[0][0]}  FP: {cm[0][1]}]")
    print(f"  [FN: {cm[1][0]}  TP: {cm[1][1]}]")
    print("-" * 50)
    print("Detailed Classification Report:")
    print(classification_report(y_test, y_pred, target_names=["Malicious (0)", "Safe (1)"]))

    # Fit RF separately to extract feature importances for XAI metadata
    rf.fit(X_train, y_train)
    importances = dict(zip(FEATURE_NAMES, [round(float(v), 5) for v in rf.feature_importances_]))
    sorted_importances = dict(sorted(importances.items(), key=lambda item: item[1], reverse=True))

    print("\nTop 10 Most Predictive Features:")
    for idx, (fname, imp) in enumerate(list(sorted_importances.items())[:10], 1):
        print(f"  {idx:2d}. {fname:<30} : {imp:.4f}")

    # Baseline averages for XAI comparisons
    baseline = dict(zip(FEATURE_NAMES, [round(float(np.mean(X[:, i])), 4) for i in range(X.shape[1])]))

    # 6. Save Artifacts
    print(f"\n[5/5] Saving model and explainability metadata to {MODEL_DIR}...")
    joblib.dump(calibrated_model, MODEL_PATH)

    meta = {
        "model_type": "Calibrated VotingClassifier (RandomForest + GradientBoosting)",
        "features": FEATURE_NAMES,
        "metrics": {
            "accuracy": round(acc, 4),
            "f1": round(f1, 4),
            "roc_auc": round(roc_auc, 4)
        },
        "feature_importances": sorted_importances,
        "baseline": baseline,
        "trained_samples": len(raw_data)
    }

    with open(META_PATH, "w") as f:
        json.dump(meta, f, indent=2)

    print("Success! Trained artifacts saved:")
    print(f"  -> Model: {MODEL_PATH}")
    print(f"  -> Meta:  {META_PATH}")

if __name__ == "__main__":
    train_and_evaluate()
