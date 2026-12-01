import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Home, AlertCircle } from 'lucide-react'

export default function NotFoundPage() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        textAlign: 'center',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        style={{
          width: '100%',
          maxWidth: 400,
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: '32px 24px',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}
        >
          <AlertCircle size={26} strokeWidth={1.75} style={{ color: '#dc2626' }} />
        </div>
        <p
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '3.25rem',
            fontWeight: 700,
            color: '#1a56db',
            letterSpacing: '-0.03em',
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          404
        </p>
        <h1 style={{ fontSize: '1.125rem', fontWeight: 700, marginTop: 12, marginBottom: 8, color: '#0f172a' }}>
          Halaman tidak ditemukan
        </h1>
        <p style={{ color: '#475569', marginBottom: 24, fontSize: '0.875rem', lineHeight: 1.55 }}>
          Halaman yang Anda cari tidak tersedia atau telah dipindahkan.
        </p>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            background: '#1a56db',
            color: '#ffffff',
            padding: '12px 24px',
            borderRadius: 10,
            fontWeight: 600,
            textDecoration: 'none',
            fontSize: '0.875rem',
          }}
        >
          <Home size={16} strokeWidth={1.75} /> Kembali ke Beranda
        </Link>
      </motion.div>
    </div>
  )
}
