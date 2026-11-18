import { Button } from 'antd'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { api, headOfFamilyName } from '../api'
import type { ContributionCategory, Family } from '../api'
import { ChurchLogo } from '../components/ChurchLogo'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The printed card is exactly this size; the print page is set to match. */
const PAGE_RULE = '@page { size: 175mm 105mm; margin: 0; }'

type CardProps = {
  family: Family
  qr: string | null
  categories: ContributionCategory[]
}

/**
 * The card itself, drawn in millimetres: header with the QR code, then one row
 * per contribution category against January to December, and a row of boxes
 * for the treasurer to sign each month.
 */
function Card({ family, qr, categories }: CardProps) {
  return (
    <div className="membership-card">
      <div className="membership-card-head">
        <div className="membership-card-brand">
          <ChurchLogo className="membership-card-brand-logo" />
          <div>
            <div className="membership-card-church">Christ the King Church</div>
            <div className="membership-card-kicker">MEMBERSHIP CARD</div>
          </div>
        </div>
        <div className="membership-card-details">
          <div>
            <span className="membership-card-label">FAMILY</span>
            <span className="membership-card-value">{headOfFamilyName(family)}</span>
          </div>
          <div>
            <span className="membership-card-label">MEMBERSHIP NO.</span>
            <span className="membership-card-value membership-card-number">{family.membership_number}</span>
          </div>
          <div>
            <span className="membership-card-label">YEAR</span>
            <span className="membership-card-blank" />
          </div>
        </div>
        {qr && <img className="membership-card-qr" src={qr} alt={`QR code for ${family.membership_number}`} />}
      </div>

      <table className="membership-card-grid">
        <colgroup>
          <col className="membership-card-col-category" />
          {MONTHS.map((m) => <col key={m} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Contribution</th>
            {MONTHS.map((m) => <th scope="col" key={m}>{m}</th>)}
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.category_id}>
              <th scope="row">{c.name}</th>
              {MONTHS.map((m) => <td key={m} />)}
            </tr>
          ))}
          <tr className="membership-card-sign-row">
            <th scope="row">Treasurer's signature</th>
            {MONTHS.map((m) => <td key={m} />)}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/**
 * Printable church membership card (175 mm × 105 mm, landscape).
 *
 * The QR encodes the plain membership number (e.g. "CTKC001") so a USB
 * keyboard-wedge scanner reads it straight into the receipt Identify field.
 * Only approved families have a membership number, so this page is reachable
 * only for them.
 */
export function MembershipCardPage() {
  const { id } = useParams()
  const [family, setFamily] = useState<Family | null>(null)
  const [categories, setCategories] = useState<ContributionCategory[]>([])
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.getFamily(Number(id)), api.contributionCategories()])
      .then(async ([f, cats]) => {
        setFamily(f)
        setCategories(cats)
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

  const card = <Card family={family} qr={qr} categories={categories} />

  return (
    <div>
      <style>{PAGE_RULE}</style>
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

      <div className="membership-card-screen no-print">{card}</div>

      {/* The printed copy sits outside the app layout, so nothing else lands on the page. */}
      {createPortal(<div className="membership-card-print">{card}</div>, document.body)}
    </div>
  )
}
