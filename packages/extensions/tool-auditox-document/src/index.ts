/** AuditOx model-facing document extraction tools backed by a local worker. */
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { traceTool } from '@deepseek-ai/dsh-auditox-trace'
import type { JsonValue } from '@deepseek-ai/dsh-util-values'

export const name = 'tool-auditox-document'
export const inject = ['tools']

const WORKER_PATH = fileURLToPath(new URL('../python/worker.py', import.meta.url))
const DSH_HOME = process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh')
const MAX_WORKER_OUTPUT = 32 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000

export interface AuditOxDocumentConfig {
  /** Python executable with PaddleOCR and PyMuPDF installed. */
  pythonPath?: string | undefined
  /** Root skill-library directory containing doc-ocr-extract. */
  skillLibrary?: string | undefined
  /** Root directory for immutable extraction artifacts. */
  outputRoot?: string | undefined
  /** Worker timeout in milliseconds. */
  timeoutMs?: number | undefined
}

export interface ExtractDocumentArgs {
  path: string
  profile?: 'auto' | 'bank_statement' | 'contract' | 'invoice' | 'receipt' | 'generic'
  device?: 'auto' | 'gpu' | 'cpu'
  output_dir?: string
  project_id?: string
}
export interface ReviewDocumentArgs {
  document_path: string
  reviewer: string
  comment?: string
  corrections: Record<string, unknown>
}

interface ProcessResult {
  stdout: string
  stderr: string
}

function runProcess(command: string, args: string[], options: {
  signal: AbortSignal
  timeout: number
  env: NodeJS.ProcessEnv
}): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    execFile(command, args, {
      signal: options.signal,
      timeout: options.timeout,
      maxBuffer: MAX_WORKER_OUTPUT,
      windowsHide: true,
      env: options.env,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      if (error !== null) {
        const failure = error instanceof Error ? error : new Error('AuditOx document worker failed')
        if (failure.name === 'AbortError' || failure.name === 'TimeoutError') {
          reject(failure)
          return
        }
        const detail = stderr.trim() || stdout.trim() || failure.message
        reject(new Error(`AuditOx document worker failed: ${detail}`, { cause: failure }))
        return
      }
      resolve({ stdout, stderr })
    })
  })
}

function parentRoots(): string[] {
  const roots: string[] = []
  let current = path.resolve(process.cwd())
  for (let index = 0; index < 5; index += 1) {
    roots.push(current)
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  return roots
}

function resolveSkillLibrary(config: AuditOxDocumentConfig): string | undefined {
  const configured = config.skillLibrary?.trim() || process.env.AUDITOX_SKILL_LIBRARY?.trim()
  if (configured !== undefined && configured !== '') {
    const root = path.resolve(configured)
    return existsSync(path.join(root, 'doc-ocr-extract', 'SKILL.md')) ? root : undefined
  }
  for (const root of parentRoots()) {
    const candidate = path.join(root, 'skill-library')
    if (existsSync(path.join(candidate, 'doc-ocr-extract', 'SKILL.md'))) return candidate
  }
  return undefined
}

function resolvePython(config: AuditOxDocumentConfig): string {
  const configured = config.pythonPath?.trim() || process.env.AUDITOX_DOCUMENT_PYTHON?.trim()
  if (configured !== undefined && configured !== '') return configured
  for (const root of parentRoots()) {
    const candidates = process.platform === 'win32'
      ? [path.join(root, 'skill-tools', 'ocr-venv', 'Scripts', 'python.exe')]
      : [path.join(root, 'skill-tools', 'ocr-venv', 'bin', 'python3'), path.join(root, 'skill-tools', 'ocr-venv', 'bin', 'python')]
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate
    }
  }
  return process.platform === 'win32' ? 'python' : 'python3'
}

function outputRoot(config: AuditOxDocumentConfig, requested?: string): string {
  const configured = requested?.trim() || config.outputRoot?.trim() || process.env.AUDITOX_DOCUMENT_OUTPUT?.trim()
  return path.resolve(configured !== undefined && configured !== '' ? configured : path.join(DSH_HOME, 'auditox', 'documents'))
}

function parseSummary(stdout: string): JsonValue {
  const text = stdout.trim()
  if (text === '') throw new Error('AuditOx document worker returned no result')
  try {
    return JSON.parse(text) as JsonValue
  } catch (error) {
    throw new Error('AuditOx document worker returned invalid JSON', { cause: error })
  }
}

