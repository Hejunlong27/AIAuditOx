# AuditOx 文档工具协议 v1

> 状态：首个 DSH 原生垂直切片，银行流水 profile 已接入。
> 所有权：DSH 负责 Agent、Session、Tool、Workspace、Job 和 MCP；本文档定义的 Worker 只做无状态、确定性文档抽取。

## 1. 分层

```text
Skill
  定义审计程序、输入、证据要求和底稿契约
      ↓
DSH Tool：auditox_document_extract
  校验输入、调用 Worker、记录 Trace、返回有界摘要
      ↓
Python Worker
  OCR、表格恢复、确定性字段抽取和校验
      ↓
auditox.document.v1
  完整字段、行、坐标、置信度、检查、复核项和产物路径
```

Skill 不执行 OCR；Worker 不管理项目、会话和模型。

## 2. 通用外层协议

```json
{
  "schema": "auditox.document.v1",
  "document": {
    "id": "DOC-...",
    "filename": "银行流水.pdf",
    "source_path": "...",
    "sha256": "...",
    "size_bytes": 123,
    "source_type": "pdf",
    "pages": 8,
    "output_directory": "..."
  },
  "classification": {
    "type": "bank_statement",
    "confidence": 0.96
  },
  "profile_schema": "auditox.bank_statement.v1",
  "profile": {},
  "review": {
    "status": "clean",
    "items": []
  },
  "engine": {
    "extractor": "auditox-document",
    "extractor_version": "1.0.0",
    "profile_version": "1.0.0",
    "source_engine": "pymupdf_table",
    "device": "auto"
  },
  "extracted_at": "2026-12-13T..."
}
```

复核状态：

- `clean`：确定性检查通过；
- `review`：字段缺失、低置信度、重复候选或期间异常；
- `abnormal`：余额链或期初期末勾稽失败；
- `unparsed`：无法形成有效业务行。

## 3. 字段证据

每个关键字段遵循：

```json
{
  "value": "1150.00",
  "page": 3,
  "bbox": [100, 200, 260, 225],
  "raw_text": "期末余额 1,150.00",
  "confidence": 0.98,
  "source": "label"
}
```

`value` 只保存识别或确定性计算得到的结果。无法可靠识别时返回 `null` 并生成复核项，不使用模型补值。

## 4. 银行流水 profile

```json
{
  "schema": "auditox.bank_statement.v1",
  "fields": {
    "bank_name": {},
    "account_name": {},
    "account_no": {},
    "currency": {},
    "period_start": {},
    "period_end": {},
    "opening_balance": {},
    "closing_balance": {}
  },
  "rows": [
    {
      "index": 1,
      "transaction_date": "2026-01-02",
      "value_date": null,
      "summary": "收到货款",
      "counterparty_name": "甲公司",
      "counterparty_account": null,
      "debit": 0.0,
      "credit": 200.0,
      "amount": 200.0,
      "balance": 1200.0,
      "reference": "T001",
      "direction": null,
      "page": 1,
      "bbox": [100, 300, 900, 325],
      "raw_text": "...",
      "confidence": 0.96,
      "source": "pdf_table",
      "review_flags": []
    }
  ],
  "checks": {
    "balance_chain": {},
    "summary_balance": {},
    "duplicates": [],
    "date_violations": [],
    "unparsed_rows": [],
    "missing_header_fields": [],
    "review_items": [],
    "disposition": "clean"
  },
  "review": {
    "status": "clean",
    "items": []
  }
}
```

## 5. 输出文件

```text
<output-root>/<DOC-ID>/
  document.json   完整协议与全部业务行
  summary.json    有界摘要
  lines.json      文本层或 OCR 行
  document.md     人工阅读版
  review.md       复核清单
  reviewed.json   人工复核后的有效版本
  review.json     复核记录
  revisions.jsonl 追加式修订历史
  raw/            OCR 原始产物
```

模型默认只接收摘要和产物路径，不把完整流水行直接注入上下文。需要行级分析时，通过文件工具读取 `document.json` 或调用后续受控数据工具。

## 6. 当前边界

- 银行流水 v1 已覆盖 CSV、XLSX、文本 PDF、扫描 PDF 和图片；
- 合同、发票继续使用现有确定性抽取器并统一包装；
- 票据/回单 v1 只抽取金额、日期、编号、付款方、收款方和用途；
- 复杂合并单元格、未知银行模板、手写体和印章文字仍需增加样本与规则；
- WORM、外部时间戳和正式底稿签章不在本协议范围内。