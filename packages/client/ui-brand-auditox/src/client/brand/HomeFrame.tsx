import type { ReactNode } from 'react'
import type { HeroFrameOwnerProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import css from './HomeFrame.module.css'

/** AuditOx workspace: one full-width command desk without a persistent side panel. */
export function AuditOxHomeFrame({ hero, children }: HeroFrameOwnerProps & { children: ReactNode }) {
  if (!hero) return <>{children}</>

  return (
    <div className={css.frame}>
      <div className={css.canvas} aria-hidden="true" />
      <main className={css.command} aria-label="审计任务工作区">
        <header className={css.commandMeta}>
          <div className={css.breadcrumb}>
            <span>项目总览</span>
            <i aria-hidden="true" />
            <strong>默认审计项目</strong>
          </div>
          <span className={css.workspaceMode}>证据工作区 · 本地</span>
        </header>
        {children}
      </main>
    </div>
  )
}
