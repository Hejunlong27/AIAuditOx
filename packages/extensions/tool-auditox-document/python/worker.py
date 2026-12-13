#!/usr/bin/env python3
"""Local deterministic document extraction worker for the AuditOx DSH plugin."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from auditox_document import extract_bank_statement, extract_receipt, validate_statement

VERSION = "1.0.0"
PROFILE_VERSION = "1.0.0"
SUPPORTED_PROFILES = {"auto", "bank_statement", "contract", "invoice", "receipt", "generic"}
TABULAR_EXTENSIONS = {".csv", ".tsv", ".xlsx", ".xlsm"}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp"}
TYPE_MAP = {
    "bank_statement": "generic",
    "contract": "contract",
    "invoice": "invoice",
    "receipt": "receipt",
    "generic": "generic",
    "auto": "auto",
}
LEGACY_TYPE_MAP = {"vat_invoice": "invoice", "statement": "bank_statement"}


class WorkerError(RuntimeError):
    """The extraction request cannot be completed safely."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, default=str), encoding="utf-8")


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def ensure_skill_library(path: str | None) -> Path | None:
    if path:
        root = Path(path).resolve()
        if (root / "doc-ocr-extract" / "SKILL.md").is_file():
            return root
        raise WorkerError(f"skill-library does not contain doc-ocr-extract: {root}")
    return None


def run_legacy_ocr(
    path: Path,
    *,
    profile: str,
    skill_library: Path | None,
    raw_dir: Path,
    device: str,
    dpi: int,
    timeout: int,
) -> dict[str, Any]:
    if skill_library is None:
        raise WorkerError("skill-library path is required for PDF/image extraction")
    script = skill_library / "doc-ocr-extract" / "scripts" / "run_ocr.py"
    if not script.is_file():
        raise WorkerError(f"OCR entry point not found: {script}")
    raw_dir.mkdir(parents=True, exist_ok=True)
    command = [
        sys.executable,
        str(script),
        str(path),
        "-o",
        str(raw_dir),
        "--type",
        TYPE_MAP[profile],
        "--device",
        device,
        "--dpi",
        str(dpi),
        "--quiet",
    ]
    try:
        process = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise WorkerError(f"OCR extraction timed out after {timeout}s") from exc
    if process.returncode != 0:
        detail = (process.stderr or process.stdout or "OCR failed").strip()
        raise WorkerError(detail[-4000:])
    json_path = raw_dir / f"{path.stem}.json"
    lines_path = raw_dir / f"{path.stem}.lines.json"
    if not json_path.is_file() or not lines_path.is_file():
        index_path = raw_dir / "_index.json"
        if index_path.is_file():
            index = read_json(index_path)
            failures: list[str] = []
            for item in index.get("documents") or []:
                if str(item.get("type")) == "error":
                    error = (item.get("summary") or {}).get("error")
                    failures.append(str(error or "OCR failed"))
            if failures:
                raise WorkerError(failures[-1])
        raise WorkerError("OCR completed without expected JSON artifacts")
    result = read_json(json_path)
    result["_lines"] = read_json(lines_path)
    return result


def grid_from_rows(rows: list[list[Any]], *, page: int, source: str) -> dict[str, Any]:
    return {"page": page, "source": source, "rows": rows}


def read_csv_grids(path: Path) -> list[dict[str, Any]]:
    raw = path.read_bytes()
    text: str | None = None
    for encoding in ("utf-8-sig", "gb18030", "utf-8"):
        try:
            text = raw.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise WorkerError("CSV encoding is not UTF-8 or GB18030")
    delimiter = "\t" if path.suffix.lower() == ".tsv" else ","
    try:
        dialect = csv.Sniffer().sniff(text[:8192], delimiters=",\t;|")
        delimiter = dialect.delimiter
    except csv.Error:
        pass
    rows = [list(row) for row in csv.reader(text.splitlines(), delimiter=delimiter)]
    return [grid_from_rows(rows, page=1, source="csv")]


