# MomSafe — dataset intake audit
**25 December 2026 (IST) | Status: received and inspected, not approved for clinical ingestion**

## Executive result
All datasets visible in the earlier Windows folder screenshot have now been received as uploaded files. There are 12 uploaded dataset/document files and 9 distinct byte-level files (8 distinct datasets/reference documents and 1 competition template). No source was edited, deleted, indexed, trained on or copied into the product. Prior fictional-data tests remain unchanged.

## What was checked
- Read the archive members without unpacking to disk. All four ZIPs passed CRC integrity checks. The gzip/TAR containing the three EmpatheticDialogues splits was read completely.
- Parsed every data record in CSV and JSON archives, including all three redundant risk copies; gathered aggregate structural counts, not raw personal utterances.
- Read every worksheet of the Excel workbook in read-only mode.
- Opened all six PDFs, checked page counts, attempted embedded text extraction for every page, and inspected title, copyright and contents where readable. Newborn curriculum is entirely image-only; rendered and sampled OCR on pages 1–8. Full OCR and clinical verification of its 230 pages remain to be done.
- Compared SHA-256 digests. Cross-checked likely original publishers and repository pages; not a byte-for-byte comparison with remote publisher originals. No copyright/legal clearance, individual patient identity screening, independent clinical review, or full content validation has been established.

## Dataset disposition

| Dataset | Observed structure | Source, limitations, intended use |
|---|---|---|
| Maternal Health Risk | 1,014 rows, six numeric inputs plus a risk category. 452 distinct complete rows, 562 duplicate rows beyond the first occurrence. 272 high, 336 mid, 406 low. All three ZIPs identical. | Matches UCI dataset description (CC BY 4.0). UCI states observations were collected in Bangladeshi hospitals/clinics; real observations, not fictional. Exclude row-level data from competition/testing under the no-real-patient-data instruction. No predictive risk score in MomSafe. |
| Dataverse MOTHER | 503 intents, 698 patterns, 701 responses, 501 Q&A pairs, one collection form. The three CSVs require semicolon delimiters and CP1252 decoding; JSON structures parse correctly. | Likely MOTHER, Harvard Dataverse DOI 10.7910/DVN/EZLCH3. Published article confirms actual pregnant participants (500), English-only; clinician answers were collected for that research, not approved for Indian deployments. Data licence not established from the archive, and DOI destination was inaccessible to this audit. Hold raw material outside the competition and patient answer corpus. Do not replay answers. |
| EmpatheticDialogues | TAR contains train.csv 76,673 records / 17,844 distinct conversation IDs; valid.csv 12,030 / 2,763; test.csv 10,943 / 2,542. Total 99,646 parsed turn-like records. 32 context labels in each split. | Generic English emotional conversation, not pregnancy clinical guidance. Original project's CC BY-NC 4.0 licence is noncommercial. No licence file in the supplied TAR. 10,968 records do not match the eight-column header exactly: 5 train, 5,717 validation, 5,246 test. Most differences are extra fields, particularly one extra field in evaluation sets; verify upstream format instead of silently dropping fields/rows. Retain original split and evaluate only after licence and privacy review. Do not present as clinical counselling or use in a commercial product without rights clearance. |
| UNICEF Maternal and Newborn Health Coverage, Dec 2023 | 14 sheets. Long sheet: 25,459 nonblank rows including headers/notes. Indicators include ANC visits, delivery, skilled attendance, maternal/newborn postnatal care. Country/region-level aggregate, not individual pregnancy records. | UNICEF's current published dataset page lists CC BY 3.0 IGO; verify exact 2023 release terms. Useful for competition background and population-level research, not individualized instructions, risk predictions or live weather. |
| WHO ANC 2016 (who.pdf) | 172 physical pages; 168 contain embedded text. ISBN 9789241549912. PDF p.4 copyright. | Primary candidate pregnancy guidance. WHO publication page lists later recommendations/updates from 2020–2022; check current updates and applicable Indian guidance before drafting. Source says all rights reserved and gives reproduction/translation permission route. No corpus ingestion or translated reproduction authorized by this audit. |
| WHO perinatal mental health (parent mental.pdf) | 66 pages; 60 with embedded text. ISBN 9789240057142; rights notice p.4. | 2022 WHO service-integration guidance, not a chatbot therapy protocol. CC BY-NC-SA 3.0 IGO as stated in PDF; commercial reuse permission, attribution, adaptation and translation conditions require review. Candidate for clinician-reviewed supportive content only. |
| WHO Thinking Healthy (WHO_MSD_MER_15.1_eng.pdf) | 180 physical pages; 173 with text. WHO/MSD/MER/15.1; 2015 field-trial manual, copyright p.4. | Intended for trained community health workers. All rights reserved in PDF. Not a patient chatbot script, diagnosis or therapy. Consider clinician-selected non-therapy wellbeing content with permission and updated guidance assessment. |
| Indian CEmONC (newborn.pdf) | 230 pages, 0 pages with embedded text; 57 MB. Cover and OCR pages 1–8 identify *Comprehensive Emergency Obstetric and Newborn Care Revised Curriculum 2024*, NHM/MoHFW, Part I. | Clinical training text for healthcare staff. Identified against matching official title/metadata. Use only as clinician reference for escalation and local policy review; never serve provider procedures to patients. OCR entire document, preserve page provenance, check diagrams/tables and rights manually. The Part II and specific patient-facing postnatal sources may be needed if scope extends beyond pregnancy. |
| MediQuest AI Gate 1 template | Two byte-identical 9-page PDF copies. | Competition instructions, not a medical source. Page 2 requires licensed data and excludes real or identifiable patient data. Team should declare AI use and keep synthetic evaluation evidence. |

