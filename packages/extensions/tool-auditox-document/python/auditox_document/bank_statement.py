"""Deterministic bank-statement parsing for AuditOx document extraction.

The parser accepts either visual table cells emitted by a PDF table extractor or
OCR text lines carrying bounding boxes. It leaves uncertain values empty and
records review flags instead of guessing.
"""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any, Iterable

MONEY_QUANT = Decimal("0.01")
DATE_RE = re.compile(
    r"(?P<y>20\d{2})\s*[年./-]\s*(?P<m>\d{1,2})\s*[月./-]\s*(?P<d>\d{1,2})\s*日?"
)
COMPACT_DATE_RE = re.compile(r"(?<!\d)(20\d{2})(\d{2})(\d{2})(?!\d)")
PERIOD_RE = re.compile(
    r"(?P<sy>20\d{2})\s*[年./-]\s*(?P<sm>\d{1,2})\s*[月./-]\s*(?P<sd>\d{1,2})\s*日?"
    r"\s*(?:至|到|—|-|~|～)\s*"
    r"(?P<ey>20\d{2})\s*[年./-]\s*(?P<em>\d{1,2})\s*[月./-]\s*(?P<ed>\d{1,2})\s*日?"
)
AMOUNT_RE = re.compile(r"[-+]?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,4})?")

FIELD_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("value_date", ("记账日期", "入账日期", "记账日")),
    ("transaction_date", ("交易日期", "交易时间", "发生日期", "日期")),
    ("summary", ("交易摘要", "摘要", "用途", "附言", "交易说明", "业务类型")),
    ("counterparty_account", ("对方账号", "对方账户", "对手账号", "收付款账号")),
    ("counterparty_name", ("对方户名", "对方名称", "对手户名", "收付款人", "交易对手")),
    ("direction", ("借贷方向", "收支方向", "交易方向", "方向", "借/贷")),
    ("debit", ("借方发生额", "借方金额", "支出金额", "付款金额", "转出金额", "借方")),
    ("credit", ("贷方发生额", "贷方金额", "收入金额", "收款金额", "转入金额", "贷方")),
    ("amount", ("交易金额", "发生额", "金额")),
    ("balance", ("账户余额", "余额")),
    ("reference", ("交易流水号", "流水号", "凭证号", "业务编号", "回单号", "参考号")),
    ("currency", ("币种", "货币")),
)

HEADER_REQUIRED = {"transaction_date", "value_date", "debit", "credit", "amount", "balance"}
SKIP_ROW_RE = re.compile(r"^\s*(合计|小计|本页合计|总计|期初余额|期末余额|账户余额)\b")


def normalized(value: Any) -> str:
    """Remove visual noise while preserving label order."""
    return re.sub(r"[\s\u3000|｜·•]+", "", str(value or ""))


def parse_decimal(value: Any) -> Decimal | None:
    """Parse a statement amount without accepting dates or account identifiers."""
    if isinstance(value, (int, float, Decimal)):
        try:
            return Decimal(str(value)).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)
        except (InvalidOperation, ValueError):
            return None
    text = str(value or "").strip()
    if text == "":
        return None
    negative = (text.startswith("(") and text.endswith(")")) or text.startswith("-")
    matches = AMOUNT_RE.findall(text)
    if not matches:
        return None
    candidate = matches[-1].replace(" ", "").replace(",", "")
    try:
        number = Decimal(candidate).copy_abs()
    except InvalidOperation:
        return None
    if negative:
        number = -number
    return number.quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def number_or_none(value: Any) -> float | None:
    parsed = parse_decimal(value)
    return float(parsed) if parsed is not None else None


def parse_date(value: Any) -> str | None:
    """Normalize a date into ISO form; return None when no valid date exists."""
    text = str(value or "")
    match = DATE_RE.search(text)
    if match is not None:
        year, month, day = int(match.group("y")), int(match.group("m")), int(match.group("d"))
    else:
        compact = COMPACT_DATE_RE.search(text)
        if compact is None:
            return None
        year, month, day = int(compact.group(1)), int(compact.group(2)), int(compact.group(3))
    try:
        from datetime import date

        return date(year, month, day).isoformat()
    except ValueError:
        return None