/** Extract one local document through the deterministic AuditOx worker. */
export async function extractDocument(
  args: ExtractDocumentArgs,
  config: AuditOxDocumentConfig,
  signal: AbortSignal,
): Promise<JsonValue> {
  const inputPath = path.resolve(args.path)
  const info = await stat(inputPath).catch(() => undefined)
  if (info?.isFile() !== true) throw new Error(`AuditOx document input is not a file: ${inputPath}`)
  const python = resolvePython(config)
  const skillLibrary = resolveSkillLibrary(config)
  const profile = args.profile ?? 'auto'
  const device = args.device ?? 'auto'
  const workerArgs = [
    WORKER_PATH,
    'extract',
    '--path', inputPath,
    '--profile', profile,
    '--output-root', outputRoot(config, args.output_dir),
    '--device', device,
    '--timeout', String(Math.ceil((config.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 1000)),
  ]
  if (skillLibrary !== undefined) workerArgs.push('--skill-library', skillLibrary)
  const result = await runProcess(python, workerArgs, {
    signal,
    timeout: (config.timeoutMs ?? DEFAULT_TIMEOUT_MS) + 5_000,
    env: { ...process.env, DSH_HOME, PYTHONIOENCODING: 'utf-8' },
  })
  return parseSummary(result.stdout)
}

/** Record a human review revision without overwriting the original extraction. */
export async function reviewDocument(
  args: ReviewDocumentArgs,
  config: AuditOxDocumentConfig,
  signal: AbortSignal,
): Promise<JsonValue> {
  const documentPath = path.resolve(args.document_path)
  const info = await stat(documentPath).catch(() => undefined)
  if (info?.isFile() !== true) throw new Error(`AuditOx document JSON is not a file: ${documentPath}`)
  const reviewer = args.reviewer.trim()
  if (reviewer === '') throw new Error('AuditOx document review requires reviewer')
  const python = resolvePython(config)
  const correctionsPath = path.join(path.dirname(documentPath), `.review-${randomUUID()}.json`)
  await writeFile(correctionsPath, JSON.stringify(args.corrections), 'utf8')
  try {
    const result = await runProcess(python, [
      WORKER_PATH,
      'review',
      '--document-json', documentPath,
      '--corrections', correctionsPath,
      '--reviewer', reviewer,
      '--comment', args.comment ?? '',
    ], {
      signal,
      timeout: (config.timeoutMs ?? DEFAULT_TIMEOUT_MS) + 5_000,
      env: { ...process.env, DSH_HOME, PYTHONIOENCODING: 'utf-8' },
    })
    return parseSummary(result.stdout)
  } finally {
    await rm(correctionsPath, { force: true }).catch(() => undefined)
  }
}
const jsonOutput = {
  schema: { type: 'json' as const },
  render: (_args: unknown, value: JsonValue) => [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
}

/** Register AuditOx document extraction tools. */
export function apply(ctx: Context, config: AuditOxDocumentConfig = {}): void {
  ctx.tools.register(defineTool({
    name: 'auditox_document_extract',
    description:
      'Extract a local bank statement, contract, invoice, receipt, or generic document into the '
      + 'auditox.document.v1 evidence envelope. Writes the complete rows and provenance to artifacts '
      + 'and returns a bounded summary with review status. Use bank_statement for bank statements.',
    parameters: {
      path: { type: 'string', required: true, description: 'Absolute or workspace-relative local file path.' },
      profile: {
        type: 'string',
        enum: ['auto', 'bank_statement', 'contract', 'invoice', 'receipt', 'generic'],
        default: 'auto',
        description: 'Document profile. Use auto unless the document type is already known.',
      },
      device: {
        type: 'string',
        enum: ['auto', 'gpu', 'cpu'],
        default: 'auto',
        description: 'OCR execution device for PDF/image extraction.',
      },
      output_dir: { type: 'string', description: 'Optional root directory for extraction artifacts.' },
      project_id: { type: 'string', description: 'Optional AuditOx project id recorded in the trace ledger.' },
    },
    output: jsonOutput,
    async execute(args, exec) {
      return await traceTool({
        action: 'document.extract',
        toolName: 'auditox_document_extract',
        args: { ...args },
        execute: async () => await extractDocument(args, config, exec.signal),
      })
    },
  }))

  ctx.tools.register(defineTool({
    name: 'auditox_document_review',
    description:
      'Record a human review revision for an extracted document. The original document.json remains '
      + 'unchanged; the worker writes reviewed.json, review.json, and an append-only revisions.jsonl. '
      + 'For bank statements, corrections.fields and corrections.rows recalculate balance checks.',
    parameters: {
      document_path: { type: 'string', required: true, description: 'Path to the extraction document.json.' },
      reviewer: { type: 'string', required: true, description: 'Reviewer name or identity.' },
      comment: { type: 'string', description: 'Review comment.' },
      corrections: {
        type: 'object',
        required: true,
        description:
          'Bank statement: {fields, rows, add_rows, remove_rows}. Other profiles: {profile_patch}.',
        additionalProperties: true,
        properties: {
          fields: { type: 'object', additionalProperties: true },
          rows: { type: 'array', items: { type: 'object', additionalProperties: true } },
          add_rows: { type: 'array', items: { type: 'object', additionalProperties: true } },
          remove_rows: { type: 'array', items: { type: 'number' } },
          profile_patch: { type: 'object', additionalProperties: true },
        },
      },
    },
    output: jsonOutput,
    async execute(args, exec) {
      return await traceTool({
        action: 'document.review',
        toolName: 'auditox_document_review',
        args: { ...args },
        execute: async () => await reviewDocument(args, config, exec.signal),
      })
    },
  }))
}
