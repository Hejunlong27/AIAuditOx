# AuditOx 文档工具

`@deepseek-ai/dsh-tool-auditox-document` 把本地文档识别能力注册为 DSH 工具。模型只接收有界的识别摘要、复核状态和证据产物路径，完整字段、行级结果和坐标保存在 `document.json`。

## 工具

### `auditox_document_extract`

输入本地文件路径和文档 profile，输出 `auditox.document.v1` 摘要。

支持的 profile：

- `auto`
- `bank_statement`
- `contract`
- `invoice`
- `receipt`
- `generic`

每个提取结果写入独立目录：

```text
$DSH_HOME/auditox/documents/<DOC-ID>/
  document.json
  summary.json
  lines.json
  document.md
  review.md
  raw/
```

`document.json` 包含完整字段、表格行、页码、坐标、原始文本、置信度、确定性校验和复核项。`summary.json` 只包含有界摘要。

## 银行流水 v1

当前正式实现的专项 profile 是 `bank_statement`：

- CSV / TSV；
- XLSX / XLSM；
- PDF 文本表格；
- PDF 扫描件；
- JPG / PNG / TIFF / BMP / WEBP。

银行流水检查包括：

- 期初余额 + 贷方发生额 - 借方发生额 = 期末余额；
- 上一行余额 + 本行贷方 - 本行借方 = 本行余额；
- 日期是否超出对账期间；
- 重复交易候选；
- 未解析交易行；
- 账户、期间、期初和期末字段缺失。

合同、发票和票据继续复用本地 `doc-ocr-extract` 识别引擎，并统一包装为 `auditox.contract.v1`、`auditox.invoice.v1`、`auditox.receipt.v1`。

## 人工复核

### `auditox_document_review`

对提取结果记录人工修正，不覆盖原始 `document.json`：

- 输出 `reviewed.json`：应用修正后的有效版本；
- 输出 `review.json`：复核人、意见、源文件摘要和修正内容；
- 追加写入 `revisions.jsonl`：修订历史；
- 银行流水修正后自动重跑余额链和期初期末勾稽。

银行流水修正格式：

```json
{
  "fields": { "closing_balance": 1200 },
  "rows": [{ "index": 1, "patch": { "balance": 1200 } }]
}
```

## 配置

```yaml
- id: tool-auditox-document
  name: '@deepseek-ai/dsh-tool-auditox-document'
```

可选环境变量：

| 变量 | 用途 |
| --- | --- |
| `AUDITOX_DOCUMENT_PYTHON` | 带 PaddleOCR/PyMuPDF/openpyxl 的 Python 解释器 |
| `AUDITOX_SKILL_LIBRARY` | `skill-library/` 根目录 |
| `AUDITOX_DOCUMENT_OUTPUT` | 提取产物根目录 |

未配置时自动查找工作区的 `skill-tools/ocr-venv` 和 `skill-library`。

## 边界

- Worker 是无状态的，不保存 Agent 会话，不调用大模型，不管理审计项目。
- 识别值不确定时留空并生成复核项，不做猜测或金额修正。
- 银行流水 v1 的表格恢复优先使用 PDF 原生表格；无表格时回退到 OCR 行和文本层行。
- 复杂合并单元格、手写体和未知银行版式仍需扩充黄金样本。