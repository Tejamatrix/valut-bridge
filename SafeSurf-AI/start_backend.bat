@echo off
title SafeSurf AI - FastAPI ML Backend Service
echo ==============================================================
echo SafeSurf AI - Real-Time Website Threat & Trust Assessment Engine
echo ==============================================================
echo.
cd /d "%~dp0backend"

echo Checking if model exists...
if not exist "models\trust_model.joblib" (
    echo Model not found. Initiating training pipeline...
    python train_model.py
)

echo Starting FastAPI server with Uvicorn on http://127.0.0.1:8000...
python -m uvicorn app:app --host 127.0.0.1 --port 8000 --reload
pause
