// The composer remains in ConversationRoot so switching out of the blank-draft
// phase does not remount its textarea.

import type { ReactNode, RefObject } from 'react'
import {
  IconChevronDownOutlineRegular, IconFolderCloseRegular, IconFolderOpenRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { workspaceTitleOf } from '@deepseek-ai/dsh-util-workspace-path'
import type { ConversationContentProps } from '../contract/slots.ts'
import css from './HeroShell.module.css'

/** The owner's locale seat type, passed to hero chrome as a plain prop. */
type HeroTranslate = ConversationContentProps['t']

/**
 * Basename label for the workspace chip (the shared derivation);
 * separator-only paths echo the raw cwd.
 * @param cwd - workspace directory path (non-empty).
 * @returns chip label.
 */
export function workspaceLabel(cwd: string): string {
  const base = workspaceTitleOf(cwd)
  return base !== '' ? base : cwd
}

/**
 * The workspace chip (folder + label + chevron), always interactive: before
 * the first message the workspace stays switchable — picking another one
 * moves the New Session flow to that workspace's blank session. Without a
 * label the chip renders its placeholder state: closed folder + the
 * "Choose workspace" call to action.
 * @param props.label - chip label (see {@link workspaceLabel}); omitted → placeholder.
 * @param props.menuOpen - menu expansion echo.
 * @param props.onClick - menu toggle.
 * @returns the chip button element.
 */
export function WorkspaceChip({ buttonRef, label, menuOpen = false, onClick, t }: {
  buttonRef?: RefObject<HTMLButtonElement>
  label?: string | undefined
  menuOpen?: boolean
  onClick?: () => void
  t: HeroTranslate
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={css.workspace}
      aria-label={t('hero.chooseWorkspace')}
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      onClick={onClick}
    >
      {label === undefined
        ? <IconFolderCloseRegular className={css.folder} size={16} />
        : <IconFolderOpenRegular className={css.folder} size={16} />}
      <span className={css.workspaceLabel}>{label ?? t('hero.chooseWorkspace')}</span>
      <IconChevronDownOutlineRegular className={css.chevron} size={12} />
    </button>
  )
}

/** Hero chrome props. The workspace row rides the InputBar accessory hole, not here. */
export interface HeroShellProps {
  /** The owner's locale seat, passed down as a plain prop. */
  t: HeroTranslate
  /** Authorized renderer for the hero brand-mark slot. */
  renderSlot: ConversationContentProps['renderSlot']
  /** Text shown instead of the default headline and preview badge. */
  headline?: string | undefined
  /** Overlay content after the stack (modals). */
  children?: ReactNode
}

/** AuditOx fallback mark when the product brand plug-in is not mounted. */
function AuditHeroGlyph({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="44" height="44" rx="10" fill="#14547F" />
    <rect x="3" y="3" width="42" height="42" rx="9" fill="none" stroke="#FFFFFF" strokeOpacity=".16" />
    <path d="M10.3 17C10.3 12 13.6 8.4 17.5 8.4" stroke="#D7B46C" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M37.7 17C37.7 12 34.4 8.4 30.5 8.4" stroke="#D7B46C" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M15.8 15.1h16.4c2.1 0 3.8 1.6 3.8 3.8v8.4c0 6.1-5.4 11-12 11s-12-4.9-12-11v-8.4c0-2.2 1.7-3.8 3.8-3.8z" fill="#FFFFFF" />
    <path d="M18.9 25.9l4.1 4.1 8.1-8.4" stroke="#A8792A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="34.4" y="31.6" width="5.6" height="5.6" rx="1.2" fill="#B03A30" />
  </svg>
}
/**
 * Render the hero chrome (headline only; no composer, no workspace row).
 * @param props - see {@link HeroShellProps}.
 * @returns the centered hero element tree.
 */
export function HeroShell({ t, renderSlot, headline, children }: HeroShellProps) {
  const resolvedHeadline = headline ?? t('hero.headline')
  const auditoxHeadline = headline === undefined && resolvedHeadline === '开始一次可复核的审计'
  return (
    <div className={css.root} data-auditox-hero={auditoxHeadline || undefined}>
      <div className={css.stack}>
        <div className={css.headline}>
          {/* figma 34:10412: fish 34×25 leading the headline, gap 10. */}
          <span className={css.fishHitbox}>
            {renderSlot('conversation.hero.brand.mark', { size: 34, className: css.fish }, {
              fallback: <AuditHeroGlyph size={34} />,
            })}
          </span>
          <span className={css.titleGroup}>
            {/* Own element: keeps the headline text addressable apart from the badge. */}
            <span className={css.titleText} data-testid="hero-headline" aria-label={resolvedHeadline}>
              {auditoxHeadline ? (
                <>
                  <span>开始一次</span><span className={css.auditoxHeadlineAccent}>可复核</span><span>的审计</span>
                </>
              ) : resolvedHeadline}
            </span>
            {headline === undefined && <span className={css.previewBadge}>{t('hero.preview')}</span>}
          </span>
        </div>
        {auditoxHeadline && <p className={css.auditoxLead}>本地优先的审计工作台。让程序、证据、计算和复核判断，沿着一条可追溯的路径前进。</p>}
        {auditoxHeadline && <div className={css.auditoxPillars} aria-label="审计工作台原则">
          <span><b>01</b>证据可追溯</span>
          <span><b>02</b>程序可复算</span>
          <span><b>03</b>资料不离机</span>
        </div>}
        <div className={css.body}>
          {/* The composer remains mounted outside this component. */}
        </div>
      </div>
      {children}
    </div>
  )
}