## Next steps before any knowledge base activation
1. Keep original uploaded files immutable and use one representative of each duplicate group. Save source ID, edition, checksum, permission and source-page mappings.
2. Confirm acceptable reuse terms for the commercial/competition distinction. Obtain clinician and native language approvals rather than assuming any published answer is approved. Include currently applicable official MoHFW/NHM/WHO and ICMR-NIN materials as needed; no specific ICMR-NIN guide has been uploaded yet.
3. Exclude patient-derived rows from competition training/testing. Use team-created synthetic antenatal reports and independently reviewer-authored cases, including six languages, mixed speech, uncertain/negated/typo/ASR danger signs, self-harm, unsupported questions and wrong dates. No private health data in logs or provider queries.
4. OCR image-only clinical material in a controlled environment. Maintain OCR page mapping and review low-confidence passages, images, numerical tables and conflicting editions. Do not treat OCR results as validated clinical guidance.
5. Start retrieval with approved, source-cited excerpts only, not full raw guideline books, research Q&A or generic empathy conversations. Explicit abstention must remain when no approved guidance applies. Fixed emergency messages reviewed in all six languages; no model-generated emergency advice. Retain the existing real-patient release lock.

## Source verification links
- UCI Maternal Health Risk: https://archive.ics.uci.edu/dataset/863/maternal%2Bhealth%2Brisk
- MOTHER published article: https://link.springer.com/article/10.1186/s13104-025-07230-2 ; dataset DOI https://doi.org/10.7910/DVN/EZLCH3
- EmpatheticDialogues repository & licence: https://github.com/facebookresearch/EmpatheticDialogues ; https://github.com/facebookresearch/EmpatheticDialogues/blob/main/LICENSE
- EmpatheticDialogues dataset card: https://huggingface.co/datasets/facebook/empathetic_dialogues
- UNICEF coverage: https://data.unicef.org/resources/dataset/maternal-newborn-health/
- WHO ANC: https://www.who.int/publications/i/item/9789241549912/
- WHO mental health: https://www.who.int/publications/i/item/9789240057142
- WHO Thinking Healthy: https://www.who.int/publications/i/item/WHO-MSD-MER-15.1
- MoHFW/NHM CEmONC Part I: https://nhm.gov.in/images/pdf/programmes/maternal-health/guidelines/Revised_CEmONC_curriculum_2024-Part_1.pdf

## Exact local file integrity manifest

| Uploaded name | Bytes | SHA-256 |
|---|---:|---|
| `Maternal-and-Newborn-Health-Coverage-Database-December-2023(1).xlsx` | 3,049,248 | `8597fefb4b8c608483224450a115e28c5eee5783ee851f35209b18b549fd22b2` |
| `MediQuest_AI_2027_Gate_1_Proposal_Template_v1.0 (1)(1).pdf` | 1,424,771 | `9ee16916a40ed8e26058167217778a883bd75de73cc70733bd291758e3189e21` |
| `MediQuest_AI_2027_Gate_1_Proposal_Template_v1.0.pdf` | 1,424,771 | `9ee16916a40ed8e26058167217778a883bd75de73cc70733bd291758e3189e21` |
| `WHO_MSD_MER_15.1_eng.pdf` | 3,236,371 | `753bc2a0716d3f62525c5c0ccfc361d42f720d8f04372f0d68688adc118bbfa1` |
| `dataverse_files(1).zip` | 496,704 | `09935e4d4118e3ecbe957f456e33267dfffff54697f036344aca1bc14a5fa860` |
| `empatheticdialogues.tar.gz` | 28,022,709 | `56f234d77b7dd1f005fd365bb17769cfe346c3c84295b69bc069c8ccb83be03d` |
| `maternal+health+risk (1)(1).zip` | 3,342 | `84f0de0d647bb217ff7224ff265afadf27eb65c5483baaf1cfcc59abadeb75b1` |
| `maternal+health+risk (2)(1).zip` | 3,342 | `84f0de0d647bb217ff7224ff265afadf27eb65c5483baaf1cfcc59abadeb75b1` |
| `maternal+health+risk(1).zip` | 3,342 | `84f0de0d647bb217ff7224ff265afadf27eb65c5483baaf1cfcc59abadeb75b1` |
| `newborn.pdf` | 57,000,272 | `69cd8832a47cf89d19f383050f3f053c8b83e994ebfd8c1a9b14f58675c5dad7` |
| `parent mental.pdf` | 1,044,275 | `79d2c42e4ace43ee346a2bd9ffcdf2072a4c7391228c0f6d42cb247f885670ca` |
| `who.pdf` | 3,903,602 | `338300b76172d410b91048209305fac53e1166c3be295a18b3f2c0c7c6b54182` |
