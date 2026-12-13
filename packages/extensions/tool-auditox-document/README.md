# AuditOx Document Tools

`@deepseek-ai/dsh-tool-auditox-document` exposes local document extraction through DSH tools.

## `auditox_document_extract`

Profiles: `auto`, `bank_statement`, `contract`, `invoice`, `receipt`, `generic`.

Each extraction writes `document.json`, `summary.json`, `lines.json`, `document.md`, `review.md`, and raw OCR artifacts under `$DSH_HOME/auditox/documents/<DOC-ID>/`. The model receives only a bounded summary with checks, review status, and artifact paths.

The `bank_statement` profile supports CSV/TSV, XLSX/XLSM, text or scanned PDF, and common image formats. It validates running balances, opening-to-closing movement, dates, duplicates, and unparsed rows.

Contract, invoice, and receipt extraction reuse the local `doc-ocr-extract` engine and wrap results in the unified `auditox.document.v1` envelope.

## Human review

`auditox_document_review` records corrections without mutating the raw extraction. It writes `reviewed.json`, `review.json`, and append-only `revisions.jsonl`. Bank statement corrections rerun balance continuity and opening-to-closing checks.

Configuration uses `AUDITOX_DOCUMENT_PYTHON`, `AUDITOX_SKILL_LIBRARY`, and `AUDITOX_DOCUMENT_OUTPUT` when discovery from the workspace is not appropriate.

The worker is stateless. It does not own agent sessions, call a model, or mutate uncertain values.