import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { extractDocument } from '../src/index.ts'

const python = process.env.AUDITOX_DOCUMENT_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')
const pythonAvailable = spawnSync(python, ['--version'], { windowsHide: true }).status === 0
let dir: string | undefined

afterEach(async () => {
  if (dir !== undefined) await rm(dir, { recursive: true, force: true })
  dir = undefined
})

describe.skipIf(!pythonAvailable)('AuditOx document extraction worker', () => {
  it('extracts a clean bank statement and validates the balance chain', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'auditox-document-'))
    const input = path.join(dir, 'statement.csv')
    await writeFile(input, [
      '账户名称,测试公司',
      '银行账号,6222000011112222',
      '开户银行,示例银行',
      '对账期间,2026-01-01至2026-01-31',
      '期初余额,1000.00',
      '交易日期,摘要,对方户名,借方金额,贷方金额,余额,流水号',
      '2026-01-02,收款,甲公司,,200.00,1200.00,T001',
      '2026-01-03,付款,乙公司,100.00,,1100.00,T002',
      '期末余额,1100.00',
    ].join('\n'), 'utf8')
    const result = await extractDocument({
      path: input,
      profile: 'bank_statement',
      output_dir: path.join(dir, 'artifacts'),
    }, { pythonPath: python }, new AbortController().signal) as {
      classification: { type: string }
      profile_schema: string
      summary: { row_count: number; opening_balance: number; closing_balance: number; balance_chain_ok: boolean }
      review: { status: string }
      artifacts: { document_json: string }
    }
    expect(result.classification.type).toBe('bank_statement')
    expect(result.profile_schema).toBe('auditox.bank_statement.v1')
    expect(result.summary).toMatchObject({
      row_count: 2,
      opening_balance: 1000,
      closing_balance: 1100,
      balance_chain_ok: true,
    })
    expect(result.review.status).toBe('clean')
    expect(result.artifacts.document_json).toContain('DOC-')
  })

  it('marks a broken statement balance chain abnormal', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'auditox-document-bad-'))
    const input = path.join(dir, 'statement.csv')
    await writeFile(input, [
      '账户名称,测试公司',
      '银行账号,6222000011112222',
      '对账期间,2026-01-01至2026-01-31',
      '期初余额,1000.00',
      '交易日期,摘要,借方金额,贷方金额,余额,流水号',
      '2026-01-02,收款,,200.00,1150.00,T001',
      '期末余额,1150.00',
    ].join('\n'), 'utf8')
    const result = await extractDocument({
      path: input,
      profile: 'bank_statement',
      output_dir: path.join(dir, 'artifacts'),
    }, { pythonPath: python }, new AbortController().signal) as {
      review: { status: string }
      checks: { balance_chain: { ok: boolean; errors: unknown[] } }
    }
    expect(result.review.status).toBe('abnormal')
    expect(result.checks.balance_chain.ok).toBe(false)
    expect(result.checks.balance_chain.errors).toHaveLength(1)
  })
})
