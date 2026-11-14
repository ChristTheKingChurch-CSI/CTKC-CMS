import { Button, DatePicker, Input, Select, Spin, message } from 'antd'
import type { InputRef } from 'antd'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { api, apiErrorText, formatInr, headOfFamilyName } from '../api'
import type { ContributionCategory, Family, Receipt, Treasurer } from '../api'
import { PrintableReceipt, printReceiptVoucher } from '../components/PrintableReceipt'

const parameterInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid var(--clr-surface-high)',
  background: 'var(--clr-surface-low)',
  color: 'var(--clr-on-surface)',
  fontFamily: 'var(--font-display)',
  fontSize: 13,
  outline: 'none',
}

function findSubscriptionCategory(categories: ContributionCategory[]) {
  return categories.find((c) =>
    c.name.toLowerCase().includes('subscription') || c.name.toLowerCase().includes('monthly')
  )
}

/** Whole months covered by a YYYY-MM range, or 0 when the range is incomplete or backwards. */
function monthsInPeriod(from: string, to: string) {
  if (!from || !to) return 0
  return Math.max(0, dayjs(`${to}-01`).diff(dayjs(`${from}-01`), 'month') + 1)
}

function StepIndicator({ current }: { current: number }) {
  const steps = [
    { n: 1, label: 'Identify', sub: 'CTKC lookup' },
    { n: 2, label: 'Enter Ledger', sub: 'Active Form' },
    { n: 3, label: 'Review', sub: 'Verification' },
    { n: 4, label: 'Issue Receipt', sub: 'Print & Complete' },
  ]
  return (
    <nav className="receipt-flow-progress" aria-label="Progress" style={{ maxWidth: 640, margin: '0 auto 24px' }}>
      <ol style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', listStyle: 'none', padding: 0, margin: 0 }}>
        {steps.map((s, i) => {
          const done = current > s.n
          const active = current === s.n
          return (
            <li key={s.n} style={{ display: 'flex', alignItems: 'center', gap: 8, flex: i < steps.length - 1 ? 1 : '0 0 auto' }}>
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 600,
                  fontSize: 13,
                  background: done ? 'var(--clr-surface-container)' : active ? 'var(--clr-primary)' : 'var(--clr-surface-container-high)',
                  color: done || active ? '#fff' : 'var(--clr-on-surface-variant)',
                  boxShadow: active ? '0 0 0 3px rgba(30,34,56,0.15)' : 'none',
                  flexShrink: 0,
                  transition: 'all 0.2s',
                }}
              >
                {done ? (
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span>
                ) : s.n}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: active ? 700 : 600, color: active ? 'var(--clr-on-surface)' : 'var(--clr-on-surface-variant)', lineHeight: 1.3 }}>
                  {s.label}
                </span>
                <span style={{ fontSize: 10, color: 'var(--clr-on-surface-variant)', lineHeight: 1.2, marginTop: 1 }}>
                  {s.sub}
                </span>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function IdentifyStep({ onSelect }: { onSelect: (f: Family) => void }) {
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<InputRef>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const performLookup = async (q: string) => {
    const trimmed = q.trim()
    if (!trimmed) return
    setSearching(true)
    setError(null)
    try {
      const f = await api.lookupFamily(trimmed)
      onSelect(f)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('404') || msg.includes('Not found')) {
        setError(`No active family found with membership number “${trimmed}”. Make sure the family is registered and approved.`)
      } else {
        setError(msg)
      }
    } finally {
      setSearching(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    performLookup(query)
  }

  return (
    <div className="receipt-lookup-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--clr-primary)' }}>search</span>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--clr-on-surface)' }}>
          Identify Contributor
        </span>
      </div>
      <p style={{ fontSize: 13, color: 'var(--clr-on-surface-variant)', margin: '0 0 16px' }}>
        Enter the assigned CTKC membership number or scan the family's membership card QR code.
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 10 }}>
        <Input
          ref={inputRef}
          autoComplete="off"
          placeholder="Membership number (e.g. CTKC001)"
          prefix={<span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--clr-on-surface-variant)' }}>pin</span>}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          size="large"
          style={{ flex: 1, fontFamily: 'monospace', fontSize: 15 }}
        />
        <Button type="primary" htmlType="submit" size="large" loading={searching} style={{ minWidth: 110 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 16, verticalAlign: 'middle', marginRight: 4 }}>search</span>
          Lookup
        </Button>
      </form>

      {error && (
        <div style={{ marginTop: 14, padding: '10px 14px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 8, fontSize: 13, color: 'var(--clr-error)' }}>
          {error}
        </div>
      )}

      <div style={{ marginTop: 16, fontSize: 12, color: 'var(--clr-on-surface-variant)', lineHeight: 1.5 }}>
        Tip: Case-insensitive matching is supported (e.g. <code style={{ fontFamily: 'monospace', background: 'var(--clr-surface-low)', padding: '2px 5px', borderRadius: 4 }}>ctkc001</code> resolves to <code style={{ fontFamily: 'monospace', background: 'var(--clr-surface-low)', padding: '2px 5px', borderRadius: 4 }}>CTKC001</code>).
      </div>
    </div>
  )
}

function SelectedFamilyBar({ family, onClear }: { family: Family; onClear: () => void }) {
  const initials = (headOfFamilyName(family).split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()) || '—'

  return (
    <div
      style={{
        background: 'var(--clr-surface-card)',
        border: '1px solid var(--clr-surface-high)',
        borderLeft: '4px solid var(--clr-gold)',
        borderRadius: 12,
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        marginBottom: 20,
        flexWrap: 'wrap',
      }}
      className="receipt-selected-family"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0, flex: 1 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: '50%',
            background: 'var(--clr-primary)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: 15,
            flexShrink: 0,
          }}
        >
          {initials}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--clr-on-surface)' }}>
              {headOfFamilyName(family)}
            </span>
            {family.membership_number && (
              <span style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: 12, padding: '2px 8px', background: 'var(--clr-surface-low)', borderRadius: 4, color: 'var(--clr-on-surface-variant)' }}>
                {family.membership_number}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)', marginTop: 3 }}>
            {family.address}
          </div>
        </div>
      </div>
      <Button icon={<span className="material-symbols-outlined" style={{ fontSize: 15, verticalAlign: 'middle' }}>swap_horiz</span>} onClick={onClear}>
        Switch Family
      </Button>
    </div>
  )
}

