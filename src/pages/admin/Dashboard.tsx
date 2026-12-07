import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, CheckCircle, Clock, FileText, BarChart3,
  RefreshCw, AlertCircle, TrendingUp, ShieldCheck,
  Megaphone, Settings2, Users2, ChevronRight,
  MapPin, Trophy, Heart, ArrowLeftRight, FileUp, Activity,
  Wifi, WifiOff, ExternalLink
} from 'lucide-react'
import { useSystemStore } from '@/store'
import { useAdminStats, useSystemSettings } from '@/hooks/useAdminData'
import { checkFonnteDeviceStatus, type FonnteDeviceStatus } from '@/lib/whatsapp'
import { useNavigate } from 'react-router-dom'
import type { SystemState } from '@/types'

// ─── State Config ─────────────────────────────────────────────────────────────

const STATE_CONFIG: Record<SystemState, { label: string; color: string; bg: string; border: string; desc: string }> = {
  pendaftaran_dibuka: {
    label: 'Pendaftaran Dibuka',
    color: '#15803d',
    bg: '#f0fdf4',
    border: '#bbf7d0',
    desc: 'Calon siswa dapat mengisi dan mengirim formulir pendaftaran',
  },
  pendaftaran_ditutup: {
    label: 'Pendaftaran Ditutup',
    color: '#b45309',
    bg: '#fffbeb',
    border: '#fde68a',
    desc: 'Masa pendaftaran telah berakhir',
  },
  verifikasi: {
    label: 'Verifikasi Dokumen',
    color: '#0369a1',
    bg: '#f0f9ff',
    border: '#bae6fd',
    desc: 'Panitia sedang memverifikasi berkas pendaftar',
  },
  pengumuman_kelulusan: {
    label: 'Pengumuman Kelulusan',
    color: '#1e40af',
    bg: '#eff6ff',
    border: '#bfdbfe',
    desc: 'Hasil seleksi telah diumumkan kepada calon siswa',
  },
  daftar_ulang: {
    label: 'Daftar Ulang',
    color: '#1a56db',
    bg: '#eff6ff',
    border: '#bfdbfe',
    desc: 'Peserta lulus sedang melakukan proses daftar ulang',
  },
  spmb_selesai: {
    label: 'SPMB Selesai',
    color: '#475569',
    bg: '#f8fafc',
    border: '#e2e8f0',
    desc: 'Seluruh rangkaian SPMB telah selesai',
  },
}

// ─── Shortcut Cards ───────────────────────────────────────────────────────────

const shortcuts = [
  { to: '/admin/verifikasi', icon: ShieldCheck, label: 'Pendaftar' },
  { to: '/admin/dokumen', icon: FileUp, label: 'Dokumen' },
  { to: '/admin/antrian', icon: Users2, label: 'Antrian' },
  { to: '/admin/pengumuman', icon: Megaphone, label: 'Pengumuman' },
  { to: '/admin/laporan', icon: BarChart3, label: 'Laporan' },
  { to: '/admin/sistem', icon: Settings2, label: 'Sistem' },
]

const jalurConfig = [
  { key: 'domisili' as const, name: 'Domisili', icon: MapPin },
  { key: 'prestasi' as const, name: 'Prestasi', icon: Trophy },
  { key: 'afirmasi' as const, name: 'Afirmasi', icon: Heart },
  { key: 'mutasi' as const, name: 'Mutasi', icon: ArrowLeftRight },
]

// ─── Component ────────────────────────────────────────────────────────────────

