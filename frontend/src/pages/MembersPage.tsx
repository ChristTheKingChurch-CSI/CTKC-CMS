import { Button, DatePicker, Input, Select, Space, Table } from 'antd'
import type { Dayjs } from 'dayjs'
import dayjs from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, apiErrorText } from '../api'
import type { Celebration, DirectoryMember } from '../api'

type Show = 'all' | Celebration

const SHOW_OPTIONS: { value: Show; label: string }[] = [
  { value: 'all', label: 'All members' },
  { value: 'birthday', label: 'Birthdays' },
  { value: 'anniversary', label: 'Wedding anniversaries' },
]

/** Weeks run Monday to Sunday, the same as on the server. */
function mondayOf(day: Dayjs): Dayjs {
  return day.startOf('day').subtract((day.day() + 6) % 7, 'day')
}

function weekLabel(monday: Dayjs): string {
  const sunday = monday.add(6, 'day')
  if (monday.month() === sunday.month()) return `${monday.format('D')}–${sunday.format('D MMM YYYY')}`
  if (monday.year() === sunday.year()) return `${monday.format('D MMM')} – ${sunday.format('D MMM YYYY')}`
  return `${monday.format('D MMM YYYY')} – ${sunday.format('D MMM YYYY')}`
}

function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

const formatDate = (v: string | null) => (v ? dayjs(v).format('DD MMM YYYY') : '—')

export function MembersPage() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [monday, setMonday] = useState<Dayjs>(() => mondayOf(dayjs()))
  const [members, setMembers] = useState<DirectoryMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300)
    return () => clearTimeout(timer)
  }, [q])

  const celebration = show === 'all' ? undefined : show
  const filters = useMemo(() => ({
    search: debouncedQ.trim() || undefined,
    celebration,
    week_start: celebration ? monday.format('YYYY-MM-DD') : undefined,
  }), [debouncedQ, celebration, monday])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    api.listMembers(filters)
      .then((rows) => { if (active) setMembers(rows) })
      .catch((e) => { if (active) setError(apiErrorText(e)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters])

  const thisWeek = mondayOf(dayjs())
  const [oneOccasion, manyOccasions] = show === 'birthday'
    ? ['birthday', 'birthdays']
    : ['wedding anniversary', 'wedding anniversaries']
  const countText = celebration
    ? `${members.length} ${members.length === 1 ? oneOccasion : manyOccasions} · ${weekLabel(monday)}`
    : `${members.length} member${members.length === 1 ? '' : 's'}`

  const baseColumns = [
    {
      title: 'Name',
      key: 'name',
      render: (_: unknown, row: DirectoryMember) => (
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--clr-on-surface)' }}>{row.name}</div>
          <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>{row.relationship_name}</div>
        </div>
      ),
    },
    {
      title: 'Family',
      key: 'family',
      render: (_: unknown, row: DirectoryMember) => (
        <Link to={`/families/${row.family_id}`} onClick={(e) => e.stopPropagation()} style={{ color: 'inherit' }}>
          <div style={{ fontSize: 13, color: 'var(--clr-on-surface)' }}>{row.head_of_family_name ?? '—'}</div>
          <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>{row.membership_number ?? 'Pending approval'}</div>
        </Link>
      ),
    },
  ]

  const columns = celebration
    ? [
        {
          title: 'Day',
          dataIndex: 'occasion_date',
          width: 150,
          render: (v: string | null) => (v ? dayjs(v).format('ddd, D MMM') : '—'),
        },
        ...baseColumns,
        {
          title: show === 'birthday' ? 'Date of birth' : 'Date of wedding',
          key: 'date',
          width: 150,
          render: (_: unknown, row: DirectoryMember) => formatDate(show === 'birthday' ? row.dob : row.dow),
        },
        {
          title: '',
          key: 'years',
          width: 170,
          render: (_: unknown, row: DirectoryMember) =>
            row.years === null || row.years <= 0
              ? '—'
              : show === 'birthday' ? `Turns ${row.years}` : `${ordinal(row.years)} anniversary`,
        },
      ]
    : [
        ...baseColumns,
        { title: 'Date of birth', dataIndex: 'dob', width: 150, render: formatDate },
        { title: 'Date of wedding', dataIndex: 'dow', width: 150, render: formatDate },
      ]

  const emptyText = celebration
    ? `No ${manyOccasions} recorded for ${weekLabel(monday)}.`
    : debouncedQ ? 'No members match this search.' : 'No members yet.'

  return (
    <div className="family-list-page">
      <header className="family-list-header surface-card">
        <div>
          <p className="family-list-kicker">
            <span className="material-symbols-outlined" aria-hidden="true">badge</span>
            Church directory
          </p>
          <h1 className="page-title">Members</h1>
          <p className="page-subtitle">Every active member, with birthdays and wedding anniversaries by week.</p>
        </div>
      </header>

      <div className="family-list-filters surface-card" role="search" aria-label="Filter members">
        <Input
          allowClear
          prefix={<span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-on-surface-variant)' }}>search</span>}
          placeholder="Search by name..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 'min(100%, 320px)', borderRadius: 10 }}
        />
        <Space wrap size={6}>
          <Select<Show>
            aria-label="Show"
            style={{ width: 210 }}
            value={show}
            onChange={setShow}
            options={SHOW_OPTIONS}
          />
          {celebration && (
            <>
              <Button
                aria-label="Previous week"
                icon={<span className="material-symbols-outlined" style={{ fontSize: 18 }}>chevron_left</span>}
                onClick={() => setMonday(monday.subtract(7, 'day'))}
              />
              <DatePicker
                allowClear={false}
                inputReadOnly
                aria-label="Week"
                value={monday}
                format={(value) => `Week of ${weekLabel(mondayOf(value))}`}
                onChange={(value) => value && setMonday(mondayOf(value))}
                style={{ width: 230 }}
              />
              <Button
                aria-label="Next week"
                icon={<span className="material-symbols-outlined" style={{ fontSize: 18 }}>chevron_right</span>}
                onClick={() => setMonday(monday.add(7, 'day'))}
              />
              {!monday.isSame(thisWeek, 'day') && (
                <Button type="link" onClick={() => setMonday(thisWeek)}>This week</Button>
              )}
            </>
          )}
        </Space>
      </div>

      <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--clr-on-surface-variant)' }} aria-live="polite">
        {loading ? 'Loading…' : countText}
      </p>

      {error && (
        <div style={{ padding: 16, marginBottom: 16, background: 'var(--clr-error-bg)', borderRadius: 12, color: 'var(--clr-error)' }}>
          Could not load members ({error}).
        </div>
      )}

      <div className="family-list-table surface-card">
        <Table
          rowKey="member_id"
          columns={columns}
          dataSource={members}
          loading={loading}
          locale={{ emptyText }}
          pagination={{ pageSize: 25, showSizeChanger: false, hideOnSinglePage: true, style: { padding: '12px 16px' } }}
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
