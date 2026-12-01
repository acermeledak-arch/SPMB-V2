import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { Home, FileText, SearchCheck, Megaphone } from 'lucide-react'
import { motion } from 'framer-motion'

const navItems = [
  { to: '/',       icon: Home,        label: 'Menu',       exact: true },
  { to: '/daftar', icon: FileText,    label: 'Daftar',     exact: false },
  { to: '/status', icon: SearchCheck, label: 'Cek Status', exact: false },
  { to: '/info',   icon: Megaphone,   label: 'Info',       exact: false },
]

export default function PesertaLayout() {
  const location = useLocation()

  return (
    <div className="page-container" style={{ background: 'var(--color-bg)' }}>
      {/* Main Content */}
      <main className="pb-6 md:pb-[calc(var(--bottom-nav-height)+20px)]">
        <Outlet />
      </main>

      {/* Bottom Navigation — disembunyikan di mobile, tampil di layar >= md */}
      <nav
        className="glass hidden md:flex items-center justify-around"
        style={{
          position: 'fixed',
          bottom: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '100%',
          maxWidth: '480px',
          height: 'var(--bottom-nav-height)',
          zIndex: 50,
          borderTop: '1px solid var(--color-border-light)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          boxShadow: '0 -4px 24px rgba(26, 86, 219, 0.08)',
        }}
      >
        {navItems.map((item) => {
          const active = item.exact
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to)

          return (
            <NavLink
              key={item.to}
              to={item.to}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                padding: '8px 4px',
                position: 'relative',
                textDecoration: 'none',
              }}
            >
              {active && (
                <motion.div
                  layoutId="bottomNavIndicator"
                  style={{
                    position: 'absolute',
                    top: 0,
                    width: 32,
                    height: 3,
                    background: 'var(--gradient-primary)',
                    borderRadius: '0 0 6px 6px',
                  }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}

              <div
                style={{
                  width: 36,
                  height: 28,
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: active ? 'var(--color-primary-100)' : 'transparent',
                  transition: 'background 0.2s',
                }}
              >
                <item.icon
                  size={20}
                  style={{
                    color: active ? 'var(--color-primary)' : 'var(--color-text-light)',
                    transition: 'color 0.2s',
                    strokeWidth: active ? 2.5 : 1.75,
                  }}
                />
              </div>

              <span
                style={{
                  fontSize: '0.625rem',
                  fontWeight: active ? 700 : 500,
                  color: active ? 'var(--color-primary)' : 'var(--color-text-light)',
                  transition: 'color 0.2s',
                  letterSpacing: '-0.01em',
                }}
              >
                {item.label}
              </span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
