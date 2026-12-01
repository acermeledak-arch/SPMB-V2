import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Shield, Lock, Eye, EyeOff, ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { verifyAdminPin } from '@/lib/adminAuth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { useAdminAuthStore } from '@/store'

export default function AdminPinPage() {
  const navigate = useNavigate()
  const { loginAdmin } = useAdminAuthStore()

  const [pin, setPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!pin.trim()) {
      setError('Masukkan PIN admin terlebih dahulu.')
      return
    }
    setLoading(true)
    setError(null)
    const res = await verifyAdminPin(pin)
    setLoading(false)

    if (res.ok) {
      loginAdmin()
      navigate('/admin', { replace: true })
    } else {
      setError(res.error ?? 'PIN tidak valid')
    }
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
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
          borderRadius: 16,
          padding: '28px 24px',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
          border: '1px solid #e2e8f0',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Shield size={24} strokeWidth={1.75} color="#1a56db" />
          </div>
          <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#1a56db' }}>
            Panel Panitia SPMB
          </p>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
            Masuk dengan PIN Admin
          </h1>
          <p style={{ fontSize: '0.8125rem', color: '#475569', marginTop: 8, lineHeight: 1.55 }}>
            Masukkan kode akses panitia untuk mengelola pendaftar, verifikasi berkas, kelulusan, dan antrian.
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 10,
              padding: '12px',
              marginBottom: 16,
            }}
          >
            <p style={{ fontSize: '0.75rem', color: '#92400e', lineHeight: 1.5 }}>
              Mode preview lokal: Supabase belum dikonfigurasi. PIN bawaan: <strong>123456</strong>.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label
            style={{
              display: 'block',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: '#0f172a',
              marginBottom: 8,
            }}
          >
            PIN / Kode Akses
          </label>
          <div style={{ position: 'relative', marginBottom: 16 }}>
            <Lock
              size={16}
              strokeWidth={1.75}
              color="#64748b"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              value={pin}
              onChange={(e) => { setPin(e.target.value); setError(null) }}
              placeholder="Masukkan PIN panitia"
              autoFocus
              style={{
                width: '100%',
                paddingLeft: 40,
                paddingRight: 44,
                letterSpacing: showPin ? '0.06em' : '0.18em',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                padding: 4,
              }}
            >
              {showPin ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
            </button>
          </div>

          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 16,
              }}
            >
              <AlertCircle size={16} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0 }} />
              <p style={{ fontSize: '0.8125rem', color: '#dc2626', fontWeight: 500 }}>{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              background: '#1a56db',
              color: '#ffffff',
              padding: '12px 16px',
              borderRadius: 10,
              fontWeight: 600,
              fontSize: '0.9375rem',
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? (
              <><Loader2 size={16} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} /> Memeriksa PIN...</>
            ) : (
              'Masuk Panel Admin'
            )}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            style={{
              background: 'none',
              border: 'none',
              color: '#475569',
              fontSize: '0.8125rem',
              fontWeight: 500,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={14} strokeWidth={1.75} /> Kembali ke Beranda
          </button>
        </div>
      </motion.div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
