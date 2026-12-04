import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart3, Download, RefreshCw, Users, CheckCircle,
  XCircle, MapPin, Trophy, Heart, ArrowLeftRight,
  TrendingUp, SlidersHorizontal, X
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Registration } from '@/types'

// ─── Config ───────────────────────────────────────────────────────────────────

type FilterJalur  = 'all' | 'domisili' | 'prestasi' | 'afirmasi' | 'mutasi'
type FilterStatus = 'all' | 'submitted' | 'verified' | 'rejected' | 'draft'
type FilterJK     = 'all' | 'L' | 'P'

const JALUR_CONFIG = {
  domisili: { label: 'Domisili', icon: MapPin },
  prestasi: { label: 'Prestasi', icon: Trophy },
  afirmasi: { label: 'Afirmasi', icon: Heart },
  mutasi:   { label: 'Mutasi',   icon: ArrowLeftRight },
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Menunggu',
  verified: 'Terverifikasi',
  rejected: 'Ditolak',
}

// ─── CSV Export ───────────────────────────────────────────────────────────────

function exportCSV(data: Registration[]) {
  const headers = [
    'No', 'No. Registrasi', 'Nama Lengkap', 'NISN', 'NIK', 'JK', 'TTL',
    'Asal Sekolah', 'Nilai SKHU', 'TKA Matematika', 'TKA B. Indonesia',
    'Jalur', 'Status', 'Tgl Daftar', 'No. HP',
  ]
  const rows = data.map((r, i) => {
    const dd = r.data_diri
    return [
      i + 1,
      r.registration_number ?? '',
      dd?.nama_lengkap ?? '',
      dd?.nisn ?? '',
      dd?.nik ?? '',
      dd?.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan',
      dd ? `${dd.tempat_lahir}, ${dd.tanggal_lahir}` : '',
      dd?.asal_sekolah ?? '',
      dd?.nilai_rata_skhu ?? '',
      dd?.nilai_tka_mtk ?? '',
      dd?.nilai_tka_bindo ?? '',
      r.jalur_data?.jalur ?? '',
      STATUS_LABELS[r.status] ?? r.status,
      r.created_at ? new Date(r.created_at).toLocaleDateString('id-ID') : '',
      dd?.no_hp ?? '',
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`)
  })
  const csv = [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `SPMB_Laporan_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function LaporanPage() {
  const [registrations, setRegistrations] = useState<Registration[]>([])
  const [loading, setLoading] = useState(true)
  const [filterJalur,  setFilterJalur]  = useState<FilterJalur>('all')
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all')
  const [filterJK,     setFilterJK]     = useState<FilterJK>('all')
  const [showFilterSheet, setShowFilterSheet] = useState(false)
  const [view, setView] = useState<'cards' | 'table'>('cards')

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('registrations').select('*').order('created_at', { ascending: false })
    setRegistrations((data as Registration[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const filtered = useMemo(() => registrations.filter((r) => {
    const matchJalur  = filterJalur === 'all'  || r.jalur_data?.jalur === filterJalur
    const matchStatus = filterStatus === 'all' || r.status === filterStatus
    const matchJK     = filterJK === 'all'     || r.data_diri?.jenis_kelamin === filterJK
    return matchJalur && matchStatus && matchJK
  }), [registrations, filterJalur, filterStatus, filterJK])

  const stats = useMemo(() => ({
    total:     registrations.length,
    verified:  registrations.filter((r) => r.status === 'verified').length,
    submitted: registrations.filter((r) => ['submitted', 'verified', 'rejected'].includes(r.status)).length,
    rejected:  registrations.filter((r) => r.status === 'rejected').length,
    laki:      registrations.filter((r) => r.data_diri?.jenis_kelamin === 'L').length,
    perempuan: registrations.filter((r) => r.data_diri?.jenis_kelamin === 'P').length,
    jalurCount: {
      domisili: registrations.filter((r) => r.jalur_data?.jalur === 'domisili').length,
      prestasi: registrations.filter((r) => r.jalur_data?.jalur === 'prestasi').length,
      afirmasi: registrations.filter((r) => r.jalur_data?.jalur === 'afirmasi').length,
      mutasi:   registrations.filter((r) => r.jalur_data?.jalur === 'mutasi').length,
    },
  }), [registrations])

  const activeFilters = (filterJalur !== 'all' ? 1 : 0) + (filterStatus !== 'all' ? 1 : 0) + (filterJK !== 'all' ? 1 : 0)

  const getStatusStyle = (status: string) => {
    const map: Record<string, { color: string; bg: string; border: string }> = {
      verified:  { color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
      rejected:  { color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
      submitted: { color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
      draft:     { color: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
    }
    return map[status] ?? { color: '#475569', bg: '#f8fafc', border: '#e2e8f0' }
  }

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc' }}>
      {/* Institutional Header */}
      <header className="spmb-header">
        <div
          style={{
            maxWidth: 760,
            margin: '0 auto',
            padding: '24px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 500 }}>
              Panel Panitia
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
              Laporan pendaftaran
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              onClick={fetch}
              title="Muat ulang laporan"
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
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={16} strokeWidth={1.75} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            </button>
            <button
              onClick={() => exportCSV(filtered)}
              style={{
                height: 36,
                borderRadius: 8,
                background: '#ffffff',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#1e40af',
                padding: '0 14px',
                gap: 6,
                fontWeight: 600,
                fontSize: '0.8125rem',
                cursor: 'pointer',
              }}
            >
              <Download size={14} strokeWidth={2} /> Unduh CSV
            </button>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 96px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* ─ Summary Cards 2x2 ──────────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(156px, 1fr))', gap: 10 }}>
          {[
            { label: 'Total tercatat', value: stats.total,     iconColor: '#1a56db', iconBg: '#eff6ff', iconBorder: '#bfdbfe', icon: Users },
            { label: 'Sudah dikirim',  value: stats.submitted, iconColor: '#0369a1', iconBg: '#f0f9ff', iconBorder: '#bae6fd', icon: TrendingUp },
            { label: 'Terverifikasi',  value: stats.verified,  iconColor: '#15803d', iconBg: '#f0fdf4', iconBorder: '#bbf7d0', icon: CheckCircle },
            { label: 'Ditolak',        value: stats.rejected,  iconColor: '#dc2626', iconBg: '#fef2f2', iconBorder: '#fecaca', icon: XCircle },
          ].map((s) => (
            <div
              key={s.label}
              style={{
                background: '#ffffff',
                borderRadius: 12,
                padding: 16,
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: s.iconBg,
                    border: `1px solid ${s.iconBorder}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <s.icon size={14} strokeWidth={1.75} style={{ color: s.iconColor }} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#475569' }}>{s.label}</span>
              </div>
              <p
                style={{
                  fontSize: '1.625rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {loading ? '—' : s.value}
              </p>
            </div>
          ))}
        </div>

        {/* ─ Jalur + Gender row ─────────────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '16px 20px',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <BarChart3 size={15} strokeWidth={1.75} style={{ color: '#1a56db' }} />
            </div>
            <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Sebaran jalur & jenis kelamin</h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(Object.entries(JALUR_CONFIG) as [keyof typeof JALUR_CONFIG, typeof JALUR_CONFIG[keyof typeof JALUR_CONFIG]][]).map(([k, v]) => {
              const count = stats.jalurCount[k]
              const pct = stats.submitted > 0 ? Math.round((count / stats.submitted) * 100) : 0
              return (
                <div key={k}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <v.icon size={14} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                      <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#334155' }}>{v.label}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0f172a' }}>{loading ? '—' : count}</span>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', width: 32, textAlign: 'right' }}>{pct}%</span>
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

          {/* Gender */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
            {[
              { label: 'Laki-laki', value: stats.laki },
              { label: 'Perempuan', value: stats.perempuan },
            ].map((g) => {
              const pct = stats.total > 0 ? Math.round((g.value / stats.total) * 100) : 0
              return (
                <div
                  key={g.label}
                  style={{
                    background: '#f8fafc',
                    borderRadius: 10,
                    padding: '12px 14px',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <p style={{ fontSize: '0.75rem', fontWeight: 500, color: '#475569' }}>{g.label}</p>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                    <span style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', lineHeight: 1 }}>
                      {loading ? '—' : g.value}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>{pct}%</span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* ─ Data List ──────────────────────────────────────────────────────── */}
        <section>
          {/* Toolbar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
            <div>
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a' }}>Data pendaftar</h2>
              <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                {filtered.length} dari {registrations.length} data
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div style={{ display: 'flex', background: '#e2e8f0', borderRadius: 8, padding: 3 }}>
                {(['cards', 'table'] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      background: view === v ? '#ffffff' : 'transparent',
                      color: view === v ? '#1a56db' : '#475569',
                      boxShadow: view === v ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                    }}
                  >
                    {v === 'cards' ? 'Kartu' : 'Tabel'}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowFilterSheet(true)}
                style={{
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  border: `1px solid ${activeFilters > 0 ? '#1a56db' : '#cbd5e1'}`,
                  background: activeFilters > 0 ? '#eff6ff' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <SlidersHorizontal size={14} strokeWidth={1.75} style={{ color: activeFilters > 0 ? '#1a56db' : '#475569' }} />
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: activeFilters > 0 ? '#1a56db' : '#334155' }}>
                  Filter
                </span>
                {activeFilters > 0 && (
                  <span
                    style={{
                      fontSize: '0.6875rem',
                      fontWeight: 600,
                      color: '#ffffff',
                      background: '#1a56db',
                      borderRadius: 999,
                      minWidth: 18,
                      height: 18,
                      padding: '0 5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {activeFilters}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Active filter chips */}
          {activeFilters > 0 && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              {filterStatus !== 'all' && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#1a56db',
                    background: '#eff6ff',
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: '1px solid #bfdbfe',
                  }}
                >
                  {STATUS_LABELS[filterStatus]}
                  <button
                    onClick={() => setFilterStatus('all')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                  >
                    <X size={12} strokeWidth={2} style={{ color: '#1a56db' }} />
                  </button>
                </div>
              )}
              {filterJalur !== 'all' && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#1e40af',
                    background: '#eff6ff',
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: '1px solid #bfdbfe',
                  }}
                >
                  Jalur {JALUR_CONFIG[filterJalur].label}
                  <button
                    onClick={() => setFilterJalur('all')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                  >
                    <X size={12} strokeWidth={2} style={{ color: '#1e40af' }} />
                  </button>
                </div>
              )}
              {filterJK !== 'all' && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#334155',
                    background: '#ffffff',
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: '1px solid #cbd5e1',
                  }}
                >
                  {filterJK === 'L' ? 'Laki-laki' : 'Perempuan'}
                  <button
                    onClick={() => setFilterJK('all')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                  >
                    <X size={12} strokeWidth={2} style={{ color: '#475569' }} />
                  </button>
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} style={{ height: 68, background: '#e2e8f0', borderRadius: 12, opacity: 0.5 }} />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px 20px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
              }}
            >
              <p style={{ fontWeight: 600, color: '#334155', fontSize: '0.9375rem' }}>Tidak ada data sesuai filter</p>
            </div>
          ) : view === 'cards' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filtered.slice(0, 50).map((r, i) => {
                const jalurKey = r.jalur_data?.jalur as keyof typeof JALUR_CONFIG | undefined
                const jc = jalurKey ? JALUR_CONFIG[jalurKey] : null
                const st = getStatusStyle(r.status)
                return (
                  <div
                    key={r.id}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                      padding: '12px 16px',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 8,
                          background: '#f1f5f9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                          {i + 1}
                        </span>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p
                          style={{
                            fontWeight: 600,
                            fontSize: '0.9375rem',
                            color: '#0f172a',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {r.data_diri?.nama_lengkap ?? '—'}
                        </p>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                          NISN: {r.data_diri?.nisn ?? '—'} · {r.data_diri?.jenis_kelamin === 'L' ? 'Laki-laki' : r.data_diri?.jenis_kelamin === 'P' ? 'Perempuan' : '—'}
                        </p>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                          {jc && (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 500,
                                color: '#1e40af',
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                padding: '1px 8px',
                                borderRadius: 999,
                              }}
                            >
                              {jc.label}
                            </span>
                          )}
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: st.color,
                              background: st.bg,
                              border: `1px solid ${st.border}`,
                              padding: '1px 8px',
                              borderRadius: 999,
                            }}
                          >
                            {STATUS_LABELS[r.status] ?? r.status}
                          </span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                          {r.created_at ? new Date(r.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
              {filtered.length > 50 && (
                <p style={{ textAlign: 'center', fontSize: '0.8125rem', color: '#64748b', padding: 12 }}>
                  +{filtered.length - 50} data lainnya — Unduh CSV untuk melihat data lengkap
                </p>
              )}
            </div>
          ) : (
            <div
              style={{
                overflowX: 'auto',
                borderRadius: 12,
                border: '1px solid #e2e8f0',
                background: '#ffffff',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem', minWidth: 580 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    {['No', 'Nama', 'NISN', 'JK', 'Jalur', 'Status', 'Tanggal'].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: '10px 12px',
                          textAlign: 'left',
                          fontWeight: 600,
                          color: '#475569',
                          whiteSpace: 'nowrap',
                          fontSize: '0.75rem',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 50).map((r, i) => {
                    const jalurKey = r.jalur_data?.jalur as keyof typeof JALUR_CONFIG | undefined
                    const jc = jalurKey ? JALUR_CONFIG[jalurKey] : null
                    const st = getStatusStyle(r.status)
                    return (
                      <tr
                        key={r.id}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          background: i % 2 === 0 ? '#ffffff' : '#f8fafc',
                        }}
                      >
                        <td style={{ padding: '10px 12px', color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</td>
                        <td
                          style={{
                            padding: '10px 12px',
                            fontWeight: 600,
                            color: '#0f172a',
                            whiteSpace: 'nowrap',
                            maxWidth: 180,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {r.data_diri?.nama_lengkap ?? '—'}
                        </td>
                        <td style={{ padding: '10px 12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                          {r.data_diri?.nisn ?? '—'}
                        </td>
                        <td style={{ padding: '10px 12px', color: '#475569', fontWeight: 500 }}>
                          {r.data_diri?.jenis_kelamin ?? '—'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          {jc ? (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 500,
                                color: '#1e40af',
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                padding: '2px 8px',
                                borderRadius: 999,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {jc.label}
                            </span>
                          ) : '—'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: st.color,
                              background: st.bg,
                              border: `1px solid ${st.border}`,
                              padding: '2px 8px',
                              borderRadius: 999,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {STATUS_LABELS[r.status] ?? r.status}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', color: '#64748b', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          {r.created_at ? new Date(r.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filtered.length > 50 && (
                <p style={{ textAlign: 'center', fontSize: '0.75rem', color: '#64748b', padding: 12, borderTop: '1px solid #e2e8f0' }}>
                  Menampilkan 50 dari {filtered.length} data. Unduh CSV untuk melihat seluruh data.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Filter Bottom Sheet */}
      {showFilterSheet && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            zIndex: 200,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
          onClick={() => setShowFilterSheet(false)}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            style={{
              background: '#ffffff',
              borderRadius: '16px 16px 0 0',
              width: '100%',
              maxWidth: 520,
              padding: '12px 20px 28px',
              maxHeight: '80dvh',
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <div style={{ width: 36, height: 4, background: '#cbd5e1', borderRadius: 999 }} />
            </div>
            <h3 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 16, color: '#0f172a' }}>Filter laporan</h3>

            {[
              { label: 'Status', options: [['all', 'Semua'], ['submitted', 'Menunggu'], ['verified', 'Terverifikasi'], ['rejected', 'Ditolak'], ['draft', 'Draft']] as [FilterStatus, string][], current: filterStatus, set: setFilterStatus },
              { label: 'Jalur', options: [['all', 'Semua'], ['domisili', 'Domisili'], ['prestasi', 'Prestasi'], ['afirmasi', 'Afirmasi'], ['mutasi', 'Mutasi']] as [FilterJalur, string][], current: filterJalur, set: setFilterJalur },
              { label: 'Jenis kelamin', options: [['all', 'Semua'], ['L', 'Laki-laki'], ['P', 'Perempuan']] as [FilterJK, string][], current: filterJK, set: setFilterJK },
            ].map((group) => (
              <div key={group.label} style={{ marginBottom: 16 }}>
                <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', marginBottom: 8 }}>
                  {group.label}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {group.options.map(([k, lbl]) => {
                    const active = group.current === k
                    return (
                      <button
                        key={String(k)}
                        onClick={() => (group.set as (v: string) => void)(k as string)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 999,
                          cursor: 'pointer',
                          fontSize: '0.8125rem',
                          fontWeight: active ? 600 : 500,
                          border: `1px solid ${active ? '#1a56db' : '#e2e8f0'}`,
                          background: active ? '#1a56db' : '#ffffff',
                          color: active ? '#ffffff' : '#475569',
                        }}
                      >
                        {lbl}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                onClick={() => { setFilterStatus('all'); setFilterJalur('all'); setFilterJK('all') }}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                  color: '#334155',
                }}
              >
                Reset
              </button>
              <button
                onClick={() => setShowFilterSheet(false)}
                style={{
                  flex: 2,
                  padding: '12px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#1a56db',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                Terapkan filter
              </button>
            </div>
          </motion.div>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