def read_xlsx_grids(path: Path) -> list[dict[str, Any]]:
    try:
        from openpyxl import load_workbook
    except ImportError as exc:
        raise WorkerError("openpyxl is required for XLSX extraction") from exc
    workbook = load_workbook(path, read_only=True, data_only=True)
    grids: list[dict[str, Any]] = []
    try:
        for index, sheet in enumerate(workbook.worksheets, start=1):
            rows = [list(row) for row in sheet.iter_rows(values_only=True)]
            if rows:
                grids.append(grid_from_rows(rows, page=index, source="xlsx"))
    finally:
        workbook.close()
    return grids


def read_pdf_table_grids(path: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    try:
        import pymupdf as fitz
    except ImportError:
        try:
            import fitz  # type: ignore[no-redef]
        except ImportError as exc:
            raise WorkerError("PyMuPDF is required for PDF extraction") from exc
    document = fitz.open(str(path))
    grids: list[dict[str, Any]] = []
    lines: list[dict[str, Any]] = []
    try:
        for page_index, page in enumerate(document, start=1):
            page_dict = page.get_text("dict")
            for block in page_dict.get("blocks") or []:
                for line in block.get("lines") or []:
                    text = "".join(str(span.get("text", "")) for span in line.get("spans") or []).strip()
                    if not text:
                        continue
                    lines.append({
                        "text": text,
                        "page": page_index,
                        "bbox": [float(value) for value in line.get("bbox") or (0, 0, 0, 0)],
                        "score": 1.0,
                    })
            try:
                finder = page.find_tables()
                tables = list(getattr(finder, "tables", []))
            except Exception:
                tables = []
            for table in tables:
                try:
                    rows = table.extract()
                except Exception:
                    continue
                if not rows:
                    continue
                normalized_rows = [
                    [None if value is None else str(value).strip() for value in row]
                    for row in rows
                ]
                grids.append({"page": page_index, "source": "pdf_table", "rows": normalized_rows})
        return grids, lines, len(document)
    finally:
        document.close()
def flatten_lines_from_grids(grids: list[dict[str, Any]]) -> list[dict[str, Any]]:
    lines: list[dict[str, Any]] = []
    for grid in grids:
        page = int(grid.get("page") or 1)
        for row in grid.get("rows") or []:
            for cell in row:
                if isinstance(cell, dict):
                    text = str(cell.get("text", "")).strip()
                    bbox = cell.get("bbox")
                    score = cell.get("score", 1.0)
                else:
                    text = str(cell or "").strip()
                    bbox = None
                    score = 1.0
                if text:
                    lines.append({"text": text, "page": page, "bbox": bbox, "score": score})
    return lines


def review_from_legacy(result: dict[str, Any]) -> dict[str, Any]:
    flags = [str(flag) for flag in result.get("flags", [])]
    grade = str(result.get("grade") or "B")
    status = "abnormal" if grade == "C" else ("review" if flags else "clean")
    return {
        "status": status,
        "items": [{"code": flag, "severity": "review"} for flag in flags],
    }


def wrap_invoice(result: dict[str, Any]) -> dict[str, Any]:
    detail = result.get("detail") or {}
    return {
        "schema": "auditox.invoice.v1",
        "fields": detail.get("fields") or {},
        "tables": {"items": detail.get("items") or []},
        "checks": detail.get("checks") or {},
        "review": review_from_legacy(result),
    }


def wrap_contract(result: dict[str, Any]) -> dict[str, Any]:
    detail = result.get("detail") or {}
    fields = {
        "meta": detail.get("meta") or {},
        "parties": detail.get("parties") or [],
        "key_terms": detail.get("key_terms") or {},
        "signatures": detail.get("signatures") or {},
    }
    checks = {
        "clause_split": detail.get("clause_split"),
        "amount_cn_agrees": (detail.get("key_terms") or {}).get("amount_cn_agrees"),
    }
    return {
        "schema": "auditox.contract.v1",
        "fields": fields,
        "tables": {"clauses": detail.get("clauses") or []},
        "checks": checks,
        "review": review_from_legacy(result),
    }


def generic_profile(lines: list[dict[str, Any]], text: str) -> dict[str, Any]:
    return {
        "schema": "auditox.generic.v1",
        "fields": {},
        "tables": {},
        "checks": {"line_count": {"ok": len(lines) > 0, "value": len(lines)}},
        "review": {
            "status": "review" if not lines else "clean",
            "items": [] if lines else [{"code": "no_text_detected", "severity": "review"}],
        },
        "content": text,
    }


def extract_bank_document(
    path: Path,
    *,
    skill_library: Path | None,
    raw_dir: Path,
    device: str,
    dpi: int,
    timeout: int,
) -> tuple[dict[str, Any], list[dict[str, Any]], str, float, int, str]:
    suffix = path.suffix.lower()
    if suffix in {".csv", ".tsv"}:
        grids = read_csv_grids(path)
        lines = flatten_lines_from_grids(grids)
        parsed = bank_profile_with_source(grids, lines, source="csv")
        confidence = 0.95 if parsed.get("rows") else 0.55
        return parsed, lines, "csv", confidence, 1, "csv"
    if suffix in TABULAR_EXTENSIONS:
        grids = read_xlsx_grids(path)
        lines = flatten_lines_from_grids(grids)
        parsed = bank_profile_with_source(grids, lines, source="xlsx")
        confidence = 0.95 if parsed.get("rows") else 0.55
        return parsed, lines, "xlsx", confidence, len(grids), "openpyxl"
    if suffix == ".pdf":
        grids, table_lines, pages = read_pdf_table_grids(path)
        if grids:
            parsed = bank_profile_with_source(grids, table_lines, source="pdf_table")
            if parsed.get("rows"):
                confidence = 0.96
                return parsed, table_lines, "pdf", confidence, pages, "pymupdf_table"
        legacy = run_legacy_ocr(
            path,
            profile="bank_statement",
            skill_library=skill_library,
            raw_dir=raw_dir,
            device=device,
            dpi=dpi,
            timeout=timeout,
        )
        lines = legacy.get("_lines") or []
        parsed = bank_profile_with_source(None, lines, source="ocr")
        confidence = float(legacy.get("type_confidence") or 0.8)
        return parsed, lines, "pdf", confidence, int(legacy.get("pages") or pages), str(legacy.get("engine") or "ocr")
    if suffix in IMAGE_EXTENSIONS:
        legacy = run_legacy_ocr(
            path,
            profile="bank_statement",
            skill_library=skill_library,
            raw_dir=raw_dir,
            device=device,
            dpi=dpi,
            timeout=timeout,
        )
        lines = legacy.get("_lines") or []
        parsed = bank_profile_with_source(None, lines, source="ocr")
        confidence = float(legacy.get("type_confidence") or 0.8)
        return parsed, lines, "image", confidence, int(legacy.get("pages") or 1), str(legacy.get("engine") or "ocr")
    raise WorkerError(f"unsupported bank statement input: {suffix or path.name}")


def bank_profile_with_source(grids: list[dict[str, Any]] | None, lines: list[dict[str, Any]], *, source: str) -> dict[str, Any]:
    return extract_bank_statement(grids, lines, source=source)
def extract_other_document(
    path: Path,
    *,
    profile: str,
    skill_library: Path | None,
    raw_dir: Path,
    device: str,
    dpi: int,
    timeout: int,
) -> tuple[dict[str, Any], list[dict[str, Any]], str, float, int, str]:
    legacy = run_legacy_ocr(
        path,
        profile=profile,
        skill_library=skill_library,
        raw_dir=raw_dir,
        device=device,
        dpi=dpi,
        timeout=timeout,
    )
    lines = legacy.get("_lines") or []
    detected = LEGACY_TYPE_MAP.get(str(legacy.get("type") or ""), str(legacy.get("type") or "generic"))
    actual = detected if profile == "auto" else profile
    if actual == "bank_statement":
        parsed = bank_profile_with_source(None, lines, source="ocr")
    elif actual == "invoice":
        parsed = wrap_invoice(legacy)
    elif actual == "contract":
        parsed = wrap_contract(legacy)
    elif actual == "receipt":
        parsed = extract_receipt(lines)
    else:
        actual = "generic"
        markdown = ""
        md_path = legacy.get("md_path")
        if isinstance(md_path, str):
            candidate = Path(md_path)
            if candidate.is_file():
                markdown = candidate.read_text(encoding="utf-8", errors="replace")
        parsed = generic_profile(lines, markdown or "\n".join(str(line.get("text", "")) for line in lines))
    confidence = float(legacy.get("type_confidence") or 0.7)
    return parsed, lines, "pdf" if path.suffix.lower() == ".pdf" else "image", confidence, int(legacy.get("pages") or 1), str(legacy.get("engine") or "ocr")


def value_of(fields: dict[str, Any], name: str) -> Any:
    field = fields.get(name)
    return field.get("value") if isinstance(field, dict) else None


def summarize_profile(document_type: str, profile: dict[str, Any]) -> dict[str, Any]:
    fields = profile.get("fields") or {}
    checks = profile.get("checks") or {}
    if document_type == "bank_statement":
        rows = profile.get("rows") or []
        summary_balance = checks.get("summary_balance") or {}
        return {
            "bank_name": value_of(fields, "bank_name"),
            "account_name": value_of(fields, "account_name"),
            "account_no": value_of(fields, "account_no"),
            "period_start": value_of(fields, "period_start"),
            "period_end": value_of(fields, "period_end"),
            "opening_balance": value_of(fields, "opening_balance"),
            "closing_balance": value_of(fields, "closing_balance"),
            "row_count": len(rows),
            "debit_total": summary_balance.get("debit_total"),
            "credit_total": summary_balance.get("credit_total"),
            "balance_chain_ok": (checks.get("balance_chain") or {}).get("ok"),
            "summary_balance_ok": summary_balance.get("ok"),
        }
    if document_type == "invoice":
        return {
            "invoice_no": value_of(fields, "invoice_no"),
            "invoice_date": value_of(fields, "invoice_date"),
            "seller": value_of(fields, "seller_name"),
            "buyer": value_of(fields, "buyer_name"),
            "total_amount": value_of(fields, "total_amount"),
            "item_count": len((profile.get("tables") or {}).get("items") or []),
        }
    if document_type == "contract":
        meta = fields.get("meta") or {}
        key_terms = fields.get("key_terms") or {}
        return {
            "title": meta.get("title"),
            "contract_no": meta.get("contract_no"),
            "sign_date": meta.get("sign_date"),
            "contract_amount": key_terms.get("contract_amount"),
            "party_count": len(fields.get("parties") or []),
            "clause_count": len((profile.get("tables") or {}).get("clauses") or []),
        }
    if document_type == "receipt":
        return {
            "amount": value_of(fields, "amount"),
            "date": value_of(fields, "date"),
            "reference": value_of(fields, "reference"),
            "payer": value_of(fields, "payer"),
            "payee": value_of(fields, "payee"),
        }
    return {"line_count": (checks.get("line_count") or {}).get("value")}


def render_bank_markdown(document: dict[str, Any], profile: dict[str, Any]) -> str:
    fields = profile.get("fields") or {}
    rows = profile.get("rows") or []
    lines = [
        "# 银行流水识别结果",
        "",
        f"- 文件：{document['filename']}",
        f"- SHA-256：{document['sha256']}",
        f"- 账户名称：{value_of(fields, 'account_name') or '待复核'}",
        f"- 银行账号：{value_of(fields, 'account_no') or '待复核'}",
        f"- 对账期间：{value_of(fields, 'period_start') or '待复核'} 至 {value_of(fields, 'period_end') or '待复核'}",
        f"- 期初余额：{value_of(fields, 'opening_balance')}",
        f"- 期末余额：{value_of(fields, 'closing_balance')}",
        f"- 复核状态：{(profile.get('review') or {}).get('status')}",
        "",
        "| 日期 | 摘要 | 对方户名 | 借方 | 贷方 | 余额 | 流水号 | 页码 |",
        "| --- | --- | --- | ---: | ---: | ---: | --- | ---: |",
    ]
    for row in rows:
        lines.append(
            "| {date} | {summary} | {party} | {debit} | {credit} | {balance} | {reference} | {page} |".format(
                date=row.get("transaction_date") or "",
                summary=str(row.get("summary") or "").replace("|", "\\|"),
                party=str(row.get("counterparty_name") or "").replace("|", "\\|"),
                debit="" if row.get("debit") is None else f"{row['debit']:.2f}",
                credit="" if row.get("credit") is None else f"{row['credit']:.2f}",
                balance="" if row.get("balance") is None else f"{row['balance']:.2f}",
                reference=row.get("reference") or "",
                page=row.get("page") or "",
            )
        )
    return "\n".join(lines) + "\n"


def render_generic_markdown(document: dict[str, Any], document_type: str, profile: dict[str, Any]) -> str:
    summary = summarize_profile(document_type, profile)
    lines = [
        f"# {document_type} 识别结果",
        "",
        f"- 文件：{document['filename']}",
        f"- SHA-256：{document['sha256']}",
        f"- 复核状态：{(profile.get('review') or {}).get('status')}",
        "",
        "```json",
        json.dumps(summary, ensure_ascii=False, indent=2, default=str),
        "```",
    ]
    return "\n".join(lines) + "\n"


def render_review_markdown(document: dict[str, Any], profile: dict[str, Any]) -> str:
    review = profile.get("review") or {}
    items = review.get("items") or []
    lines = [
        "# 文档识别复核清单",
        "",
        f"- 文件：{document['filename']}",
        f"- 状态：{review.get('status')}",
        f"- SHA-256：{document['sha256']}",
        "",
    ]
    if not items:
        lines.append("无需复核项。")
    else:
        for item in items:
            code = item.get("code") if isinstance(item, dict) else str(item)
            lines.append(f"- {code}: {json.dumps(item, ensure_ascii=False, default=str)}")
    return "\n".join(lines) + "\n"
def extract_document(args: argparse.Namespace) -> dict[str, Any]:
    path = Path(args.path).expanduser().resolve()
    if not path.is_file():
        raise WorkerError(f"input file not found: {path}")
    if args.profile not in SUPPORTED_PROFILES:
        raise WorkerError(f"unsupported profile: {args.profile}")
    suffix = path.suffix.lower()
    supported = TABULAR_EXTENSIONS | IMAGE_EXTENSIONS | {".pdf"}
    if suffix not in supported:
        raise WorkerError(f"unsupported input type: {suffix or path.name}")
    skill_library = ensure_skill_library(args.skill_library)
    output_root = Path(args.output_root).expanduser().resolve()
    digest = sha256_file(path)
    document_id = f"DOC-{digest[:16].upper()}"
    document_dir = output_root / document_id
    raw_dir = document_dir / "raw"
    document_dir.mkdir(parents=True, exist_ok=True)
    started = time.time()
    profile_name = args.profile
    if suffix in TABULAR_EXTENSIONS and profile_name in {"auto", "bank_statement"}:
        grids = read_csv_grids(path) if suffix in {".csv", ".tsv"} else read_xlsx_grids(path)
        lines = flatten_lines_from_grids(grids)
        parsed = bank_profile_with_source(grids, lines, source="csv" if suffix in {".csv", ".tsv"} else "xlsx")
        if parsed.get("rows") or profile_name == "bank_statement":
            document_type = "bank_statement"
            confidence = 0.95 if parsed.get("rows") else 0.55
        else:
            document_type = "generic"
            parsed = generic_profile(lines, "\n".join(str(line.get("text", "")) for line in lines))
            confidence = 0.5
        source_kind = "csv" if suffix in {".csv", ".tsv"} else "xlsx"
        pages = 1 if suffix in {".csv", ".tsv"} else len(grids)
        engine = "csv" if suffix in {".csv", ".tsv"} else "openpyxl"
    elif suffix in {".pdf"} | IMAGE_EXTENSIONS and profile_name in {"auto", "bank_statement"}:
        if suffix == ".pdf":
            grids, table_lines, pages = read_pdf_table_grids(path)
            if grids:
                parsed = bank_profile_with_source(grids, table_lines, source="pdf_table")
                if parsed.get("rows") or profile_name == "bank_statement" and grids:
                    document_type = "bank_statement"
                    lines = table_lines
                    confidence = 0.96 if parsed.get("rows") else 0.6
                    source_kind = "pdf"
                    engine = "pymupdf_table"
                else:
                    parsed = None
            else:
                parsed = None
        else:
            parsed = None
            pages = 1
        if parsed is None:
            if profile_name == "auto":
                parsed, lines, source_kind, confidence, pages, engine = extract_other_document(
                    path,
                    profile="auto",
                    skill_library=skill_library,
                    raw_dir=raw_dir,
                    device=args.device,
                    dpi=args.dpi,
                    timeout=args.timeout,
                )
                document_type = "bank_statement" if parsed.get("schema") == "auditox.bank_statement.v1" else (
                    "invoice" if parsed.get("schema") == "auditox.invoice.v1" else (
                        "contract" if parsed.get("schema") == "auditox.contract.v1" else (
                            "receipt" if parsed.get("schema") == "auditox.receipt.v1" else "generic"
                        )
                    )
                )
            else:
                parsed, lines, source_kind, confidence, pages, engine = extract_bank_document(
                    path,
                    skill_library=skill_library,
                    raw_dir=raw_dir,
                    device=args.device,
                    dpi=args.dpi,
                    timeout=args.timeout,
                )
                document_type = "bank_statement"
    else:
        parsed, lines, source_kind, confidence, pages, engine = extract_other_document(
            path,
            profile=profile_name,
            skill_library=skill_library,
            raw_dir=raw_dir,
            device=args.device,
            dpi=args.dpi,
            timeout=args.timeout,
        )
        document_type = profile_name
    if document_type not in {"bank_statement", "invoice", "contract", "receipt", "generic"}:
        document_type = str((parsed.get("schema") or "").split(".")[1]) if isinstance(parsed.get("schema"), str) else "generic"
    document = {
        "id": document_id,
        "filename": path.name,
        "source_path": str(path),
        "sha256": digest,
        "size_bytes": path.stat().st_size,
        "source_type": source_kind,
        "pages": pages,
        "output_directory": str(document_dir),
    }
    profile_schema = str(parsed.get("schema") or "auditox.generic.v1")
    review = parsed.get("review") or {"status": "review", "items": []}
    elapsed = round(time.time() - started, 3)
    summary = {
        "schema": "auditox.document-extraction-summary.v1",
        "document": document,
        "classification": {
            "type": document_type,
            "confidence": round(confidence, 4),
        },
        "profile_schema": profile_schema,
        "summary": summarize_profile(document_type, parsed),
        "review": review,
        "checks": parsed.get("checks") or {},
        "engine": {
            "extractor": "auditox-document",
            "extractor_version": VERSION,
            "profile_version": PROFILE_VERSION,
            "source_engine": engine,
            "device": args.device,
        },
        "elapsed_sec": elapsed,
    }
    artifacts = {
        "document_json": str(document_dir / "document.json"),
        "summary_json": str(document_dir / "summary.json"),
        "lines_json": str(document_dir / "lines.json"),
        "markdown": str(document_dir / "document.md"),
        "review_markdown": str(document_dir / "review.md"),
    }
    summary["artifacts"] = artifacts
    envelope = {
        "schema": "auditox.document.v1",
        "document": document,
        "classification": summary["classification"],
        "profile_schema": profile_schema,
        "profile": parsed,
        "review": review,
        "engine": summary["engine"],
        "extracted_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    write_json(document_dir / "lines.json", lines)
    if document_type == "bank_statement":
        markdown = render_bank_markdown(document, parsed)
    else:
        markdown = render_generic_markdown(document, document_type, parsed)
    (document_dir / "document.md").write_text(markdown, encoding="utf-8")
    (document_dir / "review.md").write_text(render_review_markdown(document, parsed), encoding="utf-8")
    write_json(document_dir / "document.json", envelope)
    write_json(document_dir / "summary.json", summary)
    return summary


def deep_merge(base: Any, patch: Any) -> Any:
    if isinstance(base, dict) and isinstance(patch, dict):
        result = {key: value for key, value in base.items()}
        for key, value in patch.items():
            result[key] = deep_merge(result.get(key), value)
        return result
    return patch


def apply_bank_review(profile: dict[str, Any], corrections: dict[str, Any], reviewer: str, reviewed_at: str) -> dict[str, Any]:
    reviewed = json.loads(json.dumps(profile, ensure_ascii=False))
    fields = reviewed.setdefault("fields", {})
    field_updates = corrections.get("fields") or {}
    if not isinstance(field_updates, dict):
        raise WorkerError("corrections.fields must be an object")
    for name, value in field_updates.items():
        existing = fields.get(name) if isinstance(fields.get(name), dict) else {}
        field = dict(existing)
        field["value"] = value
        field["source"] = "human_review"
        field["reviewer"] = reviewer
        field["reviewed_at"] = reviewed_at
        fields[name] = field
    rows = reviewed.setdefault("rows", [])
    if not isinstance(rows, list):
        raise WorkerError("profile.rows is not an array")
    by_index = {int(row.get("index")): row for row in rows if isinstance(row, dict) and row.get("index") is not None}
    row_updates = corrections.get("rows") or []
    if not isinstance(row_updates, list):
        raise WorkerError("corrections.rows must be an array")
    for update in row_updates:
        if not isinstance(update, dict) or update.get("index") is None:
            raise WorkerError("each row correction requires index")
        index = int(update["index"])
        if index not in by_index:
            raise WorkerError(f"row correction index not found: {index}")
        patch = update.get("patch") or {}
        if not isinstance(patch, dict):
            raise WorkerError("row correction patch must be an object")
        by_index[index].update(patch)
        by_index[index]["source"] = "human_review"
        by_index[index]["reviewer"] = reviewer
        by_index[index]["reviewed_at"] = reviewed_at
    remove = {int(index) for index in corrections.get("remove_rows") or []}
    if remove:
        rows = [row for row in rows if int(row.get("index", -1)) not in remove]
    additions = corrections.get("add_rows") or []
    if not isinstance(additions, list):
        raise WorkerError("corrections.add_rows must be an array")
    next_index = max((int(row.get("index", 0)) for row in rows), default=0) + 1
    for addition in additions:
        if not isinstance(addition, dict):
            raise WorkerError("each added row must be an object")
        row = dict(addition)
        row["index"] = int(row.get("index") or next_index)
        next_index = max(next_index + 1, row["index"] + 1)
        row["source"] = "human_review"
        row["reviewer"] = reviewer
        row["reviewed_at"] = reviewed_at
        rows.append(row)
    reviewed["rows"] = rows
    checks = validate_statement(fields, rows)
    reviewed["checks"] = checks
    reviewed["review"] = {"status": checks["disposition"], "items": checks["review_items"]}
    return reviewed


def review_document(args: argparse.Namespace) -> dict[str, Any]:
    document_path = Path(args.document_json).expanduser().resolve()
    corrections_path = Path(args.corrections).expanduser().resolve()
    if not document_path.is_file() or document_path.name != "document.json":
        raise WorkerError("document-json must point to an extraction document.json")
    if not corrections_path.is_file():
        raise WorkerError("corrections file not found")
    envelope = read_json(document_path)
    corrections = read_json(corrections_path)
    if not isinstance(corrections, dict):
        raise WorkerError("corrections must be a JSON object")
    reviewer = str(args.reviewer).strip()
    if reviewer == "":
        raise WorkerError("reviewer is required")
    reviewed_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    document_type = str((envelope.get("classification") or {}).get("type") or "generic")
    original_profile = envelope.get("profile") or {}
    if document_type == "bank_statement":
        reviewed_profile = apply_bank_review(original_profile, corrections, reviewer, reviewed_at)
    else:
        profile_patch = corrections.get("profile_patch") or corrections
        if not isinstance(profile_patch, dict):
            raise WorkerError("profile_patch must be an object")
        reviewed_profile = deep_merge(original_profile, profile_patch)
    reviewed_envelope = json.loads(json.dumps(envelope, ensure_ascii=False))
    reviewed_envelope["profile"] = reviewed_profile
    reviewed_envelope["review"] = reviewed_profile.get("review") or envelope.get("review")
    reviewed_envelope["reviewed_from_sha256"] = sha256_file(document_path)
    reviewed_envelope["reviewed_by"] = reviewer
    reviewed_envelope["reviewed_at"] = reviewed_at
    reviewed_path = document_path.parent / "reviewed.json"
    write_json(reviewed_path, reviewed_envelope)
    revision_id = f"REV-{int(time.time() * 1000)}-{reviewer.replace(' ', '_')[:24]}"
    review_record = {
        "schema": "auditox.document-review.v1",
        "revision_id": revision_id,
        "document_id": (envelope.get("document") or {}).get("id"),
        "document_sha256": (envelope.get("document") or {}).get("sha256"),
        "source_document_json": str(document_path),
        "reviewed_document_json": str(reviewed_path),
        "reviewed_from_sha256": reviewed_envelope["reviewed_from_sha256"],
        "reviewed_document_sha256": sha256_file(reviewed_path),
        "reviewer": reviewer,
        "comment": str(args.comment or ""),
        "reviewed_at": reviewed_at,
        "corrections": corrections,
        "status": (reviewed_profile.get("review") or {}).get("status"),
        "checks": reviewed_profile.get("checks") or {},
    }
    review_path = document_path.parent / "review.json"
    write_json(review_path, review_record)
    revisions_path = document_path.parent / "revisions.jsonl"
    with revisions_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(review_record, ensure_ascii=False, default=str) + "\n")
    (document_path.parent / "review.md").write_text(
        render_review_markdown(envelope.get("document") or {}, reviewed_profile),
        encoding="utf-8",
    )
    return {
        "schema": "auditox.document-review-summary.v1",
        "revision_id": revision_id,
        "document_id": (envelope.get("document") or {}).get("id"),
        "document_type": document_type,
        "reviewer": reviewer,
        "reviewed_at": reviewed_at,
        "status": review_record["status"],
        "checks": review_record["checks"],
        "artifacts": {
            "reviewed_document": str(reviewed_path),
            "review_record": str(review_path),
            "revisions": str(revisions_path),
            "review_markdown": str(document_path.parent / "review.md"),
        },
    }
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="AuditOx document extraction worker")
    subcommands = parser.add_subparsers(dest="command", required=True)
    extract = subcommands.add_parser("extract", help="extract one document")
    extract.add_argument("--path", required=True, help="absolute or relative input file")
    extract.add_argument("--profile", default="auto", choices=sorted(SUPPORTED_PROFILES))
    extract.add_argument("--output-root", required=True)
    extract.add_argument("--skill-library")
    extract.add_argument("--device", default="auto", choices=("auto", "gpu", "cpu"))
    extract.add_argument("--dpi", type=int, default=200)
    extract.add_argument("--timeout", type=int, default=600)
    review = subcommands.add_parser("review", help="record human review corrections")
    review.add_argument("--document-json", required=True)
    review.add_argument("--corrections", required=True)
    review.add_argument("--reviewer", required=True)
    review.add_argument("--comment", default="")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "extract":
            result = extract_document(args)
            print(json.dumps(result, ensure_ascii=False, indent=2, default=str))
            return 0
        if args.command == "review":
            result = review_document(args)
            print(json.dumps(result, ensure_ascii=False, indent=2, default=str))
            return 0
        raise WorkerError(f"unknown command: {args.command}")
    except WorkerError as exc:
        print(json.dumps({"error": str(exc), "code": "AUDITOX_DOCUMENT_ERROR"}, ensure_ascii=False), file=sys.stderr)
        return 2
    except Exception as exc:
        print(json.dumps({
            "error": str(exc),
            "code": "AUDITOX_DOCUMENT_INTERNAL",
            "type": type(exc).__name__,
        }, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())