interface LedgerFormProps {
  family: Family
  categories: ContributionCategory[]
  treasurers: Treasurer[]
  ledgerAmounts: Record<number, number>
  setLedgerAmounts: React.Dispatch<React.SetStateAction<Record<number, number>>>
  selectedTreasurerId: number | null
  setSelectedTreasurerId: (id: number | null) => void
  receiptDate: string
  paymentMode: string
  setPaymentMode: (m: string) => void
  periodFrom: string
  periodTo: string
  onPeriodChange: (from: string, to: string) => void
  remarks: string
  setRemarks: (r: string) => void
  onReview: () => void
}

function LedgerForm({
  categories,
  treasurers,
  ledgerAmounts,
  setLedgerAmounts,
  selectedTreasurerId,
  setSelectedTreasurerId,
  receiptDate,
  paymentMode,
  setPaymentMode,
  periodFrom,
  periodTo,
  onPeriodChange,
  remarks,
  setRemarks,
  onReview,
}: LedgerFormProps) {
  const grandTotal = useMemo(() => {
    return Object.values(ledgerAmounts).reduce((acc, val) => acc + (Number(val) || 0), 0)
  }, [ledgerAmounts])

  const selectedTreasurer = treasurers.find((t) => t.treasurer_id === selectedTreasurerId)
  const subscriptionCategory = findSubscriptionCategory(categories)
  const subscriptionAmount = subscriptionCategory ? ledgerAmounts[subscriptionCategory.category_id] || 0 : 0
  const periodMissing = subscriptionAmount > 0 && monthsInPeriod(periodFrom, periodTo) === 0

  const handleAmountChange = (catId: number, rawVal: string) => {
    const val = Math.max(0, parseInt(rawVal, 10) || 0)
    setLedgerAmounts((prev) => ({ ...prev, [catId]: val }))
  }

  const addAmount = (catId: number, delta: number) => {
    setLedgerAmounts((prev) => ({
      ...prev,
      [catId]: Math.max(0, (prev[catId] || 0) + delta),
    }))
  }

  const resetAll = () => {
    setLedgerAmounts({})
  }

  return (
    <div className="receipt-ledger-layout">
      {/* Left: Ledger items */}
      <div className="receipt-panel receipt-ledger-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--clr-on-surface)', margin: '0 0 4px' }}>
              Stewardship Ledger Heads
            </h2>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
              Allocate contribution amounts across active church accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAll}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 12, fontFamily: 'var(--font-display)', fontWeight: 600, color: 'var(--clr-error)' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>restart_alt</span>
            Reset All
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {categories.map((cat) => {
            const amt = ledgerAmounts[cat.category_id] || 0
            return (
              <div
                key={cat.category_id}
                className={`receipt-ledger-line${amt > 0 ? ' active' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 16px',
                  background: amt > 0 ? 'var(--clr-surface-card)' : 'var(--clr-surface-low)',
                  borderRadius: 10,
                  border: amt > 0 ? '1px solid var(--clr-primary)' : '1px solid var(--clr-surface-container)',
                  transition: 'all 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--clr-surface-container)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-primary)' }}>receipt_long</span>
                  </div>
                  <div>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--clr-on-surface)' }}>
                      {cat.name}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className="ledger-quick-btn" onClick={() => addAmount(cat.category_id, 100)}>+100</button>
                    <button type="button" className="ledger-quick-btn" onClick={() => addAmount(cat.category_id, 500)}>+500</button>
                    <button type="button" className="ledger-quick-btn" onClick={() => addAmount(cat.category_id, 1000)}>+1k</button>
                  </div>
                  <div style={{ position: 'relative', width: 120 }}>
                    <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 14, fontFamily: 'var(--font-display)', fontWeight: 600, color: 'var(--clr-on-surface-variant)' }}>₹</span>
                    <input
                      type="number"
                      min={0}
                      value={amt === 0 ? '' : amt}
                      placeholder="0"
                      onChange={(e) => handleAmountChange(cat.category_id, e.target.value)}
                      style={{
                        width: '100%',
                        padding: '6px 10px 6px 24px',
                        textAlign: 'right',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 600,
                        fontSize: 14,
                        background: 'var(--clr-surface-card)',
                        border: '1px solid var(--clr-surface-high)',
                        borderRadius: 6,
                        color: 'var(--clr-on-surface)',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Right: Treasurer, Date & Summary */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="receipt-panel receipt-parameters-panel">
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--clr-on-surface)', margin: '0 0 14px' }}>
            Receipt Parameters
          </h3>

          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--clr-on-surface)', marginBottom: 6 }}>
              Receipt Date
            </label>
            <input type="date" value={receiptDate} disabled style={parameterInputStyle} />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--clr-on-surface)', marginBottom: 6 }}>
              Signing Treasurer
            </label>
            <Select
              style={{ width: '100%' }}
              placeholder="Select active treasurer"
              value={selectedTreasurerId}
              onChange={setSelectedTreasurerId}
              options={treasurers.map((t) => ({ label: t.name, value: t.treasurer_id }))}
            />
            {selectedTreasurer?.signature_url && (
              <div style={{ marginTop: 8, padding: 8, background: 'var(--clr-surface-low)', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={api.fileUrl(selectedTreasurer.signature_url) || ''}
                  alt="Signature"
                  style={{ maxHeight: 32, maxWidth: 100, objectFit: 'contain' }}
                />
                <span style={{ fontSize: 11, color: 'var(--clr-on-surface-variant)' }}>Signature on file</span>
              </div>
            )}
          </div>

          {subscriptionAmount > 0 && (
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--clr-on-surface)', marginBottom: 6 }}>
                Subscription Period (From – To)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
                <DatePicker
                  picker="month"
                  format="MMM YYYY"
                  aria-label="Subscription period from"
                  allowClear={false}
                  inputReadOnly
                  value={periodFrom ? dayjs(`${periodFrom}-01`) : null}
                  onChange={(d) => onPeriodChange(d ? d.format('YYYY-MM') : '', periodTo)}
                  style={{ width: '100%' }}
                />
                <DatePicker
                  picker="month"
                  format="MMM YYYY"
                  aria-label="Subscription period to"
                  allowClear={false}
                  inputReadOnly
                  value={periodTo ? dayjs(`${periodTo}-01`) : null}
                  disabledDate={(d) => Boolean(periodFrom) && d.isBefore(dayjs(`${periodFrom}-01`), 'month')}
                  onChange={(d) => onPeriodChange(periodFrom, d ? d.format('YYYY-MM') : '')}
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--clr-on-surface)', marginBottom: 6 }}>
              Remarks
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              style={{ ...parameterInputStyle, resize: 'vertical' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--clr-on-surface)', marginBottom: 6 }}>
              Payment Mode
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              {['Cash', 'UPI / QR', 'Cheque', 'Bank Transfer'].map((mode) => {
                const isSelected = paymentMode === mode
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontFamily: 'var(--font-display)',
                      fontWeight: 600,
                      background: isSelected ? 'var(--clr-primary)' : 'var(--clr-surface-low)',
                      color: isSelected ? '#fff' : 'var(--clr-on-surface)',
                      border: '1px solid ' + (isSelected ? 'var(--clr-primary)' : 'var(--clr-surface-container)'),
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    {mode}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Grand Total & Issue action */}
        <div className="receipt-panel receipt-total-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
            <span style={{ fontSize: 12, fontFamily: 'var(--font-display)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--clr-on-surface-variant)' }}>
              Total Collection
            </span>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--clr-gold)' }}>
              {formatInr(grandTotal)}
            </span>
          </div>

          <Button
            type="primary"
            size="large"
            block
            disabled={grandTotal <= 0 || !selectedTreasurerId || periodMissing}
            onClick={onReview}
            style={{ height: 44, fontSize: 14, fontWeight: 700 }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18, verticalAlign: 'middle', marginRight: 6 }}>verified</span>
            Review &amp; Issue Receipt
          </Button>

          {(!selectedTreasurerId || grandTotal <= 0 || periodMissing) && (
            <div style={{ marginTop: 8, fontSize: 11, color: 'var(--clr-on-surface-variant)', textAlign: 'center' }}>
              {!selectedTreasurerId
                ? 'Select a treasurer to proceed'
                : grandTotal <= 0
                  ? 'Enter at least one contribution amount'
                  : 'Choose a valid subscription period'}
            </div>
          )}
        </div>
      </div>

      <style>{`
        .ledger-quick-btn {
          padding: 4px 8px;
          background: var(--clr-surface-card);
          border: 1px solid var(--clr-surface-high);
          border-radius: 6px;
          font-family: var(--font-display);
          font-size: 11px;
          font-weight: 600;
          color: var(--clr-on-surface);
          cursor: pointer;
          transition: background 0.15s;
        }
        .ledger-quick-btn:hover {
          background: var(--clr-surface-low);
          border-color: var(--clr-primary);
        }
      `}</style>
    </div>
  )
}

interface ReviewModalProps {
  family: Family
  categories: ContributionCategory[]
  treasurers: Treasurer[]
  ledgerAmounts: Record<number, number>
  selectedTreasurerId: number
  receiptDate: string
  paymentMode: string
  periodFrom: string
  periodTo: string
  remarks: string
  submitting: boolean
  onConfirm: () => void
  onClose: () => void
}

function ReviewModal({
  family,
  categories,
  treasurers,
  ledgerAmounts,
  selectedTreasurerId,
  receiptDate,
  paymentMode,
  periodFrom,
  periodTo,
  remarks,
  submitting,
  onConfirm,
  onClose,
}: ReviewModalProps) {
  const treasurer = treasurers.find((t) => t.treasurer_id === selectedTreasurerId)
  const items = categories
    .filter((c) => (ledgerAmounts[c.category_id] || 0) > 0)
    .map((c) => ({
      category: c.name,
      amount: ledgerAmounts[c.category_id],
    }))

  const grandTotal = items.reduce((sum, item) => sum + item.amount, 0)
  const subscriptionCategory = findSubscriptionCategory(categories)
  const hasSubscription = Boolean(subscriptionCategory && (ledgerAmounts[subscriptionCategory.category_id] || 0) > 0)

  return (
    <div className="receipt-review-overlay">
      <div className="receipt-review-modal">
        {/* Header */}
        <div className="receipt-review-header">
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18, letterSpacing: '0.04em' }}>
            CHRIST THE KING CHURCH
          </div>
          <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
            Church Roll &amp; Church Stewardship Voucher
          </div>
        </div>

        {/* Content */}
        <div className="receipt-review-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, paddingBottom: 16, borderBottom: '1px dashed #cbd5e1', fontSize: 13 }}>
            <div>
              <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>Contributor</span>
              <strong style={{ fontSize: 14 }}>{headOfFamilyName(family)}</strong>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{family.membership_number || 'Unapproved'}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>Date &amp; Mode</span>
              <div>{dayjs(receiptDate).format('DD MMM YYYY')}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{paymentMode}</div>
            </div>
          </div>

          {hasSubscription && (
            <div style={{ marginTop: 16, fontSize: 13 }}>
              <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>Subscription Period</span>
              {dayjs(`${periodFrom}-01`).format('MMM YYYY')} – {dayjs(`${periodTo}-01`).format('MMM YYYY')}
            </div>
          )}

          <div style={{ margin: '16px 0' }}>
            <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>
              Allocations
            </span>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 0', color: '#334155' }}>{it.category}</td>
                    <td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 600, fontFamily: 'monospace' }}>
                      {formatInr(it.amount)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td style={{ padding: '12px 0 4px', fontWeight: 700, fontSize: 15 }}>Total Stewardship</td>
                  <td style={{ padding: '12px 0 4px', textAlign: 'right', fontWeight: 800, fontSize: 17, color: 'var(--clr-gold)' }}>
                    {formatInr(grandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {remarks.trim() && (
            <div style={{ fontSize: 13 }}>
              <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>Remarks</span>
              {remarks.trim()}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px dashed #cbd5e1' }}>
            <div>
              <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>Signing Treasurer</span>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{treasurer?.name}</div>
            </div>
            {treasurer?.signature_url && (
              <img
                src={api.fileUrl(treasurer.signature_url) || ''}
                alt="Treasurer signature"
                style={{ maxHeight: 36, maxWidth: 120, objectFit: 'contain' }}
              />
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="receipt-review-actions">
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="primary" loading={submitting} onClick={onConfirm} style={{ fontWeight: 700 }}>
            Confirm &amp; Issue Receipt
          </Button>
        </div>
      </div>
    </div>
  )
}

function ReceiptSuccess({ receipt, onReset }: { receipt: Receipt; onReset: () => void }) {
  return (
    <div className="receipt-success-card">
      <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
        <span className="material-symbols-outlined" style={{ fontSize: 32 }}>check_circle</span>
      </div>

      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--clr-on-surface)', margin: '0 0 6px' }}>
        Receipt Successfully Issued
      </h2>
      <div style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 700, color: 'var(--clr-primary)', marginBottom: 12 }}>
        {receipt.receipt_number}
      </div>
      <p style={{ fontSize: 13, color: 'var(--clr-on-surface-variant)', margin: '0 0 24px' }}>
        The receipt has been recorded into the canonical church ledger for {receipt.head_of_family_name || 'the family'}.
      </p>

      {/* Printable Receipt Paper */}
      <PrintableReceipt receipt={receipt} />

      <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
        <Button size="large" onClick={() => void printReceiptVoucher()}>
          <span className="material-symbols-outlined" style={{ fontSize: 18, verticalAlign: 'middle', marginRight: 6 }}>print</span>
          Print Receipt
        </Button>
        <Button type="primary" size="large" onClick={onReset}>
          <span className="material-symbols-outlined" style={{ fontSize: 18, verticalAlign: 'middle', marginRight: 6 }}>add</span>
          Issue Another Receipt
        </Button>
      </div>

    </div>
  )
}

export function ReceiptFlowPage() {
  const [step, setStep] = useState(1)
  const [family, setFamily] = useState<Family | null>(null)
  const [categories, setCategories] = useState<ContributionCategory[]>([])
  const [treasurers, setTreasurers] = useState<Treasurer[]>([])
  const [loadingInitial, setLoadingInitial] = useState(true)

  const [ledgerAmounts, setLedgerAmounts] = useState<Record<number, number>>({})
  const [selectedTreasurerId, setSelectedTreasurerId] = useState<number | null>(null)
  const receiptDate = dayjs().format('YYYY-MM-DD')
  const [paymentMode, setPaymentMode] = useState<string>('Cash')
  const [periodFrom, setPeriodFrom] = useState('')
  const [periodTo, setPeriodTo] = useState('')
  const [remarks, setRemarks] = useState('')

  const [showReview, setShowReview] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // Blocks a second click that lands before the button has re-rendered as busy.
  const issuingRef = useRef(false)
  const [issuedReceipt, setIssuedReceipt] = useState<Receipt | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      api.contributionCategories().catch(() => [] as ContributionCategory[]),
      api.treasurers().catch(() => [] as Treasurer[]),
    ])
      .then(([cats, trs]) => {
        if (!active) return
        setCategories(cats)
        setTreasurers(trs)
        if (trs.length > 0) {
          setSelectedTreasurerId(trs[0].treasurer_id)
        }
      })
      .finally(() => {
        if (active) setLoadingInitial(false)
      })
    return () => { active = false }
  }, [])

  const handleSelectFamily = (f: Family) => {
    setFamily(f)
    setStep(2)
    setPeriodFrom('')
    setPeriodTo('')
  }

  const handlePeriodChange = (from: string, to: string) => {
    setPeriodFrom(from)
    setPeriodTo(to)
  }

  const handleClearFamily = () => {
    setFamily(null)
    setLedgerAmounts({})
    setRemarks('')
    setStep(1)
  }

  const handleConfirmIssue = async () => {
    if (!family || !selectedTreasurerId || issuingRef.current) return
    const line_items = Object.entries(ledgerAmounts)
      .map(([catId, amount]) => ({
        category_id: Number(catId),
        amount: Number(amount),
      }))
      .filter((li) => li.amount > 0)

    if (line_items.length === 0) {
      message.error('At least one contribution line item must have an amount.')
      return
    }

    const subCat = findSubscriptionCategory(categories)
    const hasSubscription = line_items.some((li) => li.category_id === subCat?.category_id)

    issuingRef.current = true
    setSubmitting(true)
    try {
      const created = await api.createReceipt({
        family_id: family.family_id,
        treasurer_id: selectedTreasurerId,
        payment_mode: paymentMode,
        remarks: remarks.trim() || null,
        period_from: hasSubscription ? `${periodFrom}-01` : null,
        period_to: hasSubscription ? dayjs(`${periodTo}-01`).endOf('month').format('YYYY-MM-DD') : null,
        line_items,
      })
      setIssuedReceipt(created)
      setShowReview(false)
      setStep(4)
      message.success(`Receipt ${created.receipt_number} issued successfully!`)
    } catch (e) {
      message.error(apiErrorText(e))
    } finally {
      issuingRef.current = false
      setSubmitting(false)
    }
  }

  const handleResetFlow = () => {
    setFamily(null)
    setLedgerAmounts({})
    setIssuedReceipt(null)
    setRemarks('')
    setStep(1)
  }

  if (loadingInitial) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div className="page-shell receipt-flow-page">
      <header className="receipt-page-heading">
        <div className="dashboard-kicker"><span className="material-symbols-outlined" aria-hidden="true">volunteer_activism</span> Church Finance</div>
        <h1 className="page-title">Collect a contribution</h1>
        <p className="page-subtitle">Identify the family, allocate the contribution, review, and issue a receipt.</p>
      </header>
      <StepIndicator current={step} />

      {step === 1 && (
        <IdentifyStep onSelect={handleSelectFamily} />
      )}

      {step === 2 && family && (
        <>
          <SelectedFamilyBar family={family} onClear={handleClearFamily} />
          <LedgerForm
            family={family}
            categories={categories}
            treasurers={treasurers}
            ledgerAmounts={ledgerAmounts}
            setLedgerAmounts={setLedgerAmounts}
            selectedTreasurerId={selectedTreasurerId}
            setSelectedTreasurerId={setSelectedTreasurerId}
            receiptDate={receiptDate}
            paymentMode={paymentMode}
            setPaymentMode={setPaymentMode}
            periodFrom={periodFrom}
            periodTo={periodTo}
            onPeriodChange={handlePeriodChange}
            remarks={remarks}
            setRemarks={setRemarks}
            onReview={() => setShowReview(true)}
          />
        </>
      )}

      {showReview && family && selectedTreasurerId && (
        <ReviewModal
          family={family}
          categories={categories}
          treasurers={treasurers}
          ledgerAmounts={ledgerAmounts}
          selectedTreasurerId={selectedTreasurerId}
          receiptDate={receiptDate}
          paymentMode={paymentMode}
          periodFrom={periodFrom}
          periodTo={periodTo}
          remarks={remarks}
          submitting={submitting}
          onConfirm={handleConfirmIssue}
          onClose={() => setShowReview(false)}
        />
      )}

      {step === 4 && issuedReceipt && (
        <ReceiptSuccess receipt={issuedReceipt} onReset={handleResetFlow} />
      )}
    </div>
  )
}