export default function AdminDashboard() {
  const { academicYear } = useSystemStore()
  const { stats, loading, error, refresh } = useAdminStats()
  const { settings } = useSystemSettings()
  const navigate = useNavigate()

  const [waDevice, setWaDevice] = useState<FonnteDeviceStatus | null>(null)
  const [checkingWaDevice, setCheckingWaDevice] = useState(false)

  const refreshWaDevice = useCallback(async () => {
    setCheckingWaDevice(true)
    const status = await checkFonnteDeviceStatus()
    setWaDevice(status)
    setCheckingWaDevice(false)
  }, [])

  useEffect(() => {
    refreshWaDevice()
  }, [refreshWaDevice])

  const handleRefreshAll = () => {
    refresh()
    refreshWaDevice()
  }

  const stateInfo = STATE_CONFIG[settings?.state ?? 'pendaftaran_dibuka']
  const kuotaPct = stats.kuotaTotal > 0 ? Math.min((stats.kuotaTerisi / stats.kuotaTotal) * 100, 100) : 0

  const statCards = [
    {
      label: 'Total pendaftar',
      value: stats.totalPendaftar,
      icon: Users,
      iconColor: '#1a56db',
      iconBg: '#eff6ff',
      iconBorder: '#bfdbfe',
      sub: 'siswa tercatat',
    },
    {
      label: 'Sudah dikirim',
      value: stats.sudahSubmit,
      icon: FileText,
      iconColor: '#0369a1',
      iconBg: '#f0f9ff',
      iconBorder: '#bae6fd',
      sub: 'formulir masuk',
    },
    {
      label: 'Terverifikasi',
      value: stats.terverifikasi,
      icon: CheckCircle,
      iconColor: '#15803d',
      iconBg: '#f0fdf4',
      iconBorder: '#bbf7d0',
      sub: 'berkas valid',
    },
    {
      label: 'Menunggu',
      value: stats.belumVerifikasi,
      icon: Clock,
      iconColor: '#b45309',
      iconBg: '#fffbeb',
      iconBorder: '#fde68a',
      sub: 'perlu diverifikasi',
    },
  ]

  const kuotaBarColor =
    kuotaPct >= 90 ? '#dc2626' : kuotaPct >= 70 ? '#d97706' : '#1a56db'

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc' }}>
      {/* ── Institutional Header ─────────────────────────────────────────────── */}
      <header className="spmb-header">
        <div
          style={{
            maxWidth: 960,
            margin: '0 auto',
            padding: '24px 20px',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 500 }}>
              Panel Panitia · TA {academicYear}
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.375rem', fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
              Dashboard SPMB
            </h1>
            <div style={{ marginTop: 12 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(255,255,255,0.24)',
                  borderRadius: 999,
                  padding: '4px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  color: '#ffffff',
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ffffff' }} />
                {settings ? stateInfo.label : 'Memuat status...'}
              </span>
            </div>
          </div>

          <button
            onClick={handleRefreshAll}
            disabled={loading}
            title="Muat ulang data"
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              flexShrink: 0,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            <RefreshCw size={16} strokeWidth={1.75} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          </button>
        </div>
      </header>

      {/* ── Content Area ─────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '20px 16px 96px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '12px 16px',
              }}
            >
              <AlertCircle size={16} strokeWidth={1.75} style={{ color: '#dc2626', flexShrink: 0 }} />
              <span style={{ fontSize: '0.8125rem', color: '#dc2626', fontWeight: 500 }}>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Status Koneksi Fonnte <-> WA Business */}
        {waDevice && !waDevice.unavailableLocal && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              background: waDevice.connected ? '#f0fdf4' : '#fef2f2',
              border: `1px solid ${waDevice.connected ? '#bbf7d0' : '#fecaca'}`,
              borderRadius: 12,
              padding: '12px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: '#ffffff',
                  border: `1px solid ${waDevice.connected ? '#bbf7d0' : '#fecaca'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {waDevice.connected
                  ? <Wifi size={16} strokeWidth={1.75} style={{ color: '#15803d' }} />
                  : <WifiOff size={16} strokeWidth={1.75} style={{ color: '#dc2626' }} />}
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: '0.8125rem', fontWeight: 700, color: waDevice.connected ? '#15803d' : '#dc2626' }}>
                  {waDevice.connected
                    ? 'WhatsApp Business (Fonnte) terhubung'
                    : 'WhatsApp Business (Fonnte) terputus / logout'}
                </p>
                <p style={{ fontSize: '0.75rem', color: waDevice.connected ? '#166534' : '#991b1b', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {waDevice.connected
                    ? [
                        waDevice.device ? `Nomor: ${waDevice.device}` : null,
                        waDevice.quota ? `Sisa kuota: ${waDevice.quota} pesan` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Siap mengirim notifikasi otomatis'
                    : waDevice.error || 'Pesan WA otomatis tertunda sampai QR di-scan ulang di dashboard Fonnte.'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              {!waDevice.connected && (
                <a
                  href="https://md.fonnte.com/new/device.php"
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    borderRadius: 8,
                    background: '#dc2626',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  Scan QR Fonnte
                  <ExternalLink size={12} strokeWidth={2} />
                </a>
              )}
              <button
                type="button"
                onClick={refreshWaDevice}
                disabled={checkingWaDevice}
                style={{
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: `1px solid ${waDevice.connected ? '#bbf7d0' : '#fecaca'}`,
                  background: '#ffffff',
                  color: waDevice.connected ? '#15803d' : '#991b1b',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: checkingWaDevice ? 'not-allowed' : 'pointer',
                }}
              >
                <RefreshCw size={12} strokeWidth={2} style={{ animation: checkingWaDevice ? 'spin 1s linear infinite' : 'none' }} />
                Cek ulang
              </button>
            </div>
          </div>
        )}

        {/* ─ Stat Cards Grid ─────────────────────────────────────────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(156px, 1fr))',
            gap: 12,
          }}
        >
          {statCards.map((stat) => (
            <div
              key={stat.label}
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 16,
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: stat.iconBg,
                  border: `1px solid ${stat.iconBorder}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 12,
                }}
              >
                <stat.icon size={16} strokeWidth={1.75} style={{ color: stat.iconColor }} />
              </div>

              <p
                style={{
                  fontSize: '1.75rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {loading ? '—' : stat.value}
              </p>
              <p style={{ fontSize: '0.8125rem', color: '#334155', marginTop: 6, fontWeight: 600 }}>
                {stat.label}
              </p>
              <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                {stat.sub}
              </p>
            </div>
          ))}
        </div>

        {/* ─ Kuota Progress Bar ──────────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '16px 20px',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <TrendingUp size={16} strokeWidth={1.75} style={{ color: '#1a56db' }} />
              </div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Serapan kuota</h2>
            </div>
            <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontWeight: 700, fontSize: '1.125rem', color: '#0f172a' }}>
                {stats.sudahSubmit}
              </span>
              <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                {' '}/ {stats.kuotaTotal}
              </span>
            </div>
          </div>

          <div style={{ height: 8, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${kuotaPct}%` }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              style={{
                height: '100%',
                background: kuotaBarColor,
                borderRadius: 999,
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 500 }}>
              {kuotaPct.toFixed(1)}% terisi
            </span>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Sisa {Math.max(stats.kuotaTotal - stats.sudahSubmit, 0)} slot
            </span>
          </div>
        </section>

        {/* ─ Jalur Breakdown ─────────────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '16px 20px',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <BarChart3 size={16} strokeWidth={1.75} style={{ color: '#1a56db' }} />
            </div>
            <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Statistik per jalur</h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {jalurConfig.map((j) => {
              const count = stats.jalurBreakdown[j.key]
              const pct = stats.sudahSubmit > 0 ? (count / stats.sudahSubmit) * 100 : 0
              return (
                <div key={j.key}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: '#eff6ff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <j.icon size={13} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                      </div>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#334155' }}>
                        {j.name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0f172a' }}>{count}</span>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', width: 36, textAlign: 'right' }}>
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                  <div style={{ height: 6, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden' }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                      style={{ height: '100%', background: '#1a56db', borderRadius: 999 }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* ─ State Sistem Card ───────────────────────────────────────────── */}
        <button
          type="button"
          onClick={() => navigate('/admin/sistem')}
          style={{
            width: '100%',
            textAlign: 'left',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '16px 20px',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: settings ? stateInfo.bg : '#f8fafc',
                border: `1px solid ${settings ? stateInfo.border : '#e2e8f0'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Activity size={17} strokeWidth={1.75} style={{ color: settings ? stateInfo.color : '#64748b' }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>Status sistem</span>
                {settings && (
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: stateInfo.color,
                      background: stateInfo.bg,
                      border: `1px solid ${stateInfo.border}`,
                      borderRadius: 999,
                      padding: '1px 8px',
                    }}
                  >
                    {stateInfo.label}
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.8125rem', color: '#475569', marginTop: 4 }}>
                {settings ? stateInfo.desc : 'Memuat status sistem...'}
              </p>
            </div>
          </div>
          <ChevronRight size={16} strokeWidth={1.75} style={{ color: '#64748b', flexShrink: 0 }} />
        </button>

        {/* ─ Quick Actions ───────────────────────────────────────────────── */}
        <section>
          <h2 style={{ fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: 12 }}>
            Menu cepat
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(104px, 1fr))', gap: 8 }}>
            {shortcuts.map((s) => (
              <button
                key={s.to}
                type="button"
                onClick={() => navigate(s.to)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: '14px 8px',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    background: '#eff6ff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <s.icon size={17} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#334155', textAlign: 'center' }}>
                  {s.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* ─ Jadwal Info (from system_settings) ─────────────────────────── */}
        {settings && (
          <section
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '16px 20px',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Clock size={15} strokeWidth={1.75} style={{ color: '#1a56db' }} />
              </div>
              <h3 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Jadwal SPMB</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
              {[
                { label: 'Buka pendaftaran', value: settings.registration_start ? new Date(settings.registration_start).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—' },
                { label: 'Tutup pendaftaran', value: settings.registration_end ? new Date(settings.registration_end).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—' },
                { label: 'Buka daftar ulang', value: settings.re_registration_start ? new Date(settings.re_registration_start).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—' },
                { label: 'Tutup daftar ulang', value: settings.re_registration_end ? new Date(settings.re_registration_end).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—' },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: '10px 12px',
                  }}
                >
                  <p style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500, marginBottom: 4 }}>{item.label}</p>
                  <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
