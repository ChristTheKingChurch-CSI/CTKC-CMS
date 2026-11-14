import { Button, Col, List, Row } from 'antd'
import { useNavigate, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import { api, formatInr } from '../api'
import type { Family, Receipt } from '../api'
import { useAuth } from '../auth'

export function DashboardPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [families, setFamilies] = useState<Family[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api.listFamilies(), api.listReceipts({ include_cancelled: true })])
      .then(([f, r]) => {
        setFamilies(f)
        setReceipts(r)
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [])

  const familyCount = families.length
  const memberCount = families.reduce((n, f) => n + f.members.length, 0)
  const pending = families.filter((f) => !f.is_approved).length
  const validReceipts = receipts.filter((receipt) => !receipt.is_cancelled)
  const thisYearReceipts = validReceipts.filter((receipt) => dayjs(receipt.receipt_date).year() === dayjs().year())
  const totalRevenue = thisYearReceipts.reduce((sum, receipt) => sum + Number(receipt.total_amount), 0)
  const monthTotals = Array.from({ length: 6 }, (_, index) => {
    const month = dayjs().startOf('month').subtract(5 - index, 'month')
    const amount = validReceipts
      .filter((receipt) => dayjs(receipt.receipt_date).isSame(month, 'month'))
      .reduce((sum, receipt) => sum + Number(receipt.total_amount), 0)
    return { label: month.format('MMM'), amount }
  })
  const peakMonth = Math.max(...monthTotals.map((month) => month.amount), 1)
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username || 'Church Office'

  if (error) {
    return (
      <div style={{ padding: 24, background: 'var(--clr-error-bg)', borderRadius: 12, color: 'var(--clr-error)' }}>
        Could not reach the API ({error}). Is the Django server running on port 8000?
      </div>
    )
  }

  return (
    <div className="dashboard-page">
      <header className="dashboard-heading">
        <div>
          <div className="dashboard-kicker"><span className="material-symbols-outlined" aria-hidden="true">grid_view</span> Church Office</div>
          <h1 className="page-title">Welcome back, {displayName}</h1>
          <p className="page-subtitle">A current view of the family registry and church contributions.</p>
        </div>
        <div className="dashboard-date">
          <span className="material-symbols-outlined" aria-hidden="true">calendar_today</span>
          <span>{dayjs().format('ddd, D MMM YYYY')}</span>
        </div>
      </header>

      {/* ── Stat tiles ── */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {[
          {
            icon: 'home',
            iconBg: 'var(--clr-surface-low)',
            iconColor: 'var(--clr-primary)',
            value: familyCount,
            label: 'Registered Families',
            delta: null,
          },
          {
            icon: 'groups',
            iconBg: 'var(--clr-surface-low)',
            iconColor: 'var(--clr-primary)',
            value: memberCount,
            label: 'Registered Members',
            delta: null,
          },
          {
            icon: 'schedule',
            iconBg: pending > 0 ? 'var(--clr-error-bg)' : 'var(--clr-success-bg)',
            iconColor: pending > 0 ? 'var(--clr-error)' : 'var(--clr-success)',
            value: pending,
            label: 'Pending Approvals',
            delta: pending > 0 ? 'Requires review' : 'All cleared',
            deltaColor: pending > 0 ? 'var(--clr-error)' : 'var(--clr-success-text)',
          },
          {
            icon: 'payments',
            iconBg: 'rgba(197,155,39,0.12)',
            iconColor: 'var(--clr-gold)',
            value: formatInr(totalRevenue),
            label: 'Collections this year',
            delta: null,
          },
        ].map((tile, i) => (
          <Col xs={24} sm={12} lg={6} key={i}>
            <div className="stat-tile">
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <p className="stat-label" style={{ margin: 0 }}>{tile.label}</p>
                <div
                  className="stat-icon"
                  style={{ background: tile.iconBg, color: tile.iconColor, flexShrink: 0 }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{tile.icon}</span>
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <div className="stat-value">{tile.value}</div>
                {tile.delta && (
                  <p style={{ margin: '4px 0 0', fontSize: 12, fontWeight: 500, color: tile.deltaColor }}>
                    {tile.delta}
                  </p>
                )}
              </div>
            </div>
          </Col>
        ))}
      </Row>

      <section className="dashboard-actions" aria-label="Quick actions">
        <span className="dashboard-section-title">Quick actions</span>
        <div className="dashboard-actions-buttons">
          <Button type="primary" onClick={() => navigate('/families/new')}>
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>person_add</span> Register family
          </Button>
          <Button className="dashboard-gold-button" onClick={() => navigate('/receipts/new')}>
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>qr_code_scanner</span> New receipt
          </Button>
          <Button onClick={() => navigate('/families')}>
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>groups</span> Browse families
          </Button>
        </div>
      </section>

      <section className="dashboard-trend surface-card" aria-labelledby="dashboard-trend-title">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-section-kicker">Stewardship</p>
            <h2 id="dashboard-trend-title">Collections over time</h2>
          </div>
          <span className="dashboard-period">Last 6 months</span>
        </div>
        <div className="dashboard-chart" role="img" aria-label={`Monthly receipt totals for the last six months: ${monthTotals.map((month) => `${month.label} ${formatInr(month.amount)}`).join(', ')}`}>
          {monthTotals.map((month) => (
            <div className="dashboard-chart-column" key={month.label}>
              <span className="dashboard-chart-value">{month.amount ? formatInr(month.amount) : '—'}</span>
              <div className="dashboard-chart-track">
                <div
                  className="dashboard-chart-bar"
                  style={{ height: `${month.amount ? Math.max(8, (month.amount / peakMonth) * 100) : 3}%` }}
                />
              </div>
              <span className="dashboard-chart-label">{month.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Recent receipts ── */}
      <div
          className="dashboard-receipts surface-card"
      >
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-section-kicker">Ledger</p>
            <h2 id="recent-receipts-title">Recent contribution receipts</h2>
            <p className="dashboard-section-description">Latest issued church receipts</p>
          </div>
          <div>
            <Button type="link" onClick={() => navigate('/receipts')}>View all</Button>
            <Button type="link" onClick={() => navigate('/receipts/new')}>Issue receipt</Button>
          </div>
        </div>
        <List
          loading={loading}
          itemLayout="horizontal"
          dataSource={receipts.slice(0, 5)}
          locale={{ emptyText: 'No receipts issued yet — collect the first one from the receipt flow.' }}
          style={{ padding: '4px 8px' }}
          renderItem={(item) => (
            <List.Item
              style={{ padding: '10px 16px', borderRadius: 8 }}
              actions={[
                <span
                  key="amt"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 700,
                    fontSize: 15,
                    color: 'var(--clr-on-surface)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatInr(Number(item.total_amount))}
                </span>,
                <Button
                  key="print"
                  type="text"
                  size="small"
                  icon={<span className="material-symbols-outlined" style={{ fontSize: 18 }}>print</span>}
                  style={{ color: 'var(--clr-on-surface-variant)' }}
                  aria-label={`Print receipt ${item.receipt_number}`}
                  title={`Print receipt ${item.receipt_number}`}
                  onClick={() => window.open(`/receipts/${item.receipt_id}/print`, '_blank', 'noopener,noreferrer')}
                />,
              ]}
            >
              <List.Item.Meta
                avatar={
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      background: 'var(--clr-primary)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 700,
                      fontSize: 13,
                      flexShrink: 0,
                    }}
                  >
                    {(item.head_of_family_name ?? '?')
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                }
                title={
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--clr-on-surface)' }}>
                      {item.head_of_family_name ?? '—'}
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-body)',
                        fontSize: 12,
                        color: 'var(--clr-on-surface-variant)',
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 500,
                      }}
                    >
                      {item.receipt_number}
                    </span>
                  </span>
                }
                description={
                  <span style={{ color: 'var(--clr-on-surface-variant)', fontSize: 12 }}>
                    {item.membership_number ?? '—'} · {item.receipt_date} · {item.line_items.map((l) => l.category_name).join(', ')}{item.is_cancelled ? ' · Cancelled' : ''}
                  </span>
                }
              />
            </List.Item>
          )}
        />
      </div>

      {/* ── Pending link ── */}
      {pending > 0 && (
        <div
          style={{
            background: 'var(--clr-error-bg)',
            border: '1px solid rgba(186,26,26,0.2)',
            borderRadius: 10,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--clr-error)' }}>warning</span>
          <span style={{ color: 'var(--clr-error)', fontSize: 14, fontWeight: 500, flex: 1 }}>
            {pending} famil{pending > 1 ? 'ies' : 'y'} awaiting approval
          </span>
          <Link to="/families?status=pending" style={{ color: 'var(--clr-error)', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>
            Review queue →
          </Link>
        </div>
      )}
    </div>
  )
}
