# MomSafe: Product 3.0-dev — retrieval and integrations
A responsive Next.js + FastAPI + PostgreSQL care companion for fictional-data development. Clinical release is **locked**. Do not enter actual patient/contact details or upload real medical reports, even if a form permits free text. No diagnosis, prescription, change to medicines, safety reassurance or fetal-sex disclosure.

## Run on Windows
1. Extract the entire ZIP into a **new** folder such as `D:\momsafe-ai\phase3`. Open `D:\momsafe-ai\phase3\momsafe-product`. Do not overwrite the existing build or move its .local/ directory.
2. Install Python 3.11+ and Node.js 22+ (64-bit), with both on PATH. A network connection to dependency package registries is needed for first installation. OCR for scans also needs English Tesseract installed and on PATH.
3. In the extracted folder double-click **Start-MomSafe-Product.cmd**. Keep its console open. It creates a virtualenv, installs dependencies, starts local PostgreSQL, applies schema then starts the app; opens the browser when healthy. If opening is blocked, go to http://127.0.0.1:8000.
4. Choose a language, agree to the fictional-only notice and use the demo mobile format `0000000123`. Click Send test code, type the displayed test code, then use "Fill fictional example" on subsequent steps. This is not mobile verification for a real number.
5. Close with Ctrl+C. Use the same phone on the next run to resume. Local encrypted data and dev-only keys in .local/ are preserved.

The Linux local launcher and healthy HTTP response were tested here; Windows batch execution was **not** tested on a Windows machine. The embedded database package includes Windows x64 binaries, subject to dependency availability. Ports 5544 and 8000 must be free. Never upload or share .local/ or use these scripts on a public-facing host.

## Developer setup (Linux/macOS, development only)
```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm ci --prefix infra
MOMSAFE_PYTHON="$PWD/.venv/bin/python" node infra/start-local.mjs
```
For rebuilding UI: `npm ci --prefix frontend && npm run build --prefix frontend`. Static export is prebuilt in this package. No npm dev server is required for local use.

Test against disposable PostgreSQL 17: `node infra/test-db.mjs` (activate correct Python env; Tesseract English required for scanned fixture). For browser tests install Python playwright and Chromium: `pip install playwright && python -m playwright install chromium`, then `node infra/test-db.mjs --browser`. On constrained hosts you can supply an existing Chromium executable via CHROMIUM_PATH. Test database is separate from the local development database.

## Try retrieval in Talk
- Use a quick question or ask `What is my recorded due date?` or `When is my next appointment?` to see code-derived fictional record facts.
- Ask `How do I upload a report?` to see the product guide and exact PDF page. Try the typo `How do I uplod a report?` and confirm the suggested question.
- Unsupported health questions abstain; draft danger rules override retrieval. Clinical sources are not available to the response engine.
- See docs/RETRIEVAL-ENGINEERING.md and retrieval-benchmark.json for methods, measured scope and limitations.

## Additional development features
- Reports collect conflicting candidates, preserve page/unit/method, and wait for correction. See `docs/phase3-report-benchmark.json` for the 40 synthetic report test.
- Today shows due/upcoming/completed reminders and can download an optional generic calendar event without the reminder title. Import and alarms depend on your calendar app.
- Talk includes an experimental local-only voice control, with typed/scripted fallback if the browser lacks an installed pack. Actual six-language voice engine availability is not verified.
- Weather integration is disabled by default: see `docs/PHASE3-INTEGRATIONS.md` for approved-key configuration and test scope. No personal GPS or medical advice.
- Clinical release remains locked. See `docs/PHASE3-INTEGRATIONS.md`, `docs/RETRIEVAL-ENGINEERING.md`, and the feature checklist.

## Files
- frontend: Next.js source, local licensed Noto fonts, original illustration, exported static build, PWA.
- backend: FastAPI API, data model/validation, SQL migration, safety draft rules, PDF/OCR.
- fixtures: explicitly fictional PDF samples, ground truth and pending source register, localized product intents and clinical source metadata.
- infra: local embedded PostgreSQL launcher and disposable database test helper.
- docs: dataset audit, architecture and phases, feature checklist, deployment/release gates, logs, screenshot evidence.
- tools/audit-datasets.py and tools/inspect_sources.py: metadata-only archive/source audit; optional private page staging requires explicit authorization.

## Production deployment (not authorized yet)
See docs/DEPLOYMENT-AND-RELEASE.md. The competition explicitly forbids real/identifiable patient data. Actual SMS, weather, ASR/TTS, source approvals, clinician review, security/privacy review, guardian consent, vector retrieval and monitored, validated production deployment are pending. Do not remove the release lock to get around this.
