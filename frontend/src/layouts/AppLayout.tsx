import { Layout, Popconfirm, Tooltip } from 'antd'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useMemo } from 'react'
import { useAuth } from '../auth'

const { Sider, Content } = Layout

type NavItem = {
  key: string
  icon: string
  label: string
  badge?: string
  badgeColor?: string
}

const navItems: NavItem[] = [
  { key: '/',             icon: 'grid_view',          label: 'Dashboard' },
  { key: '/families',     icon: 'groups',             label: 'Families & Members' },
  { key: '/families/new', icon: 'person_add',         label: 'Register Family' },
  { key: '/receipts/new', icon: 'volunteer_activism', label: 'Contributions & Receipts', badge: 'Quick', badgeColor: '#fece57' },
  { key: '/treasurers',   icon: 'draw',               label: 'Treasurers' },
]

const sidebarStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  bottom: 0,
  left: 0,
  height: '100vh',
  overflowY: 'auto',
  zIndex: 60,
  backgroundColor: '#1e2238',
  borderRight: 'none',
  boxShadow: '1px 0 8px rgba(0,0,0,0.08)',
}

export function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const selected = useMemo(() => {
    if (location.pathname.startsWith('/treasurers'))   return '/treasurers'
    if (location.pathname.startsWith('/receipts'))     return '/receipts/new'
    if (location.pathname === '/families/new')         return '/families/new'
    if (location.pathname.startsWith('/families'))     return '/families'
    return '/'
  }, [location.pathname])

  const isReceiptMobile = location.pathname.startsWith('/receipts')

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--clr-surface)' }}>
      {/* ── Sidebar ── */}
      <Sider
        breakpoint="lg"
        collapsedWidth={0}
        width={272}
        className={isReceiptMobile ? 'app-sidebar hide-on-mobile no-print' : 'app-sidebar no-print'}
        style={sidebarStyle}
      >
        {/* Brand */}
        <div style={{ padding: '24px 20px 16px', borderBottom: '1px solid rgba(255,255,255,0.10)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <span
              className="material-symbols-outlined"
              style={{ color: '#fece57', fontSize: 22 }}
            >
              church
            </span>
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 15,
                fontWeight: 700,
                color: '#ffffff',
                lineHeight: 1.2,
              }}
            >
              Christ the King
            </span>
          </div>
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: '#8689a4',
            }}
          >
            Parish Administration
          </span>
        </div>

        {/* Navigation */}
        <nav style={{ padding: '12px 10px', flex: 1 }}>
          {navItems.map((item) => {
            const active = selected === item.key
            return (
              <button
                key={item.key}
                onClick={() => navigate(item.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  padding: '9px 12px',
                  marginBottom: 2,
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  background: active ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: active ? '#ffffff' : '#c2c5e2',
                  textAlign: 'left',
                  transition: 'background 0.15s ease, color 0.15s ease',
                  fontFamily: 'inherit',
                }}
                onMouseEnter={(e) => {
                  if (!active) {
                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.07)'
                    ;(e.currentTarget as HTMLButtonElement).style.color = '#ffffff'
                  }
                }}
                onMouseLeave={(e) => {
                  if (!active) {
                    (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
                    ;(e.currentTarget as HTMLButtonElement).style.color = '#c2c5e2'
                  }
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    className="material-symbols-outlined"
                    style={{
                      fontSize: 20,
                      color: active ? '#fece57' : 'inherit',
                    }}
                  >
                    {item.icon}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: active ? 600 : 400, lineHeight: 1.4 }}>
                    {item.label}
                  </span>
                </span>
                {item.badge && (
                  <span
                    style={{
                      background: item.badgeColor ?? '#fece57',
                      color: '#735700',
                      fontSize: 10,
                      fontWeight: 700,
                      fontFamily: 'var(--font-display)',
                      padding: '2px 7px',
                      borderRadius: 999,
                      letterSpacing: '0.04em',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Footer info block */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div
            style={{
              background: 'rgba(255,255,255,0.07)',
              borderRadius: 8,
              padding: '10px 12px',
              marginBottom: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#fece57' }}>
                info
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#ffffff',
                }}
              >
                Parish Info
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 11, color: '#8689a4', lineHeight: 1.5 }}>
              St. Jude Deanery · Active Term 2024–25
            </p>
          </div>
        </div>
      </Sider>

      {/* ── Main area ── */}
      <Layout className="app-layout-main" style={{ background: 'var(--clr-surface)' }}>
        {/* Top bar */}
        <header
          className="no-print"
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 40,
            height: 64,
            padding: '0 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(248,249,255,0.92)',
            backdropFilter: 'blur(12px)',
            borderBottom: '1px solid var(--clr-surface-high)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <p style={{ margin: 0, fontSize: 13, color: 'var(--clr-on-surface-variant)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, marginRight: 5, verticalAlign: 'middle', color: 'var(--clr-primary)' }}>
              shield
            </span>
            Christ the King Church — Parish Console
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Link
              to="/receipts/new"
              className="btn-secondary"
              style={{ textDecoration: 'none', fontSize: 12 }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>qr_code_scanner</span>
              New Receipt
            </Link>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingLeft: 16,
                borderLeft: '1px solid var(--clr-surface-high)',
              }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 20, color: 'var(--clr-on-surface-variant)' }}
              >
                account_circle
              </span>
              <span style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
                {user?.username ?? 'admin'}
              </span>
              <Popconfirm
                title="Sign out?"
                description="You will need to log in again to use the console."
                okText="Sign out"
                cancelText="Cancel"
                onConfirm={logout}
              >
                <Tooltip title="Sign out">
                  <button
                    aria-label="Sign out"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: 4,
                      borderRadius: 6,
                      color: 'var(--clr-on-surface-variant)',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                      logout
                    </span>
                  </button>
                </Tooltip>
              </Popconfirm>
            </div>
          </div>
        </header>

        <Content style={{ padding: isReceiptMobile ? 16 : '28px 32px 48px' }}>
          <div className="page-shell">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  )
}
