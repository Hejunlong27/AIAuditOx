import { useMemo, useSyncExternalStore } from 'react'
import type { ILayout, MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { AuditOxBrandMark } from './brand/Brand.tsx'
import css from './ShellHeader.module.css'

const MODELS_PANEL = 'auditox-models' as MainPanelId
const SKILLS_PANEL = 'auditox-skills' as MainPanelId
const TOOLS_PANEL = 'auditox-tools' as MainPanelId
const SCHEDULES_PANEL = 'schedules' as MainPanelId

const NAVIGATION = [
  { id: 'workbench', panel: null, label: '审计工作台', eyebrow: 'WORKBENCH', icon: 'workspace' },
  { id: 'models', panel: MODELS_PANEL, label: '本地模型', eyebrow: 'LOCAL AI', icon: 'model' },
  { id: 'skills', panel: SKILLS_PANEL, label: '技能中心', eyebrow: 'SKILLS', icon: 'skill' },
  { id: 'tools', panel: TOOLS_PANEL, label: '通用工具', eyebrow: 'TOOLS', icon: 'tools' },
  { id: 'automation', panel: SCHEDULES_PANEL, label: '审计自动化', eyebrow: 'AUTOMATION', icon: 'automation' },
] as const

function NavigationIcon({ kind }: { kind: 'workspace' | 'model' | 'skill' | 'tools' | 'automation' }) {
  if (kind === 'model') return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="4.25" y="4.25" width="11.5" height="11.5" rx="3" stroke="currentColor" strokeWidth="1.3" />
    <path d="M7.2 1.8v2.1M12.8 1.8v2.1M7.2 16.1v2.1M12.8 16.1v2.1M1.8 7.2h2.1M1.8 12.8h2.1M16.1 7.2h2.1M16.1 12.8h2.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <path d="m7.3 10 1.7 1.7 3.7-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
  if (kind === 'tools') return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M3 5.2h14M3 10h14M3 14.8h8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    <circle cx="7" cy="5.2" r="1.8" fill="currentColor" />
    <circle cx="12.5" cy="10" r="1.8" fill="currentColor" />
    <circle cx="15" cy="14.8" r="1.8" fill="currentColor" />
  </svg>
  if (kind === 'automation') return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="7.1" stroke="currentColor" strokeWidth="1.3" />
    <path d="M10 5.8v4.6l3.2 1.9M2.8 5.1h3.3M2.8 5.1v3.3M17.2 14.9h-3.3M17.2 14.9v-3.3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
  if (kind === 'skill') return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M10 2.2 11.6 7l4.8 1.6-4.8 1.6L10 15l-1.6-4.8L3.6 8.6 8.4 7 10 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    <path d="m15.3 13.2.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1Z" fill="currentColor" opacity=".72" />
  </svg>
  return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2.6" y="2.6" width="6" height="6" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <rect x="11.4" y="2.6" width="6" height="6" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <rect x="2.6" y="11.4" width="6" height="6" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="m13.4 11.5 3.2 3.2m0-3.2-3.2 3.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
}

/** Product-global navigation and status bar, independent from the DSH sidebar shell. */
export function AuditOxShellHeader({ layout }: { layout: ILayout }) {
  const subscribe = useMemo(() => (listener: () => void) => layout.panelInfo.subscribe(listener), [layout])
  const getSnapshot = useMemo(() => () => layout.panelInfo.getSnapshot(), [layout])
  const panel = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return <header className={css.header}>
    <div className={css.brand}>
      <span className={css.mark}><AuditOxBrandMark size={32} /></span>
      <span className={css.wordmark}>
        <strong>审小牛</strong>
        <small>AIAUDITOX HARNESS</small>
      </span>
    </div>
    <nav className={css.navigation} aria-label="审小牛功能导航">
      {NAVIGATION.map(item => <button
        key={item.id}
        type="button"
        className={css.navItem}
        data-active={panel.activePanelId === item.panel || undefined}
        aria-current={panel.activePanelId === item.panel ? 'page' : undefined}
        onClick={() => { layout.selectPanel(item.panel) }}
      >
        <span className={css.navIcon}><NavigationIcon kind={item.icon} /></span>
        <span className={css.navCopy}><strong>{item.label}</strong><small>{item.eyebrow}</small></span>
      </button>)}
    </nav>
    <div className={css.status}>
      <span className={css.localStatus}><i aria-hidden="true" />本地数据</span>
      <span className={css.mode}>AUDIT MODE</span>
    </div>
  </header>
}
