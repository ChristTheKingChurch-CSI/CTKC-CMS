import { Button, Col, List, Row, Space } from 'antd'
import { useNavigate, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { api, formatInr } from '../api'
import type { Family, Receipt } from '../api'
import { ApprovalBadge } from '../components/SystemField'

export function DashboardPage() {
  const navigate = useNavigate()
  const [families, setFamilies] = useState<Family[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api.listFamilies(), api.listReceipts()])
      .then(([f, r]) => {
        setFamilies(f)
        setReceipts(r.slice(0, 5))
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [])

  const familyCount = families.length
  const memberCount = families.reduce((n, f) => n + f.members.length, 0)
  const pending = families.filter((f) => !f.is_approved).length
  const totalRevenue = receipts.reduce((s, r) => s + Number(r.total_amount), 0)

  if (error) {
    return (
      <div style={{ padding: 24, background: 'var(--clr-error-bg)', borderRadius: 12, color: 'var(--clr-error)' }}>
        Could not reach the API ({error}). Is the Django server running on port 8000?
      </div>
    )
  }

  return (
    <div>
      {/* ── Welcome banner ── */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: 16,
          boxShadow: 'var(--shadow-sm)',
          border: '1px solid var(--clr-surface-high)',
          padding: '24px 28px',
          marginBottom: 24,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div>
          <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--clr-on-surface-variant)' }}>
            Parish Office
          </p>
          <h1 className="text-headline-lg" style={{ margin: '0 0 6px', color: 'var(--clr-on-surface)' }}>
            Welcome back, Parish Office
          </h1>
          <p style={{ margin: 0, color: 'var(--clr-on-surface-variant)', fontSize: 14 }}>
            Family registry, approvals, and monthly contribution receipts overview.
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: 'var(--clr-surface-low)',
            padding: '10px 16px',
            borderRadius: 10,
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--clr-primary)' }}>
            calendar_today
          </span>
          <div>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--clr-on-surface-variant)' }}>
              Registry Date
            </p>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 600, color: 'var(--clr-on-surface)' }}>
              {new Date().toLocaleDateString('en-IN', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
            </p>
          </div>
        </div>
      </div>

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
            label: 'Recent Collections',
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

      {/* ── Quick actions ── */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: 12,
          border: '1px solid var(--clr-surface-high)',
          padding: '14px 20px',
          marginBottom: 24,
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 8 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-primary)' }}>bolt</span>
          <span className="text-title-md" style={{ color: 'var(--clr-on-surface)' }}>Quick Actions</span>
        </span>
        <Space wrap size={8}>
          <button className="btn-primary" onClick={() => navigate('/families/new')}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_add</span>
            Register Family
          </button>
          <button className="btn-secondary" onClick={() => navigate('/receipts/new')}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>qr_code_scanner</span>
            New Receipt
          </button>
          <button className="btn-ghost" onClick={() => navigate('/families')}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>folder_open</span>
            Browse Families
          </button>
        </Space>
      </div>

      {/* ── Recent receipts ── */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: 16,
          border: '1px solid var(--clr-surface-high)',
          boxShadow: 'var(--shadow-sm)',
          padding: '0',
          overflow: 'hidden',
          marginBottom: 24,
        }}
      >
        <div style={{ padding: '18px 24px 12px', borderBottom: '1px solid var(--clr-surface-container)' }}>
          <h2 className="text-headline-md" style={{ margin: '0 0 2px' }}>Recent Contribution Receipts</h2>
          <p style={{ margin: 0, color: 'var(--clr-on-surface-variant)', fontSize: 13 }}>
            Monthly subscriptions, funds, and offerings
          </p>
        </div>
        <List
          loading={loading}
          itemLayout="horizontal"
          dataSource={receipts}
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
                    <ApprovalBadge approved />
                  </span>
                }
                description={
                  <span style={{ color: 'var(--clr-on-surface-variant)', fontSize: 12 }}>
                    {item.membership_number ?? '—'} · {item.receipt_date} · {item.line_items.map((l) => l.category_name).join(', ')}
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
