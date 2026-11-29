import { useState, type ReactNode } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import css from './Workbench.module.css'

type ToolTone = 'data' | 'evidence' | 'automation' | 'delivery'

interface AuditTool {
  readonly id: string
  readonly name: string
  readonly category: '数据底座' | '识别与核对' | '测算与底稿' | '交付与开放'
  readonly description: string
  readonly status: string
  readonly tone: ToolTone
  readonly detail: string
}

const TRACE_FIELDS = [
  'document_hash', 'document_type', 'source_page', 'bbox', 'ocr_text',
  'ocr_confidence', 'model_version', 'extracted_fields', 'trace_id', 'review_status',
] as const

const TOOLS: readonly AuditTool[] = [
  { id: 'data-package', name: '审计数据包', category: '数据底座', description: '导入 sjc、Excel 账套、科目余额表、明细账和辅助核算数据，形成项目级本地数据库。', status: '架构已就绪', tone: 'data', detail: '统一项目、公司、期间和数据批次' },
  { id: 'workpaper-map', name: '底稿映射与留痕', category: '测算与底稿', description: '把审计程序、数据字段、测算过程、证据引用和复核状态绑定到底稿单元。', status: '能力已定义', tone: 'evidence', detail: '程序来源、工具结果和修订记录可追溯' },
  { id: 'sampling', name: '审计抽样与测算', category: '测算与底稿', description: '执行抽样、账龄、折旧、利息、减值、截止测试等确定性计算并生成异常标记。', status: '工具已集成', tone: 'automation', detail: '计算过程与输入数据保持可复算' },
  { id: 'confirmation', name: '函证与快递跟踪', category: '交付与开放', description: '管理发函地址、函证编号、寄出时间、快递单号、回函状态与差异跟进。', status: '流程已定义', tone: 'delivery', detail: '发函、回函和异常件形成时间线' },
  { id: 'reconcile', name: '账证单勾稽', category: '识别与核对', description: '在账簿、发票、销售单、发货单、采购单、合同和银行流水之间执行双向核对。', status: '工具已集成', tone: 'evidence', detail: '差异保留原始行号与证据坐标' },
  { id: 'paddleocr', name: 'PaddleOCR 单据识别', category: '识别与核对', description: '使用 PP-OCRv6 与 PP-StructureV3 本地识别制式文件，优先读取电子 PDF 文本层。', status: '技能已接入', tone: 'data', detail: 'doc-ocr-extract · 本地运行 · 无需联网' },
  { id: 'trace-ledger', name: '证据打标与追溯索引', category: '识别与核对', description: '为每次识别结果建立 trace_id，记录文件哈希、页码、bbox、置信度、模型版本和复核状态。', status: '强制规则', tone: 'evidence', detail: '所有识别结果追加写入 Trace Ledger' },
  { id: 'reporting', name: '经营分析与报告', category: '交付与开放', description: '基于项目数据库生成趋势、结构、比率、异常清单和管理建议，并回链到数据与底稿。', status: '架构已就绪', tone: 'automation', detail: '分析结论必须引用项目数据版本' },
  { id: 'mcp', name: 'MCP 审计能力开放', category: '交付与开放', description: '把项目状态、技能、数据库查询和追溯工具开放给其他 Agent，同时保持本地数据边界。', status: '服务已开放', tone: 'delivery', detail: '127.0.0.1:11436/mcp' },
]

interface OcrProfile {
  readonly id: string
  readonly name: string
  readonly en: string
  readonly fields: readonly string[]
  readonly checks: readonly string[]
}

const OCR_PROFILES: readonly OcrProfile[] = [
  { id: 'bank-statement', name: '银行流水', en: 'BANK STATEMENT', fields: ['交易日期', '摘要', '借方/贷方', '余额', '对方户名', '对方账号'], checks: ['页码与行号连续', '期初+发生额=期末', '账号、户名与项目主体一致'] },
  { id: 'invoice', name: '发票', en: 'INVOICE', fields: ['发票代码/号码', '开票日期', '购销双方', '金额/税额', '价税合计', '税号'], checks: ['号码重复检测', '金额税额勾稽', '税号与名称一致性'] },
  { id: 'sales-order', name: '销售单', en: 'SALES ORDER', fields: ['订单号', '客户', '商品', '数量', '单价', '金额', '日期'], checks: ['明细合计', '订单号唯一性', '与收入及应收勾稽'] },
  { id: 'delivery-note', name: '发货单', en: 'DELIVERY NOTE', fields: ['出库单号', '客户', '品名', '数量', '日期', '签收信息'], checks: ['与销售单数量核对', '签收完整性', '与物流记录勾稽'] },
  { id: 'purchase-order', name: '采购单', en: 'PURCHASE ORDER', fields: ['采购单号', '供应商', '物料', '数量', '单价', '金额', '审批'], checks: ['审批链完整性', '金额合计', '与入库及发票勾稽'] },
  { id: 'contract', name: '合同', en: 'CONTRACT', fields: ['合同主体', '合同金额', '期限', '付款条款', '履约义务', '签章'], checks: ['主体一致性', '金额大小写', '关键条款完整性'] },
  { id: 'approval', name: '审批单', en: 'APPROVAL', fields: ['审批单号', '申请人', '审批人', '时间', '意见', '签章'], checks: ['审批顺序', '权限矩阵', '日期与业务期间'] },
]

