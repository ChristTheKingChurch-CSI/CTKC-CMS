import { Button, DatePicker, Input, Select, Space, Switch, Table, Tag } from 'antd'
import type { Dayjs } from 'dayjs'
import dayjs from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, apiErrorText, formatInr } from '../api'
import type { ContributionCategory, Receipt, ReceiptFilters, ReceiptSummary, Treasurer } from '../api'

const PAYMENT_MODES = ['Cash', 'UPI / QR', 'Cheque', 'Bank Transfer']

function Stat({ icon, label, value, note }: { icon: string; label: string; value: string | number; note?: string }) {
  return (
    <div className="family-list-stat surface-card">
      <div>
        <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--clr-on-surface-variant)', fontWeight: 500 }}>{label}</p>
        <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--clr-on-surface)', fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </p>
        {note && <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>{note}</p>}
      </div>
      <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--clr-surface-low)', color: 'var(--clr-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{icon}</span>
      </div>
    </div>
  )
}

export function ReceiptListPage() {
  const navigate = useNavigate()

  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [dates, setDates] = useState<[Dayjs | null, Dayjs | null] | null>(null)
  const [treasurer, setTreasurer] = useState<number | undefined>()
  const [paymentMode, setPaymentMode] = useState<string | undefined>()
  const [category, setCategory] = useState<number | undefined>()
  const [month, setMonth] = useState<Dayjs | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)

  const [treasurers, setTreasurers] = useState<Treasurer[]>([])
  const [categories, setCategories] = useState<ContributionCategory[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [summary, setSummary] = useState<ReceiptSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300)
    return () => clearTimeout(timer)
  }, [q])

  useEffect(() => {
    Promise.all([
      api.listTreasurers(true).catch(() => [] as Treasurer[]),
      api.contributionCategories().catch(() => [] as ContributionCategory[]),
    ]).then(([trs, cats]) => {
      setTreasurers(trs)
      setCategories(cats)
    })
  }, [])

  const filters = useMemo<ReceiptFilters>(() => ({
    q: debouncedQ.trim() || undefined,
    date_from: dates?.[0]?.format('YYYY-MM-DD'),
    date_to: dates?.[1]?.format('YYYY-MM-DD'),
    treasurer,
    payment_mode: paymentMode,
    category,
    month: month?.format('YYYY-MM'),
    include_cancelled: showCancelled || undefined,
  }), [debouncedQ, dates, treasurer, paymentMode, category, month, showCancelled])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([api.listReceipts(filters), api.receiptSummary(filters)])
      .then(([rows, totals]) => {
        if (!active) return
        setReceipts(rows)
        setSummary(totals)
      })
      .catch((e) => { if (active) setError(apiErrorText(e)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters])

  const filtersActive = Boolean(q || dates || treasurer || paymentMode || category || month || showCancelled)
  const clearFilters = () => {
    setQ('')
    setDebouncedQ('')
    setDates(null)
    setTreasurer(undefined)
    setPaymentMode(undefined)
    setCategory(undefined)
    setMonth(null)
    setShowCancelled(false)
  }

  const columns = [
    {
      title: 'Receipt',
      key: 'receipt_number',
      width: 150,
      render: (_: unknown, row: Receipt) => (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <code style={{ background: 'var(--clr-surface-low)', color: 'var(--clr-on-surface-variant)', padding: '2px 7px', borderRadius: 4, fontWeight: 600, fontSize: 12, fontFamily: 'monospace' }}>
            {row.receipt_number}
          </code>
          {row.is_cancelled && <Tag color="error" style={{ margin: 0, fontSize: 11 }}>Cancelled</Tag>}
        </span>
      ),
    },
    {
      title: 'Date',
      dataIndex: 'receipt_date',
      width: 120,
      render: (v: string) => dayjs(v).format('DD MMM YYYY'),
    },
    {
      title: 'Family',
      key: 'family',
      render: (_: unknown, row: Receipt) => (
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--clr-on-surface)' }}>
            {row.head_of_family_name ?? '—'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>{row.membership_number ?? '—'}</div>
        </div>
      ),
    },
    {
      title: 'Months covered',
      key: 'period',
      width: 190,
      render: (_: unknown, row: Receipt) =>
        row.period_from && row.period_to ? (
          <div>
            <div style={{ fontSize: 13 }}>
              {dayjs(row.period_from).format('MMM YYYY')} – {dayjs(row.period_to).format('MMM YYYY')}
            </div>
            {row.payment_timing && (
              <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>{row.payment_timing}</div>
            )}
          </div>
        ) : '—',
    },
    {
      title: 'Amount',
      dataIndex: 'total_amount',
      width: 120,
      align: 'right' as const,
      render: (v: number, row: Receipt) => (
        <span
          style={{
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 600,
            color: row.is_cancelled ? 'var(--clr-on-surface-variant)' : 'var(--clr-on-surface)',
            textDecoration: row.is_cancelled ? 'line-through' : 'none',
          }}
        >
          {formatInr(Number(v))}
        </span>
      ),
    },
    { title: 'Mode', dataIndex: 'payment_mode', width: 130, render: (v: string | null) => v ?? '—' },
    { title: 'Treasurer', dataIndex: 'treasurer_name', width: 150 },
    {
      title: '',
      key: 'actions',
      width: 150,
      render: (_: unknown, row: Receipt) => (
        <Space size={6} onClick={(e) => e.stopPropagation()}>
          <Link
            to={`/receipts/${row.receipt_id}/print?print=0`}
            style={{ display: 'inline-flex', alignItems: 'center', padding: '5px 12px', background: 'var(--clr-surface-low)', color: 'var(--clr-on-surface)', borderRadius: 6, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 12, textDecoration: 'none' }}
          >
            View
          </Link>
          <Button
            type="text"
            size="small"
            icon={<span className="material-symbols-outlined" style={{ fontSize: 18 }}>print</span>}
            style={{ color: 'var(--clr-on-surface-variant)' }}
            aria-label={`Print receipt ${row.receipt_number}`}
            title={`Print receipt ${row.receipt_number}`}
            onClick={() => window.open(`/receipts/${row.receipt_id}/print`, '_blank', 'noopener,noreferrer')}
          />
        </Space>
      ),
    },
  ]

  return (
    <div className="family-list-page">
      <header className="family-list-header surface-card">
        <div>
          <p className="family-list-kicker">
            <span className="material-symbols-outlined" aria-hidden="true">receipt_long</span>
            Church finance
          </p>
          <h1 className="page-title">Receipts</h1>
          <p className="page-subtitle">Search, filter and review every receipt that has been issued.</p>
        </div>
        <div className="family-list-actions">
          <button className="btn-primary" onClick={() => navigate('/receipts/new')}>
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            New Receipt
          </button>
        </div>
      </header>

      <div className="family-list-stats">
        <Stat icon="receipt_long" label="Receipts shown" value={summary?.count ?? '—'} />
        <Stat
          icon="payments"
          label="Total collected"
          value={summary ? formatInr(Number(summary.total_amount)) : '—'}
          note={summary && summary.cancelled_not_counted > 0 ? `${summary.cancelled_not_counted} cancelled not counted` : undefined}
        />
      </div>

      <div className="family-list-filters surface-card" role="search" aria-label="Filter receipts">
        <Input
          allowClear
          prefix={<span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-on-surface-variant)' }}>search</span>}
          placeholder="Search by family, membership number or receipt number..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 'min(100%, 380px)', borderRadius: 10 }}
        />
        <Space wrap size={6}>
          <DatePicker.RangePicker
            allowClear
            inputReadOnly
            format="DD MMM YYYY"
            value={dates}
            onChange={(value) => setDates(value ? [value[0], value[1]] : null)}
          />
          <DatePicker
            picker="month"
            allowClear
            inputReadOnly
            format="MMM YYYY"
            placeholder="Months covered"
            value={month}
            onChange={setMonth}
          />
          <Select
            allowClear
            placeholder="Treasurer"
            style={{ width: 160 }}
            value={treasurer}
            onChange={setTreasurer}
            options={treasurers.map((t) => ({ value: t.treasurer_id, label: t.is_active ? t.name : `${t.name} (archived)` }))}
          />
          <Select
            allowClear
            placeholder="Payment mode"
            style={{ width: 150 }}
            value={paymentMode}
            onChange={setPaymentMode}
            options={PAYMENT_MODES.map((mode) => ({ value: mode, label: mode }))}
          />
          <Select
            allowClear
            placeholder="Category"
            style={{ width: 180 }}
            value={category}
            onChange={setCategory}
            options={categories.map((c) => ({ value: c.category_id, label: c.name }))}
          />
          <Space size={6}>
            <Switch checked={showCancelled} onChange={setShowCancelled} aria-label="Show cancelled receipts" />
            <span style={{ fontSize: 13 }}>Show cancelled</span>
          </Space>
          {filtersActive && <Button type="link" onClick={clearFilters}>Clear filters</Button>}
        </Space>
      </div>

      {error && (
        <div style={{ padding: 16, marginBottom: 16, background: 'var(--clr-error-bg)', borderRadius: 12, color: 'var(--clr-error)' }}>
          Could not load receipts ({error}).
        </div>
      )}

      <div className="family-list-table surface-card">
        <Table
          rowKey="receipt_id"
          columns={columns}
          dataSource={receipts}
          loading={loading}
          locale={{ emptyText: filtersActive ? 'No receipts match these filters.' : 'No receipts issued yet.' }}
          pagination={{ pageSize: 25, showSizeChanger: false, style: { padding: '12px 16px' } }}
          onRow={(row) => ({
            onClick: () => navigate(`/receipts/${row.receipt_id}/print?print=0`),
            style: { cursor: 'pointer' },
          })}
          style={{ borderRadius: 0 }}
        />
      </div>
    </div>
  )
}
