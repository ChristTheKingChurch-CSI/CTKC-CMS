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
    <div>
      {/* Header */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: 16,
          border: '1px solid var(--clr-surface-high)',
          boxShadow: 'var(--shadow-sm)',
          padding: '24px 28px',
          marginBottom: 20,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div>
          <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--clr-gold)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 13, verticalAlign: 'middle', marginRight: 4 }}>groups</span>
            Family Registry
          </p>
          <h1 className="page-title">Family Records</h1>
          <p className="page-subtitle">
            Search, manage, and verify all registered households.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-ghost">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>file_download</span>
            Export Roster
          </button>
          <button className="btn-primary" onClick={() => navigate('/families/new')}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_add</span>
            Register New Family
          </button>
        </div>
      </div>

      {/* Summary stats */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          marginBottom: 20,
        }}
      >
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
            style={{
              background: '#ffffff',
              border: '1px solid var(--clr-surface-high)',
              borderRadius: 12,
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div>
              <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--clr-on-surface-variant)', fontWeight: 500 }}>{s.label}</p>
              <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: s.warn && (s.value as number) > 0 ? 'var(--clr-error)' : 'var(--clr-on-surface)', fontVariantNumeric: 'tabular-nums' }}>
                {s.value}
              </p>
            </div>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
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
      <div
        style={{
          background: '#ffffff',
          border: '1px solid var(--clr-surface-high)',
          borderRadius: 12,
          padding: '14px 20px',
          marginBottom: 4,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Input
          allowClear
          prefix={<span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-on-surface-variant)' }}>search</span>}
          placeholder="Search by family name, head of household, or ID..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 340, borderRadius: 8 }}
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
      <div
        style={{
          background: '#ffffff',
          borderRadius: 12,
          border: '1px solid var(--clr-surface-high)',
          boxShadow: 'var(--shadow-sm)',
          overflow: 'hidden',
        }}
      >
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
