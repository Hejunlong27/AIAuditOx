import type { ReactNode } from 'react'
import type { HeroFrameOwnerProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import css from './HomeFrame.module.css'

const STAGES = [
  ['01', '项目资料', '报表 · 账套 · 凭证'],
  ['02', '审计计划', '范围 · 风险 · 重要性'],
  ['03', '控制测试', '穿行 · 样本 · 偏差'],
  ['04', '实质程序', '测算 · 函证 · 调整'],
  ['05', '项目复核', '证据链 · 结论 · 报告'],
] as const

/** Clean AuditOx workspace backdrop: one workflow rail and the command surface. */
export function AuditOxHomeFrame({ hero, children }: HeroFrameOwnerProps & { children: ReactNode }) {
  return (
    <>
      {hero && <div className={css.canvas} aria-hidden="true">
        <div className={css.topRule}>
          <span>AIAUDITOX HARNESS</span>
          <span>LOCAL-FIRST AUDIT SYSTEM</span>
        </div>
        <section className={css.flow}>
          <header><strong>审计流程</strong><span>从项目资料到项目复核</span></header>
          <ol>
            {STAGES.map(([index, title, detail]) => <li key={index}>
              <span className={css.stageIndex}>{index}</span>
              <span className={css.stageCopy}><strong>{title}</strong><small>{detail}</small></span>
            </li>)}
          </ol>
        </section>
        <div className={css.privacy}><span />本地优先 · 数据不离开本机</div>
      </div>}
      {children}
    </>
  )
}
