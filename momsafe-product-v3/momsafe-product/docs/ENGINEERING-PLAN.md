# MomSafe product engineering — phases and boundaries

## Phase 3 status
Conflict-aware PDF extraction with mixed-page OCR, calendar export and reminder management, local-only speech API and an opt-in demo weather provider adapter added. No clinical source or real patient data integrated; actual voice and external weather access await provider/device validation. See PHASE3-INTEGRATIONS.md.

## Phase 2 status
The new bounded retrieval layer is implemented and tested for nonclinical product help, deterministic personal-record queries, and explicit lexical clarification. The clinical tables are inaccessible to the app role. See RETRIEVAL-ENGINEERING.md for current flow, source catalog and evaluation.

## Requirements audit
The team's submitted proposal, especially pages 3–6, focuses on extracting values from antenatal reports with units/page references, allowing the woman to correct them before use, retrieving grounded answers with source citations, rules-first danger-sign escalation, multilingual accessible flows, offline emergency access and a printable visit summary. The latest product brief adds consent-first staged registration, authenticated persistent tracking, appointments/reminders, wellbeing, weather/AQI, voice, privacy and a PWA. The original Windows data folder was not initially accessible; dataset uploads subsequently received are documented in DATASET-INTAKE-AUDIT.md (current) and DATASET-AUDIT.md (historical).

Conflicts: the clinical boundary forbids diagnosing, prescription, altering medication, declaring safety or fetal-sex disclosure. Therefore a maternal-risk dataset must not drive patient triage/risk labels. The most recent request mentions real-time patient data, but the safety brief and official competition template limit development/competition to synthetic data. Production operation is explicitly locked. Early adult attestation was added to avoid collecting children's mobile details; under-18 consent verification is a separate release requirement, not simulated as valid.

## Architecture/data flow
Next.js responsive static export/PWA -> same-origin FastAPI API -> PostgreSQL 17.
* Auth: pre-auth draft cookie -> versioned consent and adult gate -> development-only OTP -> opaque HTTP-only SameSite session. Hashed/HMAC lookup identifiers. Per-account authorization; non-owner app DB role + enforced RLS for patient vault.
* Patient data: app-layer authenticated AES-GCM encryption; user-specific AAD; separate HMAC secret. No health request body logging. API responses no-store; PWA caches static assets and offline emergency shell, not patient API responses. Local development HTTP on 127.0.0.1 only, not production transport.
* Chat: input -> deterministic rule screening across six language phrase lists -> fixed unverified draft escalation OR language-scoped indexed nonclinical exact alias -> guide citation or typed record lookup; otherwise bounded lexical clarification or abstention. No runtime access to clinical tables. No external LLM or vendor transfer. pgvector extension migration scaffold only. No approved answer rows in the current database.
* Report upload: restricted, clearly labelled fictional PDF with bounded size/pages -> PDF text extraction or Tesseract English OCR -> field candidates and provenance -> user review/correction -> encrypted confirmed values -> visit summary. No medical interpretation.
* Tracking: deterministic date math with doctor's due date precedence -> user-entered check-ins and reminders -> encrypted timeline.
* Weather: enabled preference plus explicit public demo city; narrow adapter, cache, validation and denial/error paths. License/key/live response unverified; GPS remains off.
* Emergency: fixed draft copy, 108 display, saved fictional contacts. No auto-dial or contact dispatch in development.

## Data model
- accounts: UUID, keyed mobile digest, constrained role, created timestamp.
- auth_sessions: keyed token digest, user FK, expiry.
- onboarding_drafts: opaque encrypted payload, versioned consent, expiry; OTP challenge digest/timing/attempts.
- patient_vault: user FK, encrypted JSON profile and tracker records; RLS, revision and timestamp; application transaction sets account context. Includes contact and permission, location preference/manual address, about, pregnancy dates, health and care team, check-ins, reminders, confirmed/extracted report fields, chat history.
- rate_buckets: purpose-limited counters, primarily pseudonymous key. Retention/cleanup automation pending.
- help_intents/help_aliases: versioned nonclinical product questions/replies and exact/GIN trigram alias indexes, runtime read-only.
- approved_documents (owner-only, not queried by app): source title, URL, version, licence, SHA256, review and status.
- approved_passages (owner-only, not queried by app): document FK, page, language, approved question/answer, independent clinician and language reviewers, review date and status; optional embedding column via pgvector migration.

A future normalized clinical schema must support item-level permissions, retention and audit. Current development vault deliberately isolates private records without inventing medical meaning. Staff/clinician/admin login and access workflows are not delivered.

## Screen map
Launch -> Language -> Consent + adult check -> test OTP -> trusted contact -> address preference/manual -> about -> pregnancy -> health/care team -> review/edit -> actual save -> Today. Authenticated back navigation, persisted groups, error/retry. Guardian screen blocks. Today -> check-in, reminders, timeline, quiet moment; Talk -> text, language change, editable fictional transcript; Help (also available from header) -> 108, saved fictional contact/hospital; Reports -> file, extracted page/unit, confirmation, visit summary; Settings -> profile edits, language, sign out, export/delete. Mobile navigation anchors Today/Talk/Help, remaining screens via menu. No assurance of complete translations or accessibility certification.

## Phases
1. Real DB, API, release lock, authentication, consent and validation, date math, authorization/tests (tested).
2. Responsive Next.js navigation and data flows, local UI fonts, custom illustration, static PWA, browser tests in all six languages and mobile (tested within documented scope).
3. Phase 2 retrieval increment: source hashes and page inventory, local app-guide citation, personal-record handlers and test suite (tested; medical source use blocked). Next: source licence/provenance; approved source pack, independent 6-language rule review; licensed weather, verified OTP and notification provider; reviewed voice ASR/TTS; vector retrieval and holdout evaluations (pending).
4. Guardian verification, accessibility audit with users, independent clinical/translation approval, production infrastructure/security/privacy review, backup/restore and incident readiness; legal review of DPDP Act/Rules and applicable healthcare regulations. Only after independent approvals and competition restrictions allow, consider consented live pilot under appropriate governance.
