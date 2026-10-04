import { Tooltip } from 'antd'
import type { ReactNode } from 'react'

type SystemFieldProps = {
  label: string
  value: ReactNode
  hint?: string
}

/** Visually non-editable system-owned value (membership #, receipt #, totals). */
export function SystemField({ label, value, hint }: SystemFieldProps) {
  return (
    <div>
      <div className="system-label">
        <span className="material-symbols-outlined" style={{ fontSize: 12 }}>lock</span>
        {label}
        {hint ? (
          <Tooltip title={hint}>
            <span style={{ opacity: 0.7, textTransform: 'none', letterSpacing: 0, marginLeft: 3 }}>
              · {hint}
            </span>
          </Tooltip>
        ) : null}
      </div>
      <div
        className="system-field"
        style={{
          marginTop: 6,
          padding: '8px 12px',
          borderRadius: 8,
          border: '1px solid',
          minHeight: 40,
          display: 'flex',
          alignItems: 'center',
          fontWeight: 600,
          fontSize: 14,
        }}
      >
        {value || '—'}
      </div>
    </div>
  )
}

/** Neutral unknown state for nullable historical fields — not an error. */
export function UnknownTag() {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: 4,
        background: 'var(--clr-surface-low)',
        color: 'var(--clr-on-surface-variant)',
        fontSize: 11,
        fontFamily: 'var(--font-display)',
        fontWeight: 600,
        letterSpacing: '0.03em',
      }}
    >
      Unknown
    </span>
  )
}

export function TriStateDisplay({ value }: { value: boolean | null }) {
  if (value === null) return <UnknownTag />
  return value ? (
    <span className="pill pill-success">
      <span className="material-symbols-outlined" style={{ fontSize: 13, fontVariationSettings: "'FILL' 1" }}>check_circle</span>
      Yes
    </span>
  ) : (
    <span className="pill pill-neutral">
      <span className="material-symbols-outlined" style={{ fontSize: 13 }}>cancel</span>
      No
    </span>
  )
}

export function ApprovalBadge({ approved }: { approved: boolean }) {
  return approved ? (
    <span className="pill pill-success">
      <span className="material-symbols-outlined" style={{ fontSize: 13, fontVariationSettings: "'FILL' 1" }}>check_circle</span>
      Approved
    </span>
  ) : (
    <span className="pill pill-warning">
      <span className="material-symbols-outlined" style={{ fontSize: 13 }}>schedule</span>
      Pending Review
    </span>
  )
}
