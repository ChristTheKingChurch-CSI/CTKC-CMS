import dayjs from 'dayjs'
import { api, formatInr } from '../api'
import type { Receipt } from '../api'
import { ChurchLogo } from './ChurchLogo'

export async function printReceiptVoucher() {
  const images = Array.from(document.querySelectorAll<HTMLImageElement>('.printable-receipt img'))
  await Promise.all(images.map((image) => image.decode().catch(() => undefined)))
  await document.fonts?.ready
  window.print()
}

export function PrintableReceipt({ receipt }: { receipt: Receipt }) {
  return (
    <>
      <div className="printable-receipt" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 24, textAlign: 'left', color: '#1e293b', marginBottom: 24 }}>
        {receipt.is_cancelled && (
          <div style={{ border: '2px solid #ba1a1a', borderRadius: 6, color: '#ba1a1a', padding: '6px 10px', marginBottom: 14, fontSize: 12 }}>
            <strong>CANCELLED</strong>{receipt.cancellation_reason ? ` — ${receipt.cancellation_reason}` : ''}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #0f172a', paddingBottom: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <ChurchLogo className="receipt-logo" />
            <div>
            <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '0.04em' }}>CHRIST THE KING CHURCH</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>Official Membership Contribution Voucher</div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 700, fontFamily: 'monospace', fontSize: 14 }}>{receipt.receipt_number}</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>{dayjs(receipt.receipt_date).format('DD MMM YYYY')}</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 14 }}>
          <div>
            <span style={{ color: '#64748b' }}>Received with thanks from:</span>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{receipt.head_of_family_name}</div>
            <div style={{ color: '#64748b' }}>Membership ID: {receipt.membership_number || '—'}</div>
            {receipt.payment_mode && <div style={{ color: '#64748b' }}>Payment Mode: {receipt.payment_mode}</div>}
            {receipt.period_from && receipt.period_to && (
              <div style={{ color: '#64748b' }}>
                Subscription Period: {dayjs(receipt.period_from).format('MMM YYYY')} – {dayjs(receipt.period_to).format('MMM YYYY')}
                {receipt.payment_timing ? ` (${receipt.payment_timing})` : ''}
              </div>
            )}
          </div>
          <div style={{ textAlign: 'right', maxWidth: 220 }}>
            <span style={{ color: '#64748b' }}>Address:</span>
            <div style={{ color: '#334155' }}>{receipt.address}</div>
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 14 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left', color: '#64748b' }}>
              <th style={{ padding: '6px 0' }}>Description</th>
              <th style={{ padding: '6px 0', textAlign: 'right' }}>Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {(receipt.line_items || []).map((item) => (
              <tr key={item.line_item_id ?? `${item.category_id}-${item.category_name}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '6px 0' }}>{item.category_name}</td>
                <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 600, fontFamily: 'monospace' }}>
                  {formatInr(Number(item.amount))}
                </td>
              </tr>
            ))}
            <tr>
              <td style={{ padding: '10px 0 4px', fontWeight: 700 }}>Total Paid</td>
              <td style={{ padding: '10px 0 4px', textAlign: 'right', fontWeight: 800, fontSize: 15 }}>
                {formatInr(Number(receipt.total_amount))}
              </td>
            </tr>
          </tbody>
        </table>

        {receipt.remarks && (
          <div style={{ fontSize: 12, marginBottom: 14 }}>
            <span style={{ color: '#64748b' }}>Remarks:</span> {receipt.remarks}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 10, borderTop: '1px dashed #cbd5e1', fontSize: 11 }}>
          <div style={{ color: '#64748b' }}>
            Treasurer: <strong>{receipt.treasurer_name}</strong>
          </div>
          {receipt.signature_url && (
            <img
              src={api.fileUrl(receipt.signature_url) || ''}
              alt="Treasurer signature"
              style={{ maxHeight: 32, maxWidth: 100, objectFit: 'contain' }}
            />
          )}
        </div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .printable-receipt, .printable-receipt * { visibility: visible; }
          .printable-receipt {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
          }
        }
      `}</style>
    </>
  )
}