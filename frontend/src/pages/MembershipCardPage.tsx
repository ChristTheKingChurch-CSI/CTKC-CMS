import { Button } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { api, headOfFamilyName } from '../api'
import type { Family } from '../api'

/**
 * Printable parish membership card.
 *
 * The QR encodes the plain membership number (e.g. "CTKC001") so a USB
 * keyboard-wedge scanner reads it straight into the receipt Identify field.
 * Only approved families have a membership number, so this page is reachable
 * only for them.
 */
export function MembershipCardPage() {
  const { id } = useParams()
  const [family, setFamily] = useState<Family | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .getFamily(Number(id))
      .then(async (f) => {
        setFamily(f)
        if (f.membership_number) {
          const dataUrl = await QRCode.toDataURL(f.membership_number, {
            margin: 1,
            width: 220,
            errorCorrectionLevel: 'M',
          })
          setQr(dataUrl)
        }
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [id])

  if (error) {
    return (
      <div style={{ padding: 24, background: 'var(--clr-error-bg)', borderRadius: 12, color: 'var(--clr-error)' }}>
        Could not load the family ({error}).
      </div>
    )
  }
  if (loading || !family) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--clr-on-surface-variant)' }}>Loading…</div>

  if (!family.membership_number) {
    return (
      <div className="surface-card" style={{ maxWidth: 520, margin: '0 auto', textAlign: 'center' }}>
        <h2 className="text-headline-md">No membership number yet</h2>
        <p className="page-subtitle">
          A membership card is issued once the family is approved and a membership number is assigned.
        </p>
        <Link to={`/families/${family.family_id}`} className="btn-secondary" style={{ textDecoration: 'none' }}>
          Back to family
        </Link>
      </div>
    )
  }

  return (
    <div>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Link to={`/families/${family.family_id}`} className="btn-ghost" style={{ textDecoration: 'none' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_back</span>
          Back to family
        </Link>
        <Button type="primary" onClick={() => window.print()}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>print</span>
          Print Card
        </Button>
      </div>

      <div className="receipt-paper" style={{ maxWidth: 520, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', borderBottom: '1px solid var(--clr-outline-variant)', paddingBottom: 12, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--clr-primary)' }}>church</span>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>Christ the King Church</strong>
          </div>
          <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)', letterSpacing: '0.06em' }}>
            PARISH MEMBERSHIP CARD
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
          {qr && <img src={qr} alt={`QR code for ${family.membership_number}`} width={180} height={180} />}
          <div style={{ minWidth: 200 }}>
            <div style={{ fontSize: 11, letterSpacing: '0.06em', color: 'var(--clr-on-surface-variant)', fontFamily: 'var(--font-display)' }}>
              FAMILY
            </div>
            <div className="text-headline-sm" style={{ marginBottom: 12 }}>{headOfFamilyName(family)}</div>
            <div style={{ fontSize: 11, letterSpacing: '0.06em', color: 'var(--clr-on-surface-variant)', fontFamily: 'var(--font-display)' }}>
              MEMBERSHIP NO.
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: 22, fontWeight: 700 }}>{family.membership_number}</div>
          </div>
        </div>

        <div style={{ marginTop: 20, paddingTop: 12, borderTop: '1px dashed var(--clr-outline-variant)', fontSize: 11, color: 'var(--clr-on-surface-variant)', textAlign: 'center' }}>
          Present this card when making contributions. The QR code can be scanned at the parish counter.
        </div>
      </div>
    </div>
  )
}
