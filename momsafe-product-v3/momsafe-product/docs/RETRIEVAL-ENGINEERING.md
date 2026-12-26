# Phase 2 — accurate, bounded retrieval (2.0-dev)

## How an answer is produced

1. Authenticate and load only the requesting fictional account's encrypted vault.
2. Run deterministic danger/self-harm screening first, independently of selected language. Fixed text is still an unverified draft. Never ask a model to write or soften it.
3. Normalize only case, Unicode and whitespace plus terminal punctuation. Keep word order, internal punctuation, negation and numbers. Look for exact indexed aliases by language.
4. For product instructions, present the exact configured reply and versioned page-level citation to the bundled nonmedical MomSafe app guide. For personal record questions, execute typed deterministic handlers (recorded pregnancy date and doctor's override, next incomplete future appointment, report counts). Return provenance and explicit missing-data states.
5. When there is no exact match, use GIN-indexed overlapping Unicode character trigrams and Dice similarity. Rank the top eight candidate aliases; retain at most two distinct questions with similarity ≥ 0.60. Only invite explicit confirmation. Never execute an inferred medical or personal-data query.
6. If there is no sufficiently similar product question, or a blocked boundary term or unsupported question, abstain and refer to the doctor. A medical question never has access to the unreviewed PDF corpus.

The threshold is a lexical similarity engineering heuristic, not a probability of correctness or health risk. No external LLM, embeddings, AI provider transfer, vector retrieval, diagnosis, or clinical recommendations are used. This deliberate bounded engine is not an approved clinical RAG system. It will not answer arbitrary paraphrases, reliably understand mixed-language queries, or replace clinician judgment. A confirmation click sends the exact canonical question, which is screened again. Translations are drafts.

## Corpus and data governance

- 7 product topics × 6 languages = 42 nonclinical localized intents, with 104 explicit aliases. The guide contains four English pages generated from actual application steps. Changes to guide content require coordinated alias/guide/version updates and regression tests.
- Clinical source catalog: 4 supplied official PDFs, 648 physical pages (401 with embedded text, 247 without). File SHA-256, edition, physical pages, extraction state and page text hashes recorded; no clinical answer text or patient records copied into this build. Catalog entries are pending rights/clinical/language review. Runtime DB role has no access to the clinical tables, even if a row is marked approved.
- The uploaded datasets were separately inventoried in DATASET-INTAKE-AUDIT.md. No real participant data, demographic risk model, EmpatheticDialogues text or statistical population dataset is used for individualized answers. The raw data is not distributed.
- Full OCR of the image-only clinical PDF remains incomplete. For authorized private source review only: place the four original PDFs in a local directory matching the catalog filenames (exact SHA-256); run `python tools/inspect_sources.py /path/to/pdfs --inventory docs/clinical-page-inventory.json`. Optionally append `--stage-source MOHFW-CEMONC-2024-P1 --pages 1,2 --authorized-private-review --ocr` for an authorized private local extraction of selected pages (max 20 per run). The candidate outputs are unverified and remain in .local/review; do not distribute or ingest them. This command does not write to the answer database. Stage only if rights and authorization permit. The current package does not contain the clinical PDFs.

## Performance and evaluation

See retrieval-benchmark.json for the most recent recorded regression and phase2-full-test-results.txt for the historical phase 2 run. Benchmark includes 254 self-authored fictional cases (208 catalog aliases/format variations; 46 novel routing cases), testing exact, typo clarification, out-of-scope abstention, personal data, and escalation. The historical phase 2 run passed 254/254, with 0 incorrect direct answers, p50 0.317 ms and p95 1.221 ms. All 17 backend tests, six desktop language journeys and the mobile retrieval journey passed. It measures local direct database-backed function latency on a small catalog, not whole-request latency, throughput, model accuracy, independent recall, or medical efficacy. retrieval-index-plan.txt verifies B-tree alias and GIN gram index eligibility with sequential scans disabled in a tiny database. Planner may prefer sequential scans at small scale.

Run `node infra/test-db.mjs` for the isolated PostgreSQL suite. Add `--browser` after installing Playwright Chromium to test the UI. The tests cover source PDF page match, source access isolation, cross-account record lookup, no-data behavior, clarification confirmation, rules first, OCR on fictional pages, and browser behavior. Independent clinician evaluation, held-out paraphrase and mixed speech sets, larger corpus stress tests and production load tests are next.

## Next release increment

1. Obtain rights clearance and clinician-approved source pack with exact quote or permissible paraphrase, page, version, dates/expiry, review signatures and independently approved translated answers. Use only applicable patient-oriented guidance, not clinician procedural training.
2. Build offline review ingestion with validated source/page hashes, reviewed passage IDs, language, review status, version, expiry, and auditable promotion. Design an independent clinical retrieval gate and fail-closed review policy. Retain the current runtime lock.
3. Run PostgreSQL + pgvector on an extension-enabled dev host. Compare sparse retrieval vs multilingual embeddings/hybrid reranking with an independently prepared, synthetic holdout set; assess recall, source entailment, false confident answers, unsupported questions, code switches and adversarial inputs. Only after approval and evaluation decide whether an external model is warranted. Do not provide clinical guidance from similarity alone.
4. Independent six-language native and clinician review of danger signs and escalation, safety/security/privacy review, licensed providers, competition restrictions and authorized release. Keep use fictional-only until all gates pass.
