# AEGIS OS — Executive Voice & Zero-Trust Mobile Agent

**AEGIS OS** is an enterprise-grade personal mobile AI agent (Jarvis-style) engineered with an **Obsidian Executive** interface and a strict **Zero-Trust Financial Enclave**. It handles live microphone voice commands, VoIP call screening, and cross-app chat triage while hard-blocking payment apps (PhonePe, Google Pay, Paytm, banking), password fields, `FLAG_SECURE` screens, and OTP tokens before any AI inference.

## Architecture
- `mobile/` — Expo (React Native + TypeScript) mobile & web app (`Command Center`, `Calls`, `Chats`, `Vault`) with animated Neural Voice Orb, `expo-audio` microphone capture, `expo-speech` voice feedback, WebSocket live sync (`/ws/live`), and EAS Android APK build config (`eas.json` + `plugins/withAegisAndroidServices.js`).
- `backend/` — FastAPI + Python 3.13 AI orchestrator with:
  - **Encrypted SQLite Store & Fernet Vault** (`backend/app/crypto_vault.py`, `backend/app/store.py`)
  - **Real Mic Audio Transcription & Multi-Provider AI** (`backend/app/ai_orchestrator.py`: Gemini Multimodal, OpenAI Whisper + GPT-4o-mini, or offline fallback)
  - **Zero-Trust Privacy Guard** (`backend/app/privacy_guard.py`)
  - **WebSocket Live Telemetry + Twilio VoIP Webhook** (`backend/app/main.py`)
- `android-native-bridge/` — Production Kotlin modules (`AegisSecurityGuard.kt`, `AegisAccessibilityService.kt`, `AegisNotificationListener.kt`, `AegisCallScreeningService.kt`) injected automatically during EAS Android builds.

## Quick Start

### 1. Start the AI & Security Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --reload
```
Paste your `GEMINI_API_KEY`, `OPENAI_API_KEY`, or Twilio keys right inside **Vault → Encrypted API Key Vault** in the app (or configure `backend/.env` from `backend/.env.example`).

### 2. Start the Mobile / Web App
```powershell
cd mobile
$env:JEST_WORKERS="1"
npx expo start --web --port 8081
```
- Open `http://localhost:8081` in your browser, or scan the QR code with **Expo Go** on Android/iOS (and set `http://<your-PC-LAN-IP>:8000` in **Vault → Backend Orchestrator URL**).

### 3. Build an Installable Android APK via Expo EAS Cloud
```powershell
cd mobile
npx eas login
npx eas build -p android --profile preview
```

### 4. Run Verification Tests
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v

cd ..\mobile
npx tsc --noEmit
```