function ToolGlyph({ tone }: { tone: ToolTone }): ReactNode {
  if (tone === 'data') return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="5.5" rx="7" ry="3" stroke="currentColor" strokeWidth="1.4"/><path d="M5 5.5v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6M5 11.5v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6" stroke="currentColor" strokeWidth="1.4"/></svg>
  if (tone === 'evidence') return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 3.5h7l4 4v13H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.4"/><path d="M14 3.5v4h4M8.5 12h6M8.5 15.5h4.5M8.5 8.5h2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
  if (tone === 'automation') return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 18.5h14M7 15l2.4-4.2L12 13l2.6-6L17 10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><circle cx="7" cy="15" r="1.25" fill="currentColor"/><circle cx="11.8" cy="13" r="1.25" fill="currentColor"/><circle cx="14.6" cy="7" r="1.25" fill="currentColor"/></svg>
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="13.5" rx="2" stroke="currentColor" strokeWidth="1.4"/><path d="m4.5 7 7.5 6 7.5-6" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg>
}

/** AuditOx general tool catalog and traceable OCR recognition profiles. */
export function AuditToolsPanel(_props: PropsRuntime<'main'>): ReactNode {
  const [category, setCategory] = useState('全部')
  const [message, setMessage] = useState('')
  const categories = ['全部', '数据底座', '识别与核对', '测算与底稿', '交付与开放'] as const
  const visible = TOOLS.filter(tool => category === '全部' || tool.category === category)

  const copyPrompt = async (profile: OcrProfile): Promise<void> => {
    const prompt = `请使用 doc-ocr-extract 技能识别我上传的「${profile.name}」。必须按文件类型执行专项字段抽取，输出 OCR 原文、置信度、页码、bbox、模型及版本、字段证据、异常标记和 trace_id；不得只保留最终文本，不得用推测值补齐缺失字段。识别后请列出需要人工复核的项目。`
    try {
      await navigator.clipboard.writeText(prompt)
      setMessage(`已复制「${profile.name}」识别指令，可粘贴到审计会话并上传文件。`)
    } catch {
      setMessage('复制失败，请在审计会话中直接说明文件类型并要求使用 doc-ocr-extract。')
    }
  }

  return <div className={css.page}>
    <header className={css.pageHeader}>
      <div>
        <p className={css.kicker}>AUDIT TOOLS</p>
        <h1>审计通用工具</h1>
        <p>Skill 定义审计程序，工具负责确定性执行。所有单据识别结果统一进入证据打标与追溯索引。</p>
      </div>
      <div className={css.toolSummary}>
        <strong>{TOOLS.length}</strong><span>项通用能力</span>
        <strong>{OCR_PROFILES.length}</strong><span>类单据模板</span>
      </div>
    </header>

    {message && <div className={css.infoBanner}>{message}</div>}

    <div className={css.toolToolbar}>
      <div className={css.categoryRow}>{categories.map(item => <button key={item}
        className={item === category ? css.categoryActive : css.category}
        onClick={() => { setCategory(item) }}>{item}</button>)}</div>
      <span className={css.toolRule}>本地执行 · 结果留痕 · 数据不离机</span>
    </div>

    <section className={css.auditToolGrid} aria-label="审计通用工具">
      {visible.map(tool => <article key={tool.id} className={css.auditToolCard}>
        <div className={css.auditToolTop}>
          <span className={css.auditToolIcon} data-tone={tool.tone}><ToolGlyph tone={tool.tone} /></span>
          <span className={css.auditToolCategory}>{tool.category}</span>
          <span className={css.auditToolStatus}>{tool.status}</span>
        </div>
        <h2>{tool.name}</h2>
        <p>{tool.description}</p>
        <small>{tool.detail}</small>
      </article>)}
    </section>

    <section className={css.ocrSection}>
      <div className={css.ocrHeading}>
        <div>
          <p className={css.kicker}>TRACEABLE OCR</p>
          <h2>制式文件识别</h2>
          <p>PP-OCRv6 负责文字检测与识别，PP-StructureV3 负责版面、表格和文档结构。电子 PDF 优先直读文本层。</p>
        </div>
        <span className={css.localRuntime}><i />本地 OCR 运行时</span>
      </div>

      <div className={css.tracePipeline} aria-label="识别追溯流程">
        <span><b>01</b>文件哈希</span><span><b>02</b>类型路由</span><span><b>03</b>OCR / 结构解析</span>
        <span><b>04</b>专项字段抽取</span><span><b>05</b>校验与打标</span><span><b>06</b>Trace Ledger</span>
      </div>

      <div className={css.ocrProfileGrid}>
        {OCR_PROFILES.map(profile => <article key={profile.id} className={css.ocrProfile}>
          <header>
            <div><span>{profile.en}</span><h3>{profile.name}</h3></div>
            <button onClick={() => { void copyPrompt(profile) }}>复制识别指令</button>
          </header>
          <div><strong>识别字段</strong><p>{profile.fields.join(' · ')}</p></div>
          <div><strong>核对重点</strong><ul>{profile.checks.map(check => <li key={check}>{check}</li>)}</ul></div>
        </article>)}
      </div>

      <div className={css.traceContract}>
        <div>
          <strong>每次识别必须保存</strong>
          <p>{TRACE_FIELDS.join(' · ')}</p>
        </div>
        <span>追加式留痕<br />不可覆盖</span>
      </div>
    </section>
  </div>
}
