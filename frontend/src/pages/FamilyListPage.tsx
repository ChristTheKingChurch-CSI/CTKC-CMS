import { Input, Select, Space, Table, Tag } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, formatInr, headOfFamilyName } from '../api'
import type { Family } from '../api'
import { ApprovalBadge } from '../components/SystemField'

export function FamilyListPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<string>(params.get('status') ?? 'all')
  const [families, setFamilies] = useState<Family[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listFamilies()
      .then(setFamilies)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [])

  const data = useMemo(() => {
    return families.filter((f) => {
      if (status === 'pending' && f.is_approved) return false
      if (status === 'approved' && !f.is_approved) return false
      const hay = [
        f.membership_number ?? '',
        f.address,
        headOfFamilyName(f),
        ...f.members.map((m) => m.name),
      ].join(' ').toLowerCase()
      return hay.includes(q.trim().toLowerCase())
    })
  }, [families, q, status])

  const columns = [
    {
      title: 'Membership #',
      dataIndex: 'membership_number',
      width: 140,
      render: (v: string | null) =>
        v ? (
          <code
            style={{
              background: 'var(--clr-surface-low)',
              color: 'var(--clr-on-surface-variant)',
              padding: '2px 7px',
              borderRadius: 4,
              fontWeight: 600,
              fontSize: 12,
              fontFamily: 'monospace',
            }}
          >
            {v}
          </code>
        ) : (
          <Tag
            style={{
              background: 'rgba(197,155,39,0.12)',
              border: 'none',
              color: '#735700',
              fontFamily: 'var(--font-display)',
              fontWeight: 600,
              fontSize: 11,
              letterSpacing: '0.03em',
            }}
          >
            Pending
          </Tag>
        ),
    },
    {
      title: 'Family & Household Head',
      key: 'head',
      render: (_: unknown, row: Family) => {
        const name = headOfFamilyName(row)
        const initials = name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: row.is_approved ? 'var(--clr-primary)' : '#c59b27',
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
              {initials}
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--clr-on-surface)' }}>
                {name}
              </div>
              <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
                {row.address.length > 80 ? `${row.address.slice(0, 80)}…` : row.address}
              </div>
            </div>
          </div>
        )
      },
    },
    {
      title: 'Members',
      key: 'members',
      width: 100,
      render: (_: unknown, row: Family) => (
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13 }}>
          {row.members.length} members
        </span>
      ),
    },
    {
      title: 'Monthly Subscription',
      dataIndex: 'subscription_amount',
      width: 160,
      render: (v: number | null) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--clr-on-surface)' }}>
          {v != null ? formatInr(Number(v)) : '—'}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'is_approved',
      width: 150,
      render: (v: boolean) => <ApprovalBadge approved={v} />,
    },
    {
      title: '',
      key: 'actions',
      width: 120,
      render: (_: unknown, row: Family) => (
        <Link
          to={`/families/${row.family_id}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '5px 12px',
            background: 'var(--clr-surface-low)',
            color: 'var(--clr-on-surface)',
            borderRadius: 6,
            fontFamily: 'var(--font-display)',
            fontWeight: 600,
            fontSize: 12,
            textDecoration: 'none',
            transition: 'background 0.15s',
          }}
        >
          Open
        </Link>
      ),
    },
  ]

  if (error) {
    return (
      <div style={{ padding: 24, background: 'var(--clr-error-bg)', borderRadius: 12, color: 'var(--clr-error)' }}>
        Could not reach the API ({error}). Is the Django server running on port 8000?
      </div>
    )
  }

  return (
    <div className="family-list-page">
      <header className="family-list-header surface-card">
        <div>
          <p className="family-list-kicker">
            <span className="material-symbols-outlined" aria-hidden="true">groups</span>
            Church registry
          </p>
          <h1 className="page-title">Family Records</h1>
          <p className="page-subtitle">Search and manage registered households and membership status.</p>
        </div>
        <div className="family-list-actions">
          <button className="btn-primary" onClick={() => navigate('/families/new')}>
            <span className="material-symbols-outlined" aria-hidden="true">person_add</span>
            Register New Family
          </button>
        </div>
      </header>

      {/* Summary stats */}
      <div className="family-list-stats">
        {[
          {
            icon: 'cottage',
            label: 'Total Registered',
            value: families.length,
          },
          {
            icon: 'verified_user',
            label: 'Verified & Active',
            value: families.filter((f) => f.is_approved).length,
          },
          {
            icon: 'assignment_late',
            label: 'Pending Review',
            value: families.filter((f) => !f.is_approved).length,
            warn: true,
          },
        ].map((s, i) => (
          <div
            key={i}
            className="family-list-stat surface-card"
          >
            <div>
              <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--clr-on-surface-variant)', fontWeight: 500 }}>{s.label}</p>
              <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: s.warn && (s.value as number) > 0 ? 'var(--clr-error)' : 'var(--clr-on-surface)', fontVariantNumeric: 'tabular-nums' }}>
                {s.value}
              </p>
            </div>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: s.warn && (s.value as number) > 0 ? 'var(--clr-error-bg)' : 'var(--clr-surface-low)',
                color: s.warn && (s.value as number) > 0 ? 'var(--clr-error)' : 'var(--clr-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{s.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="family-list-filters surface-card" role="search" aria-label="Filter family records">
        <Input
          allowClear
          prefix={<span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-on-surface-variant)' }}>search</span>}
          placeholder="Search by family name, head of household, or ID..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 'min(100%, 380px)', borderRadius: 10 }}
        />
        <Space wrap size={6}>
          <Select
            value={status}
            onChange={setStatus}
            style={{ width: 200 }}
            options={[
              { value: 'all', label: `All (${families.length})` },
              { value: 'approved', label: `Approved (${families.filter((f) => f.is_approved).length})` },
              { value: 'pending', label: `Pending (${families.filter((f) => !f.is_approved).length})` },
            ]}
          />
        </Space>
      </div>

      {/* Table */}
      <div className="family-list-table surface-card">
        <Table
          rowKey="family_id"
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={{ pageSize: 8, showSizeChanger: false, style: { padding: '12px 16px' } }}
          onRow={(row) => ({
            onClick: () => navigate(`/families/${row.family_id}`),
            style: { cursor: 'pointer' },
          })}
          style={{ borderRadius: 0 }}
        />
      </div>
    </div>
  )
}
