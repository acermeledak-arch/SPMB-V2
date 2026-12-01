import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, ShieldCheck, Megaphone, Settings2, Users2, BarChart3, LogOut, FileUp,
} from 'lucide-react'
import { useAdminAuthStore } from '@/store'

const navItems = [
  { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', exact: true },
  { to: '/admin/verifikasi', icon: ShieldCheck, label: 'Verifikasi', exact: false },
  { to: '/admin/dokumen', icon: FileUp, label: 'Dokumen', exact: false },
  { to: '/admin/antrian', icon: Users2, label: 'Antrian', exact: false },
  { to: '/admin/pengumuman', icon: Megaphone, label: 'Pengumuman', exact: false },
  { to: '/admin/laporan', icon: BarChart3, label: 'Laporan', exact: false },
  { to: '/admin/sistem', icon: Settings2, label: 'Sistem', exact: false },
]

export default function AdminLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { logoutAdmin } = useAdminAuthStore()

  const handleLogout = () => {
    if (window.confirm('Keluar dari Panel Admin?')) {
      logoutAdmin()
      navigate('/', { replace: true })
    }
  }

  return (
    <div style={{ display: 'flex', minHeight: '100dvh', background: '#f8fafc' }}>
      {/* Sidebar — Desktop only */}
      <aside
        id="admin-sidebar"
        style={{
          width: 240,
          flexDirection: 'column',
          background: '#ffffff',
          borderRight: '1px solid #e2e8f0',
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          zIndex: 40,
        }}
      >
        {/* Logo + Title */}
        <div style={{ padding: '20px 16px 16px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <img src="/logo.png" alt="Logo SMPN 2 Kusan Hilir" style={{ width: 28, height: 28, objectFit: 'contain' }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 500, color: '#1a56db', lineHeight: 1.2 }}>
                Panel Panitia
              </p>
              <p style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.3, marginTop: 2 }}>
                SPMB SMPN 2
              </p>
            </div>
          </div>
        </div>

        {/* Nav Items */}
        <nav style={{ flex: 1, padding: '12px', display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto' }}>
          {navItems.map((item) => {
            const active = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
            return (
              <NavLink
                key={item.to}
                to={item.to}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 8,
                  textDecoration: 'none',
                  background: active ? '#eff6ff' : 'transparent',
                  color: active ? '#1a56db' : '#475569',
                  fontWeight: active ? 600 : 500,
                  fontSize: '0.875rem',
                  transition: 'background 0.15s ease-out, color 0.15s ease-out',
                }}
              >
                <item.icon size={18} strokeWidth={active ? 2 : 1.75} />
                {item.label}
              </NavLink>
            )
          })}
        </nav>

        {/* Footer */}
        <div style={{ padding: '12px 16px 16px', borderTop: '1px solid #e2e8f0' }}>
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              justifyContent: 'space-between',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500, lineHeight: 1.2 }}>
                Akses aktif
              </p>
              <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                Panitia SPMB
              </p>
            </div>
            <button
              onClick={handleLogout}
              title="Keluar dari Panel Admin"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LogOut size={15} strokeWidth={1.75} style={{ color: '#dc2626' }} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main id="admin-main" style={{ flex: 1, minWidth: 0 }}>
        <Outlet />
      </main>

      {/* Bottom Nav — Mobile */}
      <nav
        id="admin-bottom-nav"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: 'var(--bottom-nav-height)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          overflowX: 'auto',
          zIndex: 50,
          background: '#ffffff',
          borderTop: '1px solid #e2e8f0',
          padding: '0 4px',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          boxShadow: '0 -1px 4px rgba(15, 23, 42, 0.05)',
        }}
      >
        {navItems.map((item) => {
          const active = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
          return (
            <NavLink
              key={item.to}
              to={item.to}
              style={{
                flex: '1 0 56px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '6px 4px',
                position: 'relative',
                textDecoration: 'none',
              }}
            >
              {active && (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    width: 24,
                    height: 2,
                    background: '#1a56db',
                    borderRadius: '0 0 2px 2px',
                  }}
                />
              )}
              <item.icon
                size={18}
                strokeWidth={active ? 2 : 1.75}
                style={{ color: active ? '#1a56db' : '#64748b' }}
              />
              <span
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: active ? 600 : 500,
                  color: active ? '#1a56db' : '#64748b',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.label}
              </span>
            </NavLink>
          )
        })}

        {/* Logout button */}
        <button
          onClick={handleLogout}
          style={{
            flex: '1 0 56px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            padding: '6px 4px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <LogOut size={18} strokeWidth={1.75} style={{ color: '#dc2626' }} />
          <span style={{ fontSize: '0.6875rem', fontWeight: 500, color: '#dc2626', whiteSpace: 'nowrap' }}>
            Keluar
          </span>
        </button>
      </nav>
    </div>
  )
}