def parse_period(value: Any) -> tuple[str | None, str | None]:
    match = PERIOD_RE.search(str(value or ""))
    if match is None:
        return None, None
    start = parse_date(f"{match.group('sy')}-{match.group('sm')}-{match.group('sd')}")
    end = parse_date(f"{match.group('ey')}-{match.group('em')}-{match.group('ed')}")
    return start, end
def _bbox_union(lines: Iterable[dict[str, Any]]) -> list[float] | None:
    boxes = [line.get("bbox") for line in lines if isinstance(line.get("bbox"), list) and len(line["bbox"]) == 4]
    if not boxes:
        return None
    return [
        float(min(box[0] for box in boxes)),
        float(min(box[1] for box in boxes)),
        float(max(box[2] for box in boxes)),
        float(max(box[3] for box in boxes)),
    ]


def field_value(
    value: Any,
    *,
    line: dict[str, Any] | None = None,
    source: str,
    confidence: float | None = None,
    **extra: Any,
) -> dict[str, Any]:
    result: dict[str, Any] = {
        "value": value,
        "page": line.get("page") if line else None,
        "bbox": line.get("bbox") if line else None,
        "raw_text": line.get("text") if line else None,
        "confidence": line.get("score") if line and line.get("score") is not None else confidence,
        "source": source,
    }
    result.update(extra)
    return result


def _cell_center_x(cell: dict[str, Any]) -> float:
    bbox = cell.get("bbox") or [0, 0, 0, 0]
    return (float(bbox[0]) + float(bbox[2])) / 2


def _cell_center_y(cell: dict[str, Any]) -> float:
    bbox = cell.get("bbox") or [0, 0, 0, 0]
    return (float(bbox[1]) + float(bbox[3])) / 2


def field_for_text(value: Any) -> str | None:
    text = normalized(value)
    if text == "":
        return None
    for field, aliases in FIELD_ALIASES:
        for alias in aliases:
            normalized_alias = normalized(alias)
            if text == normalized_alias or (len(normalized_alias) >= 2 and normalized_alias in text):
                return field
    return None


