import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { apiJson, type SkillDetail, type SkillRecord } from './api.ts'
import css from './Workbench.module.css'

type JsonRecord = Record<string, unknown>

function record(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as JsonRecord : {}
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function records(value: unknown): JsonRecord[] {
  return Array.isArray(value)
    ? value.filter((item): item is JsonRecord => typeof item === 'object' && item !== null && !Array.isArray(item))
    : []
}

function skillGroup(skill: SkillRecord): string {
  return skill.category
}

/** AuditOx SkillHub mirror browser and per-project installation surface. */
export function SkillsPanel(_props: PropsRuntime<'main'>): ReactNode {
  const [skills, setSkills] = useState<SkillRecord[]>([])
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<SkillDetail | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      const value = await apiJson<{ skills: SkillRecord[]; source?: string }>('/auditox/api/skills')
      setSkills(value.skills)
      setSource(value.source ?? '')
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const categories = ['全部', ...new Set(skills.map(skillGroup))]
  const filtered = useMemo(() => skills.filter((skill) => {
    const haystack = `${skill.displayName} ${skill.id} ${skill.description} ${skill.tags.join(' ')} ${skill.reportGroupName}`.toLowerCase()
    return (category === '全部' || skillGroup(skill) === category) && (!query || haystack.includes(query.toLowerCase()))
  }), [skills, category, query])

  const sync = async (): Promise<void> => {
    setBusy('sync')
    try {
      const result = await apiJson<{ count: number; source?: string }>('/auditox/api/skills/sync', { method: 'POST' })
      setSource(result.source ?? source)
      setMessage(`已重新扫描本地技能库，共 ${result.count} 个技能`)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setBusy('') }
  }

  const install = async (skill: SkillRecord): Promise<void> => {
    setBusy(skill.id)
    try {
      await apiJson(skill.installed ? '/auditox/api/skills/uninstall' : '/auditox/api/skills/install', {
        method: 'POST',
        body: JSON.stringify({ id: skill.id }),
      })
      setMessage(skill.installed ? `${skill.displayName} 已卸载` : `${skill.displayName} 已安装到本机技能目录`)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setBusy('') }
  }

  const installSelected = async (): Promise<void> => {
    if (selected.size === 0 || busy !== '') return
    setBusy('batch')
    setMessage('')
    setError('')
    try {
      for (const id of selected) {
        await apiJson('/auditox/api/skills/install', { method: 'POST', body: JSON.stringify({ id }) })
      }
      setMessage(`已将 ${selected.size} 个技能安装到本机技能目录`)
      setSelected(new Set())
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setBusy('') }
  }

  const toggleSelected = (id: string): void => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const open = async (skill: SkillRecord): Promise<void> => {
    setBusy(skill.id)
    try {
      const value = await apiJson<SkillDetail>(`/auditox/api/skills/detail?id=${encodeURIComponent(skill.id)}`)
      setDetail(value)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally { setBusy('') }
  }

  const site = detail === null ? {} : record(detail.site)
  const download = record(site.download)
  const requiredDocs = strings(site.requiredDocs)
  const requiredData = strings(site.requiredData)
  const reviewChecklist = strings(site.reviewChecklist)
  const boundaries = strings(site.boundaries)
  const pitfalls = strings(site.pitfalls)
  const verification = records(site.verification)
  const procedures = records(site.procedures)
  const steps = records(site.steps)
  const logic = strings(site.logic)
  const qualityGate = record(site.qualityGate)
  const templates = strings(site.templates)
  const changelog = records(site.changelog)
  const modules = detail?.modules ?? []
  const hasDeliveryDetails = text(site.workpaperScope) !== '' || text(site.outputFormat) !== ''
    || text(site.dslName) !== '' || text(qualityGate.required_coverage_pct) !== ''

  return (
    <div className={css.page}>
      <header className={css.pageHeader}>
        <div>
          <p className={css.kicker}>SKILL LIBRARY</p>
          <h1>技能中心</h1>
          <p>把审计程序、判断规则和底稿契约组织成可复用、可追溯的能力单元。</p>
        </div>
        <div className={css.headerActions}>
          {selected.size > 0 && <button className={css.secondaryButton} onClick={() => { void installSelected() }} disabled={busy !== ''}>
            {busy === 'batch' ? '安装中…' : `安装所选 ${selected.size}`}
          </button>}
          <button className={css.primaryButton} onClick={() => { void sync() }} disabled={Boolean(busy) || loading}>
            {busy === 'sync' ? '扫描中…' : '重新扫描'}
          </button>
        </div>
      </header>

      {(message || error) && <div className={error ? css.errorBanner : css.infoBanner}>{error || message}</div>}

      <div className={css.libraryWorkspace}>
        <aside className={css.librarySidebar} aria-label="技能筛选">
          <label className={css.filterEyebrow} htmlFor="auditox-skill-search">检索技能库</label>
          <input
            id="auditox-skill-search"
            className={css.librarySearch}
            value={query}
            onChange={(event) => { setQuery(event.target.value) }}
            placeholder="技能、科目、程序或触发词"
          />

          <div className={css.filterBlock}>
            <span className={css.filterEyebrow}>网站分类</span>
            <div className={css.categoryRow}>
              {categories.map(item => (
                <button
                  key={item}
                  className={item === category ? css.categoryActive : css.category}
                  onClick={() => { setCategory(item) }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <dl className={css.libraryStats}>
            <div><dt>技能总数</dt><dd>{skills.length}</dd></div>
            <div><dt>已安装</dt><dd>{skills.filter(skill => skill.installed).length}</dd></div>
            <div><dt>当前筛选</dt><dd>{filtered.length}</dd></div>
            <div><dt>已选择</dt><dd>{selected.size}</dd></div>
          </dl>
        </aside>

        <section className={css.skillList} aria-busy={loading} aria-label="技能列表">
          {!loading && !error && filtered.map(skill => (
            <article key={skill.id} className={`${css.skillRow} ${selected.has(skill.id) ? css.skillRowSelected : ''}`}>
              <label className={css.skillSelect}>
                <input
                  type="checkbox"
                  checked={selected.has(skill.id)}
                  onChange={() => { toggleSelected(skill.id) }}
                  aria-label={`选择 ${skill.displayName}`}
                />
              </label>
              <div className={css.skillRowMain}>
                <button className={css.skillTitleButton} onClick={() => { void open(skill) }}>
                  <span className={css.skillCategory}>{skill.code || skill.reportGroup || skill.category}</span>
                  <strong>{skill.displayName}</strong>
                  <small>{skill.id}</small>
                </button>
                <p>{skill.description || '暂无技能说明'}</p>
                {skill.tags.length > 0 && (
                  <div className={css.skillTags}>
                    {skill.tags.slice(0, 5).map(tag => <span key={tag}>{tag}</span>)}
                  </div>
                )}
              </div>
              <div className={css.skillRowMeta}>
                <span>{skill.version ? `v${skill.version}` : `${skill.fileCount} 个文件`}</span>
                {(skill.procedureCount > 0 || skill.templateCount > 0) && (
                  <span>{skill.procedureCount} 项程序 · {skill.templateCount} 个模板</span>
                )}
                {skill.lastUpdated && <span>更新于 {skill.lastUpdated}</span>}
                <span data-installed={skill.installed || undefined}>{skill.installed ? '已安装' : '未安装'}</span>
                <button
                  className={skill.installed ? css.secondaryButton : css.primaryButton}
                  onClick={() => { void install(skill) }}
                  disabled={Boolean(busy)}
                >
                  {busy === skill.id ? '处理中…' : skill.installed ? '卸载' : '安装'}
                </button>
              </div>
            </article>
          ))}
        </section>
      </div>

      {loading && <div className={css.skillEmpty}><strong>正在读取本地技能库</strong><span>扫描技能包、官网说明、程序清单和安装状态…</span></div>}
      {!loading && !error && filtered.length === 0 && <div className={css.skillEmpty}>
        <strong>{skills.length === 0 ? '技能库暂时为空' : '没有匹配的技能'}</strong>
        <span>{skills.length === 0 ? '请确认便携包中包含 skill-library 后重新扫描。' : '尝试更换关键词或分类。'}</span>
      </div>}
      {!loading && error && <div className={css.skillEmpty}>
        <strong>技能库读取失败</strong>
        <span>请检查技能库路径或重新扫描；错误详情见上方提示。</span>
        <button className={css.secondaryButton} onClick={() => { void load() }}>重新读取</button>
      </div>}

      {detail && (
        <div className={css.detailOverlay} onClick={() => { setDetail(null) }}>
          <article className={css.detailPanel} onClick={(event) => { event.stopPropagation() }}>
            <header className={css.detailHeader}>
              <div>
                <span className={css.detailCode}>{text(site.code) || detail.meta.name || detail.id}</span>
                <h2>{text(site.title) || detail.meta.displayName || detail.meta.name || detail.id}</h2>
                <p>{text(site.description) || detail.meta.description || '暂无技能说明'}</p>
              </div>
              <div className={css.detailHeaderActions}>
                {(() => {
                  const row = skills.find(skill => skill.id === detail.id)
                  return row ? <button
                    className={row.installed ? css.secondaryButton : css.primaryButton}
                    onClick={() => { void install(row) }}
                    disabled={busy !== ''}
                  >{row.installed ? '卸载技能' : '安装到本机'}</button> : null
                })()}
                <button className={css.secondaryButton} onClick={() => { setDetail(null) }}>关闭</button>
              </div>
            </header>

            <div className={css.detailBody}>
              <section className={css.detailSummary}>
                <div><span>技能组</span><strong>{text(site.reportGroup) || text(site.reportGroupName) || detail.meta.category || '辅助工具'}</strong></div>
                <div><span>版本</span><strong>{text(site.version) || detail.meta.version || '—'}</strong></div>
                <div><span>风险等级</span><strong>{text(site.riskLevel) || '—'}</strong></div>
                <div><span>责任角色</span><strong>{text(site.ownerRole) || '—'}</strong></div>
                <div><span>程序 / 模板</span><strong>{procedures.length} / {templates.length}</strong></div>
                <div><span>最近更新</span><strong>{text(site.lastUpdated) || '—'}</strong></div>
              </section>

              {text(site.objectives) && <section className={css.detailBlock}>
                <h3>审计目标</h3>
                <p>{text(site.objectives)}</p>
              </section>}

              {hasDeliveryDetails && <section className={css.detailBlock}>
                <h3>底稿与交付要求</h3>
                <ul>
                  {text(site.dslName) && <li>程序名称：{text(site.dslName)}</li>}
                  {text(site.workpaperScope) && <li>底稿范围：{text(site.workpaperScope)}</li>}
                  {text(site.outputFormat) && <li>输出格式：{text(site.outputFormat)}</li>}
                  {text(qualityGate.required_coverage_pct) && <li>质量门：覆盖率 {text(qualityGate.required_coverage_pct)}%</li>}
                </ul>
              </section>}

              {logic.length > 0 && <section className={css.detailBlock}>
                <h3>核心审计逻辑</h3>
                <ul>{logic.map((item, index) => <li key={String(index)}>{item}</li>)}</ul>
              </section>}

              {steps.length > 0 && <section className={css.detailBlock}>
                <h3>执行步骤 <small>{steps.length} 步</small></h3>
                <ol className={css.stepList}>{steps.map((step, index) => <li key={String(index)}><span>{String(index + 1).padStart(2, '0')}</span><p>{text(step.text)}</p></li>)}</ol>
              </section>}

              <div className={css.detailColumns}>
                <section className={css.detailBlock}>
                  <h3>所需资料</h3>
                  {requiredDocs.length === 0
                    ? <p className={css.detailMuted}>未单独声明</p>
                    : <ul>{requiredDocs.map(item => <li key={item}>{item}</li>)}</ul>}
                </section>
                <section className={css.detailBlock}>
                  <h3>所需数据</h3>
                  {requiredData.length === 0
                    ? <p className={css.detailMuted}>未单独声明</p>
                    : <ul>{requiredData.map(item => <li key={item}>{item}</li>)}</ul>}
                </section>
              </div>

              {procedures.length > 0 && <section className={css.detailBlock}>
                <h3>审计程序清单 <small>{procedures.length} 项</small></h3>
                <ol className={css.procedureList}>
                  {procedures.map((procedure, index) => <li key={`${text(procedure.id)}-${String(index)}`}>
                    <span className={css.procedureIndex}>{text(procedure.id) || String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <strong>{text(procedure.name) || '未命名程序'}</strong>
                      <p>{[text(procedure.modeText), strings(procedure.tools).join(' · ')].filter(Boolean).join(' · ') || '未声明执行方式'}</p>
                    </div>
                  </li>)}
                </ol>
              </section>}

              <div className={css.detailColumns}>
                <section className={css.detailBlock}>
                  <h3>复核清单</h3>
                  {reviewChecklist.length === 0
                    ? <p className={css.detailMuted}>未单独声明</p>
                    : <ul>{reviewChecklist.map(item => <li key={item}>{item}</li>)}</ul>}
                </section>
                <section className={css.detailBlock}>
                  <h3>边界与限制</h3>
                  {[...boundaries, ...pitfalls].length === 0
                    ? <p className={css.detailMuted}>未单独声明</p>
                    : <ul>{[...boundaries, ...pitfalls].map(item => <li key={item}>{item}</li>)}</ul>}
                </section>
              </div>

              {verification.length > 0 && <section className={css.detailBlock}>
                <h3>验证要求</h3>
                <ul>{verification.map((item, index) => <li key={String(index)}>{text(item.text)}</li>)}</ul>
              </section>}

              {modules.length > 0 && <section className={css.detailBlock}>
                <h3>所属业务模块</h3>
                <div className={css.moduleChips}>
                  {modules.map((module, index) => (
                    <span key={String(index)}>{text(module.fullName) || text(module.name)}</span>
                  ))}
                </div>
              </section>}

              {templates.length > 0 && <section className={css.detailBlock}>
                <h3>随技能提供的模板</h3>
                <ul>{templates.map(item => <li key={item}>{item}</li>)}</ul>
              </section>}

              {changelog.length > 0 && <section className={css.detailBlock}>
                <h3>版本记录</h3>
                <ul>{changelog.map((item, index) => <li key={String(index)}>{text(item.date)} · {text(item.content)}</li>)}</ul>
              </section>}

              {(text(download.url) || detail.files.length > 0) && <section className={css.detailBlock}>
                <h3>网页与本地资源</h3>
                <div className={css.detailActions}>
                  {text(download.url) && <a className={css.secondaryButton} href={text(download.url)} target="_blank" rel="noreferrer">打开官网下载</a>}
                  <span>{detail.files.length} 个本地文件</span>
                </div>
                <details className={css.rawDetails}>
                  <summary>查看本地文件</summary>
                  <ul>{detail.files.map(file => <li key={file}>{file}</li>)}</ul>
                </details>
              </section>}

              <details className={css.rawDetails}>
                <summary>查看 SKILL.md 原始说明</summary>
                <pre>{detail.content}</pre>
              </details>
              {detail.readme && <details className={css.rawDetails}>
                <summary>查看 README</summary>
                <pre>{detail.readme}</pre>
              </details>}
            </div>
          </article>
        </div>
      )}
      <p className={css.footnote}>本机技能源：<code>{source || '尚未连接'}</code>{detail?.path && <> · <code>{detail.path}</code></>}</p>
    </div>
  )
}
