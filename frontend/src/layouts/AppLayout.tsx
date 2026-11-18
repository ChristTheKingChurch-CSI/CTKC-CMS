import { Layout, Popconfirm, Tooltip } from 'antd'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useMemo } from 'react'
import { useAuth } from '../auth'
import { ChurchLogo } from '../components/ChurchLogo'

const { Sider, Content } = Layout

type NavItem = {
  key: string
  icon: string
  label: string
  section: 'Church' | 'Finance'
}

const navItems: NavItem[] = [
  { key: '/', icon: 'grid_view', label: 'Dashboard', section: 'Church' },
  { key: '/families', icon: 'groups', label: 'Families & Members', section: 'Church' },
  { key: '/members', icon: 'badge', label: 'Members', section: 'Church' },
  { key: '/families/new', icon: 'person_add', label: 'Register Family', section: 'Church' },
  { key: '/receipts/new', icon: 'volunteer_activism', label: 'Contributions & Receipts', section: 'Finance' },
  { key: '/receipts', icon: 'receipt_long', label: 'Receipts', section: 'Finance' },
  { key: '/treasurers', icon: 'draw', label: 'Treasurers', section: 'Finance' },
]

const sidebarStyle: React.CSSProperties = {
  position: 'fixed',
  top: 20,
  bottom: 20,
  left: 20,
  height: 'calc(100vh - 40px)',
  overflowY: 'auto',
  zIndex: 60,
  backgroundColor: '#ffffff',
  border: '1px solid #e5e9f2',
  borderRadius: 24,
  padding: '12px 10px',
  boxShadow: '0 4px 24px rgba(15,23,42,0.04)',
}

export function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const selected = useMemo(() => {
    if (location.pathname.startsWith('/treasurers')) return '/treasurers'
    if (location.pathname === '/receipts/new') return '/receipts/new'
    if (location.pathname.startsWith('/receipts')) return '/receipts'
    if (location.pathname === '/families/new') return '/families/new'
    if (location.pathname.startsWith('/families')) return '/families'
    if (location.pathname.startsWith('/members')) return '/members'
    return '/'
  }, [location.pathname])

  const isReceiptMobile = location.pathname.startsWith('/receipts')

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--clr-surface)' }}>
      {/* ── Sidebar ── */}
      <Sider
        breakpoint="lg"
        collapsedWidth={0}
        width={260}
        theme="light"
        className={isReceiptMobile ? 'app-sidebar hide-on-mobile no-print' : 'app-sidebar no-print'}
        style={sidebarStyle}
      >
        {/* Brand */}
        <div className="app-sidebar-brand">
          <div className="app-brand-mark">
            <ChurchLogo />
          </div>
          <div className="app-brand-copy">
            <span className="app-brand-title">Christ the King</span>
            <span className="app-brand-subtitle">Church Administration</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="app-sidebar-nav" aria-label="Main navigation">
          {(['Church', 'Finance'] as const).map((section) => (
            <div className="app-nav-section" key={section}>
              <p className="app-nav-heading">{section}</p>
              {navItems.filter((item) => item.section === section).map((item) => {
                const active = selected === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`app-nav-item${active ? ' active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(item.key)}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="app-sidebar-footer">
          <div className="app-sidebar-status">
            <span className="app-status-dot" />
            <span>Church Console</span>
          </div>
        </div>
      </Sider>

      {/* ── Main area ── */}
      <Layout className="app-layout-main" style={{ background: 'var(--clr-surface)' }}>
        {/* Top bar */}
        <header className="app-topbar no-print">
          <div className="app-topbar-context">
            <ChurchLogo className="app-topbar-logo" />
            <span>Church Administration</span>
          </div>
          <div className="app-topbar-actions">
            <Link to="/receipts/new" className="btn-secondary app-topbar-receipt">
              <span className="material-symbols-outlined" style={{ fontSize: 17 }}>qr_code_scanner</span>
              New Receipt
            </Link>
            <div className="app-user-chip">
              <span className="app-user-avatar material-symbols-outlined" aria-hidden="true">account_circle</span>
              <span className="app-user-name">{user?.username ?? 'admin'}</span>
              <Popconfirm
                title="Sign out?"
                description="You will need to log in again to use the console."
                okText="Sign out"
                cancelText="Cancel"
                onConfirm={logout}
              >
                <Tooltip title="Sign out">
                  <button className="app-icon-button" aria-label="Sign out" type="button">
                    <span className="material-symbols-outlined" aria-hidden="true">logout</span>
                  </button>
                </Tooltip>
              </Popconfirm>
            </div>
          </div>
        </header>

        <Content className="app-content" style={{ padding: isReceiptMobile ? 16 : '20px 28px 48px' }}>
          <div className="page-shell">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  )
}