def group_lines(lines: Iterable[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """Group OCR/text-layer boxes into visual rows per page."""
    grouped: dict[int, list[dict[str, Any]]] = {}
    for line in lines:
        if str(line.get("text", "")).strip() == "":
            continue
        grouped.setdefault(int(line.get("page") or 1), []).append(line)
    result: list[list[dict[str, Any]]] = []
    for page in sorted(grouped):
        page_lines = sorted(grouped[page], key=lambda item: (_cell_center_y(item), _cell_center_x(item)))
        rows: list[list[dict[str, Any]]] = []
        for line in page_lines:
            bbox = line.get("bbox") or [0, 0, 0, 0]
            tolerance = max(8.0, float(bbox[3]) - float(bbox[1]))
            for row in rows:
                mean_y = sum(_cell_center_y(cell) for cell in row) / len(row)
                if abs(_cell_center_y(line) - mean_y) <= tolerance:
                    row.append(line)
                    break
            else:
                rows.append([line])
        for row in rows:
            row.sort(key=_cell_center_x)
        rows.sort(key=lambda row: sum(_cell_center_y(cell) for cell in row) / len(row))
        result.extend(row for row in rows if row)
    return result


def _make_cells(values: Iterable[Any], *, page: int, source: str) -> list[dict[str, Any]]:
    cells: list[dict[str, Any]] = []
    for index, item in enumerate(values):
        if isinstance(item, dict):
            text = item.get("text", item.get("value", ""))
            bbox = item.get("bbox")
            score = item.get("score")
        else:
            text = item
            bbox = None
            score = 1.0 if source in {"csv", "xlsx", "pdf_table"} else None
        cells.append({
            "text": str(text or "").strip(),
            "page": page,
            "bbox": bbox or [index * 100.0, 0.0, index * 100.0 + 90.0, 20.0],
            "score": score,
            "column_index": index,
        })
    return [cell for cell in cells if cell["text"] != ""]


def _header_columns(cells: list[dict[str, Any]]) -> dict[str, float] | None:
    columns: dict[str, float] = {}
    for cell in cells:
        field = field_for_text(cell.get("text"))
        if field is not None and field not in columns:
            columns[field] = _cell_center_x(cell)
    if len(columns) < 3 or not (HEADER_REQUIRED & set(columns)):
        return None
    return columns


def _cells_to_values(cells: list[dict[str, Any]], columns: dict[str, float]) -> dict[str, list[dict[str, Any]]]:
    values: dict[str, list[dict[str, Any]]] = {}
    for cell in cells:
        field = min(columns, key=lambda key: abs(columns[key] - _cell_center_x(cell)))
        values.setdefault(field, []).append(cell)
    return values


def _joined(cells: Iterable[dict[str, Any]]) -> str:
    return " ".join(str(cell.get("text", "")).strip() for cell in cells if str(cell.get("text", "")).strip())
def _row_from_cells(
    cells: list[dict[str, Any]],
    columns: dict[str, float],
    *,
    row_number: int,
    source: str,
) -> dict[str, Any] | None:
    values = _cells_to_values(cells, columns)
    date_text = _joined(values.get("transaction_date", []))
    value_date_text = _joined(values.get("value_date", []))
    summary = _joined(values.get("summary", []))
    counterparty_name = _joined(values.get("counterparty_name", []))
    counterparty_account = _joined(values.get("counterparty_account", []))
    reference = _joined(values.get("reference", []))
    direction = _joined(values.get("direction", []))
    debit = number_or_none(_joined(values.get("debit", [])))
    credit = number_or_none(_joined(values.get("credit", [])))
    amount = number_or_none(_joined(values.get("amount", [])))
    balance = number_or_none(_joined(values.get("balance", [])))
    raw_text = _joined(cells)
    if SKIP_ROW_RE.search(raw_text):
        return None
    transaction_date = parse_date(date_text)
    value_date = parse_date(value_date_text)
    if amount is not None and debit is None and credit is None:
        if re.search(r"借|支出|付款|转出|减少", direction):
            debit = abs(amount)
            credit = 0.0
        elif re.search(r"贷|收入|收款|转入|增加", direction):
            credit = abs(amount)
            debit = 0.0
        elif amount < 0:
            debit = abs(amount)
            credit = 0.0
        else:
            credit = abs(amount)
            debit = 0.0
    if debit is not None and credit is None:
        credit = 0.0
    if credit is not None and debit is None:
        debit = 0.0
    if transaction_date is None and balance is None and debit in (None, 0.0) and credit in (None, 0.0):
        return None
    review_flags: list[str] = []
    if transaction_date is None:
        review_flags.append("missing_transaction_date")
    if debit is None and credit is None and balance is None:
        review_flags.append("missing_amount_and_balance")
    return {
        "index": row_number,
        "transaction_date": transaction_date,
        "value_date": value_date,
        "summary": summary or None,
        "counterparty_name": counterparty_name or None,
        "counterparty_account": counterparty_account or None,
        "debit": debit,
        "credit": credit,
        "amount": amount,
        "balance": balance,
        "reference": reference or None,
        "direction": direction or None,
        "page": cells[0].get("page") if cells else None,
        "bbox": _bbox_union(cells),
        "raw_text": raw_text,
        "confidence": round(sum(float(cell.get("score") or 0.0) for cell in cells) / max(1, len(cells)), 4),
        "source": source,
        "review_flags": review_flags,
    }


def extract_from_grids(grids: list[dict[str, Any]], *, source: str, metadata_lines: list[dict[str, Any]] | None = None) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Extract statement rows from one or more visual grids."""
    all_cells: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []
    row_number = 0
    for grid in grids:
        page = int(grid.get("page") or 1)
        made_rows: list[list[dict[str, Any]]] = []
        for raw_row in grid.get("rows") or []:
            made_rows.append(_make_cells(raw_row, page=page, source=source))
            all_cells.extend(made_rows[-1])
        header_index: int | None = None
        columns: dict[str, float] | None = None
        for index, cells in enumerate(made_rows):
            candidate = _header_columns(cells)
            if candidate is not None:
                header_index, columns = index, candidate
                break
        if header_index is None or columns is None:
            continue
        for cells in made_rows[header_index + 1:]:
            if _header_columns(cells) is not None:
                continue
            row_number += 1
            parsed = _row_from_cells(cells, columns, row_number=row_number, source=source)
            if parsed is not None:
                rows.append(parsed)
    return extract_metadata(metadata_lines if metadata_lines is not None else all_cells), rows


def extract_from_lines(lines: list[dict[str, Any]]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Extract statement rows from OCR/text-layer lines with coordinates."""
    rows: list[dict[str, Any]] = []
    row_number = 0
    columns: dict[str, float] | None = None
    for cells in group_lines(lines):
        candidate = _header_columns(cells)
        if candidate is not None:
            columns = candidate
            continue
        if columns is None:
            continue
        row_number += 1
        parsed = _row_from_cells(cells, columns, row_number=row_number, source="ocr")
        if parsed is not None:
            rows.append(parsed)
    return extract_metadata(lines), rows
def _line_value(lines: Iterable[dict[str, Any]], pattern: str, *, amount: bool = False) -> tuple[Any, dict[str, Any] | None]:
    regex = re.compile(pattern)
    entries = list(lines)
    for line in entries:
        match = regex.search(str(line.get("text", "")))
        if match is not None:
            value = match.group(1).strip() if match.lastindex else match.group(0).strip()
            return (number_or_none(value) if amount else value), line
    combined = "\n".join(str(line.get("text", "")) for line in entries)
    match = regex.search(combined)
    if match is not None:
        value = match.group(1).strip() if match.lastindex else match.group(0).strip()
        return (number_or_none(value) if amount else value), None
    return None, None


def _lookup_labeled(
    entries: list[dict[str, Any]],
    labels: tuple[str, ...],
    *,
    amount: bool = False,
) -> tuple[Any, dict[str, Any] | None]:
    for index, line in enumerate(entries):
        text = str(line.get("text", "")).strip()
        if not any(text == label or text.startswith(label + ':') or text.startswith(label + '：') or text.startswith(label + ' ') for label in labels):
            continue
        remainder = text
        for label in labels:
            remainder = remainder.replace(label, "")
        remainder = remainder.lstrip(" :：")
        value: Any = number_or_none(remainder) if amount else remainder.strip()
        if value not in (None, ""):
            return value, line
        for candidate_line in entries[index + 1:index + 5]:
            if candidate_line.get("page") not in (None, line.get("page")):
                continue
            candidate = str(candidate_line.get("text", "")).strip()
            if candidate == "":
                continue
            next_value: Any = number_or_none(candidate) if amount else candidate
            if next_value not in (None, ""):
                return next_value, candidate_line
    return None, None


def extract_metadata(lines: Iterable[dict[str, Any]]) -> dict[str, Any]:
    entries = list(lines)
    account_no, account_line = _lookup_labeled(entries, ("银行账号", "账号", "账户号码", "账号/卡号"))
    account_name, account_name_line = _lookup_labeled(entries, ("账户名称", "户名", "客户名称"))
    bank_name = None
    bank_line = None
    for line in entries:
        text = str(line.get("text", "")).strip()
        if "银行" in text and not re.search(r"银行账号|银行流水|开户银行", text) and len(text) <= 50:
            bank_name, bank_line = text, line
            break
    if bank_name is None:
        bank_name, bank_line = _lookup_labeled(entries, ("开户银行", "银行名称"))
    period_start, period_end = None, None
    period_line = None
    for line in entries:
        start, end = parse_period(line.get("text"))
        if start is not None or end is not None:
            period_start, period_end, period_line = start, end, line
            break
    if period_line is None:
        period_value, period_line = _lookup_labeled(entries, ("对账期间", "交易期间", "查询期间"))
        period_start, period_end = parse_period(period_value)
    opening_balance, opening_line = _lookup_labeled(entries, ("期初余额", "期初数"), amount=True)
    closing_balance, closing_line = _lookup_labeled(entries, ("期末余额", "期末数"), amount=True)
    currency, currency_line = _lookup_labeled(entries, ("币种", "货币"))
    if currency is None:
        combined = "\n".join(str(line.get("text", "")) for line in entries)
        if re.search(r"人民币|CNY|RMB", combined, re.IGNORECASE):
            currency = "人民币"
    return {
        "bank_name": field_value(bank_name, line=bank_line, source="label_or_bank_title"),
        "account_name": field_value(account_name, line=account_name_line, source="label"),
        "account_no": field_value(account_no, line=account_line, source="label"),
        "currency": field_value(currency, line=currency_line, source="label_or_text"),
        "period_start": field_value(period_start, line=period_line, source="period_range"),
        "period_end": field_value(period_end, line=period_line, source="period_range"),
        "opening_balance": field_value(opening_balance, line=opening_line, source="label"),
        "closing_balance": field_value(closing_balance, line=closing_line, source="label"),
    }

def _field_float(fields: dict[str, Any], name: str) -> float | None:
    value = fields.get(name, {}).get("value") if isinstance(fields.get(name), dict) else None
    return number_or_none(value)


def _dec(value: Any) -> Decimal | None:
    return parse_decimal(value) if value is not None else None


def validate_statement(fields: dict[str, Any], rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Run deterministic statement checks and derive the review disposition."""
    balance_errors: list[dict[str, Any]] = []
    unknown_movement = 0
    previous: Decimal | None = _dec(_field_float(fields, "opening_balance"))
    checked = 0
    for row in rows:
        debit = _dec(row.get("debit")) or Decimal("0")
        credit = _dec(row.get("credit")) or Decimal("0")
        balance = _dec(row.get("balance"))
        if previous is not None and balance is not None:
            expected = (previous + credit - debit).quantize(MONEY_QUANT)
            checked += 1
            if expected != balance:
                balance_errors.append({
                    "row": row.get("index"),
                    "page": row.get("page"),
                    "expected": float(expected),
                    "actual": float(balance),
                    "difference": float((balance - expected).quantize(MONEY_QUANT)),
                })
        if balance is not None:
            previous = balance
        if row.get("debit") is None and row.get("credit") is None:
            unknown_movement += 1
    opening = _dec(_field_float(fields, "opening_balance"))
    closing = _dec(_field_float(fields, "closing_balance"))
    debit_total = sum((_dec(row.get("debit")) or Decimal("0") for row in rows), Decimal("0"))
    credit_total = sum((_dec(row.get("credit")) or Decimal("0") for row in rows), Decimal("0"))
    summary_diff = None
    if opening is not None and closing is not None:
        summary_diff = (closing - (opening + credit_total - debit_total)).quantize(MONEY_QUANT)
    duplicate_counts: dict[str, int] = {}
    for row in rows:
        key = "|".join(str(row.get(name) or "") for name in (
            "transaction_date", "debit", "credit", "balance", "summary", "counterparty_name", "reference",
        ))
        duplicate_counts[key] = duplicate_counts.get(key, 0) + 1
    duplicates = [
        {"fingerprint": key, "count": count}
        for key, count in duplicate_counts.items()
        if count > 1 and key.strip("|") != ""
    ]
    period_start = fields.get("period_start", {}).get("value")
    period_end = fields.get("period_end", {}).get("value")
    date_violations: list[Any] = []
    for row in rows:
        transaction_date = row.get("transaction_date")
        if transaction_date is None:
            continue
        if (period_start is not None and transaction_date < period_start) or (
            period_end is not None and transaction_date > period_end
        ):
            date_violations.append(row.get("index"))
    unparsed = [row.get("index") for row in rows if row.get("review_flags")]
    missing = [
        name for name in ("account_no", "period_start", "period_end", "opening_balance", "closing_balance")
        if fields.get(name, {}).get("value") is None
    ]
    review_items: list[dict[str, Any]] = []
    for name in missing:
        review_items.append({"code": "missing_header_field", "field": name, "severity": "review"})
    for index in unparsed:
        review_items.append({"code": "unparsed_row", "row": index, "severity": "review"})
    for row in balance_errors:
        review_items.append({"code": "balance_chain_mismatch", "row": row["row"], "severity": "abnormal"})
    if summary_diff is not None and summary_diff != 0:
        review_items.append({"code": "summary_balance_mismatch", "difference": float(summary_diff), "severity": "abnormal"})
    for duplicate in duplicates:
        review_items.append({"code": "duplicate_row_candidate", "count": duplicate["count"], "severity": "review"})
    for index in date_violations:
        review_items.append({"code": "date_outside_period", "row": index, "severity": "review"})
    if not rows:
        disposition = "unparsed"
    elif balance_errors or (summary_diff is not None and summary_diff != 0):
        disposition = "abnormal"
    elif review_items:
        disposition = "review"
    else:
        disposition = "clean"
    return {
        "balance_chain": {
            "ok": len(balance_errors) == 0 and checked > 0,
            "checked_rows": checked,
            "errors": balance_errors,
        },
        "summary_balance": {
            "ok": summary_diff is None or summary_diff == 0,
            "opening": float(opening) if opening is not None else None,
            "closing": float(closing) if closing is not None else None,
            "debit_total": float(debit_total),
            "credit_total": float(credit_total),
            "difference": float(summary_diff) if summary_diff is not None else None,
        },
        "duplicates": duplicates,
        "date_violations": date_violations,
        "unknown_movement_rows": unknown_movement,
        "unparsed_rows": unparsed,
        "missing_header_fields": missing,
        "review_items": review_items,
        "disposition": disposition,
    }
def extract_bank_statement(grids: list[dict[str, Any]] | None, lines: list[dict[str, Any]] | None, source: str) -> dict[str, Any]:
    """Build a bank statement profile from grids or OCR lines."""
    if grids:
        fields, rows = extract_from_grids(grids, source=source, metadata_lines=lines)
    else:
        fields, rows = extract_from_lines(lines or [])
    checks = validate_statement(fields, rows)
    return {
        "schema": "auditox.bank_statement.v1",
        "fields": fields,
        "rows": rows,
        "checks": checks,
        "review": {
            "status": checks["disposition"],
            "items": checks["review_items"],
        },
    }
def extract_receipt(lines: list[dict[str, Any]]) -> dict[str, Any]:
    """Extract a minimal receipt/bank-slip profile from evidence lines."""
    entries = list(lines)
    metadata = extract_metadata(entries)
    amount, amount_line = _line_value(
        entries,
        r"(?:金额|合计|小写|交易金额|付款金额)\s*[:：]?\s*[¥￥]?\s*([-+]?[0-9][0-9,]*(?:\.[0-9]{1,2})?)",
        amount=True,
    )
    date_value, date_line = _line_value(entries, r"(?:日期|交易日期|回单日期|付款日期)\s*[:：]?\s*([^\n]{6,20})")
    reference, reference_line = _line_value(
        entries,
        r"(?:回单号|流水号|凭证号|票据号|单号)\s*[:：]?\s*([A-Za-z0-9\-_]{3,40})",
    )
    payer, payer_line = _line_value(entries, r"(?:付款人|付款方|付方)\s*[:：]?\s*([^\n]{2,80})")
    payee, payee_line = _line_value(entries, r"(?:收款人|收款方|收方)\s*[:：]?\s*([^\n]{2,80})")
    purpose, purpose_line = _line_value(entries, r"(?:用途|摘要|附言)\s*[:：]?\s*([^\n]{1,120})")
    parsed_date = parse_date(date_value)
    review_items: list[dict[str, Any]] = []
    if amount is None:
        review_items.append({"code": "missing_amount", "severity": "review"})
    if parsed_date is None:
        review_items.append({"code": "missing_or_invalid_date", "severity": "review"})
    fields = {
        "amount": field_value(amount, line=amount_line, source="label"),
        "date": field_value(parsed_date, line=date_line, source="label_date"),
        "reference": field_value(reference, line=reference_line, source="label"),
        "payer": field_value(payer, line=payer_line, source="label"),
        "payee": field_value(payee, line=payee_line, source="label"),
        "purpose": field_value(purpose, line=purpose_line, source="label"),
        "account_no": metadata["account_no"],
        "account_name": metadata["account_name"],
    }
    return {
        "schema": "auditox.receipt.v1",
        "fields": fields,
        "checks": {"required_fields": {"ok": not review_items, "items": review_items}},
        "review": {"status": "review" if review_items else "clean", "items": review_items},
    }


__all__ = [
    "extract_bank_statement",
    "extract_receipt",
    "extract_metadata",
    "extract_from_grids",
    "extract_from_lines",
    "validate_statement",
    "parse_date",
    "parse_decimal",
]