# Deployment and release gates
This package is not a clinical service. Development start refuses non-development MOMSAFE_MODE. Local HTTP permits loopback only; never bind it to public interfaces or tunnel to external patients.

## Development with pgvector container (scaffold, not exercised here)
compose.yaml expects Docker and a generated POSTGRES_PASSWORD. Run Docker Compose on a trusted dev host to create a loopback PostgreSQL 17 + pgvector instance. Build the frontend, install Python dependencies, set:
- MOMSAFE_MODE=development
- MOMSAFE_ADMIN_DATABASE_URL: migration owner DSN
- MOMSAFE_APP_DB_PASSWORD: independently generated application database password (16+ characters)
- MOMSAFE_DATABASE_URL: runtime momsafe_app DSN, matching password
- MOMSAFE_ENCRYPTION_KEY and MOMSAFE_HMAC_KEY: distinct 32-byte base64url values, in process secret store.
- MOMSAFE_ENABLE_PGVECTOR=1 for the migration only (requires extension installed/owner privileges).
Run python -m backend.migrate as owner, then python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log as runtime with only its own secrets. No production deployment has been performed. Clinical source tables are inaccessible to the app role, even if rows exist. No approved source rows should exist until review. Only the nonclinical app-help catalog is served. See RETRIEVAL-ENGINEERING.md for phase 2 evaluation and outstanding clinical pipeline gates.

## Gates before any consideration of real users
- [ ] Competition data restrictions, authorization and ethics/consent requirements resolved separately from real-world future use.
- [ ] Clinical safety owner signs fixed emergency escalation and scope in each language, rules, medical source version/expiry, translation and self-harm workflow. Verify emergency numbers and direct dial behavior without dispatching test calls. Review unanswered/negated/code-switch/ASR errors.
- [ ] Six native-language reviewers sign safety text and interface; verify accessibility including WCAG 2.2 AA with audit, keyboard, screen reader, reduced motion, contrast and actual device usability; no claim of conformance.
- [ ] Licensed data/provider terms, no unauthorized health-data transfer, clinically reviewed approved corpus. Validate citations and abstention, holdout test targets from proposal.
- [ ] Independent security test: threat model; least-privilege RBAC, staff and patient auth, verified SMS OTP, age/guardian process, abuse/rate and session lifecycle; CSRF, XSS, content-security policy, strict size limits, sandbox OCR against malicious input; rate-limit/PDF parser DoS, dependency and secrets scanning.
- [ ] Review RLS scope beyond vault, session and consent expiry cleanup, backup deletion and restore drill; KMS/envelope key rotation, encrypted database/volumes/backups, TLS between all services, secure cookies, narrow firewalls/private networking. Separate migration/runtime privileges.
- [ ] Review actual DPDP Act and Rules with qualified counsel: notices, valid consent/withdrawal, data minimization, processor contracts, rights and grievance contact, retention/deletion, children's verifiable guardian consent, incident handling and required notifications. Legal review must verify applicable implementation dates and other healthcare requirements. See official resources https://www.meity.gov.in/ and https://www.indiacode.nic.in/ . This is engineering guidance, not legal certification.
- [ ] Real provider contracts and no unnecessary patient/health data transfer. Provider availability, failure handling, alerting, on-call ownership, observability that omits health data, operational recovery/rollback, incident runbook and change control.
- [ ] Authorized independent release decision recorded for exact version, measured tests and reviewers. No evidence is fabricated, no clinical access enabled.

## Review sign-off record template
Version / date / feature or source / source title, page and checksum / language / clinician identity and scope / native reviewer identity / review decision and comments / holdout test evidence / expiry or re-review date / release approver. Each of six translations stays unverified until completed. Store signed review in a restricted release record, not patient logs.
