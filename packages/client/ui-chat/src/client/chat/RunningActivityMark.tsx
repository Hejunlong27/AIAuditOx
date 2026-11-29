/** Compact AuditOx activity indicator for a running Chat Turn. */
import css from './ChatView.module.css'

/** Render a decorative audit pulse; label text owns the accessible status. */
export function RunningActivityMark() {
  return <span className={css.runningIcon} aria-hidden="true">
    <svg className={css.runningActivityRing} viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="5.25" stroke="currentColor" strokeWidth="1.1" opacity=".22" />
      <path d="M8 2.75A5.25 5.25 0 0 1 13.25 8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
    </svg>
    <svg className={css.runningActivityCheck} viewBox="0 0 16 16" fill="none">
      <path d="m5.1 8.1 1.9 1.9 3.9-4.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
}
