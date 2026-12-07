import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useWizardStore, useSystemStore } from '@/store'
import { useDocumentTypes, getDocLabel } from '@/hooks/useDocumentTypes'
import {
  formatIndonesianFullDate,
  extractQueueNumberFromReg,
  computeDateForRegistrationNumber,
  resolveServiceHoursForDate,
  formatPeriodHoursLabel,
} from '@/lib/queueSync'
import ConfettiBurst from '@/components/ConfettiBurst'
import type { LookupRegistrationResult } from '@/types'
import {
  Search, Clock, CheckCircle2, XCircle, FileText, AlertCircle,
  RefreshCw, Trophy, CalendarDays, MapPin, Hash, Hourglass,
  UserCheck, PartyPopper, ExternalLink, X, ArrowLeft, BellRing,
} from 'lucide-react'

const SYSTEM_STAGE_ORDER: Record<string, number> = {
  pendaftaran_dibuka: 0,
  pendaftaran_ditutup: 1,
  verifikasi: 2,
  pengumuman_kelulusan: 3,
  daftar_ulang: 4,
  spmb_selesai: 5,
}

const PRE_VERIFICATION_STATUS = {
  label: 'Pendaftaran diterima',
  color: '#1a56db',
  bg: '#eff6ff',
  border: '#bfdbfe',
  icon: Clock,
  desc: 'Data pendaftaran Anda telah tercatat di sistem. Hasil verifikasi berkas akan ditampilkan saat tahap Verifikasi Dokumen dibuka.',
}

const STATUS_CONFIG = {
  draft: {
    label: 'Belum dikirim',
    color: '#475569',
    bg: '#f8fafc',
    border: '#cbd5e1',
    icon: FileText,
    desc: 'Data pendaftaran Anda belum dikirim ke panitia.',
  },
  submitted: {
    label: 'Menunggu verifikasi',
    color: '#1a56db',
    bg: '#eff6ff',
    border: '#bfdbfe',
    icon: Clock,
    desc: 'Berkas Anda sedang diperiksa oleh panitia SPMB.',
  },
  verified: {
    label: 'Berkas disetujui',
    color: '#15803d',
    bg: '#f0fdf4',
    border: '#bbf7d0',
    icon: CheckCircle2,
    desc: 'Berkas pendaftaran Anda telah diverifikasi oleh panitia.',
  },
  rejected: {
    label: 'Berkas ditolak',
    color: '#dc2626',
    bg: '#fef2f2',
    border: '#fecaca',
    icon: XCircle,
    desc: 'Berkas Anda belum memenuhi persyaratan. Periksa catatan panitia di bawah.',
  },
}

const ANTRIAN_CONFIG = {
  menunggu:  { label: 'Menunggu dipanggil',   color: '#475569', bg: '#f8fafc', border: '#e2e8f0', icon: Hourglass },
  dipanggil: { label: 'Sedang dipanggil',     color: '#b45309', bg: '#fffbeb', border: '#fde68a', icon: UserCheck },
  hadir:     { label: 'Sudah hadir',          color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0', icon: CheckCircle2 },
  selesai:   { label: 'Daftar ulang selesai', color: '#1a56db', bg: '#eff6ff', border: '#bfdbfe', icon: PartyPopper },
  lewat:     { label: 'Terlewat',             color: '#dc2626', bg: '#fef2f2', border: '#fecaca', icon: AlertCircle },
}

const cardStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 16,
  padding: 20,
  marginBottom: 16,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
}

const sectionTitleStyle: React.CSSProperties = {
  fontSize: '0.9375rem',
  fontWeight: 600,
  color: '#0f172a',
  marginBottom: 12,
  paddingBottom: 12,
  borderBottom: '1px solid #f1f5f9',
}

export default function StatusPage() {
  const navigate = useNavigate()
  const { lastRegistrationNumber, setLastRegistrationNumber } = useWizardStore()
  const {
    state: systemState,
    academicYear,
    verificationStart,
    verificationEnd,
    verificationHours,
    verificationDailyQuota,
    reRegistrationStart,
    reRegistrationHours,
  } = useSystemStore()
  const { allTypes: docTypes } = useDocumentTypes()

  const [query, setQuery] = useState(lastRegistrationNumber ?? '')
  const [results, setResults] = useState<LookupRegistrationResult[]>([])
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [hasSearched, setHasSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const performSearch = useCallback(async (rawQuery: string) => {
    const clean = rawQuery.trim()
    if (!clean) {
      setError('Masukkan nomor pendaftaran, NISN, atau No. HP terlebih dahulu.')
      return
    }

    if (!isSupabaseConfigured) {
      setError('Supabase belum dikonfigurasi di .env.local.')
      return
    }

    setLoading(true)
    setError(null)
    setHasSearched(true)

    try {
      const { data, error: rpcErr } = await supabase.rpc('lookup_registration_status', {
        search_query: clean,
      })

      if (rpcErr) throw rpcErr

      const list = (Array.isArray(data) ? data : []) as LookupRegistrationResult[]
      setResults(list)
      setSelectedIdx(0)
      if (list.length > 0) {
        setLastRegistrationNumber(list[0].registration_number)
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat status pendaftaran.')
      setResults([])
    } finally {
      setLoading(false)
    }
  }, [setLastRegistrationNumber])

  useEffect(() => {
    if (lastRegistrationNumber && isSupabaseConfigured) {
      setQuery(lastRegistrationNumber)
      performSearch(lastRegistrationNumber)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const activeReg = results[selectedIdx] ?? null

  useEffect(() => {
    if (!activeReg || !isSupabaseConfigured) return

    const channel = supabase
      .channel(`status-live-${activeReg.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'antrian', filter: `registration_id=eq.${activeReg.id}` }, () => {
        performSearch(activeReg.registration_number)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daftar_ulang', filter: `registration_id=eq.${activeReg.id}` }, () => {
        performSearch(activeReg.registration_number)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeReg?.id, activeReg?.registration_number, performSearch])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    performSearch(query)
  }

  function handleClear() {
    setQuery('')
    setResults([])
    setHasSearched(false)
    setError(null)
    setLastRegistrationNumber(null)
  }

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc', paddingBottom: 32 }}>
      {/* Header Institusional */}
      <header className="spmb-header" style={{ padding: '16px 16px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Kembali ke menu utama"
            style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', flexShrink: 0,
            }}
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </button>
          <div>
            <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '0.75rem', fontWeight: 500 }}>
              SPMB SMPN 2 Kusan Hilir · TA {academicYear}
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.125rem', fontWeight: 600, marginTop: 2 }}>
              Cek status pendaftaran
            </h1>
          </div>
        </div>
        <p style={{ color: 'rgba(255,255,255,0.84)', fontSize: '0.8125rem', lineHeight: 1.5 }}>
          Pantau verifikasi berkas, pengumuman kelulusan, dan antrian daftar ulang tanpa login.
        </p>
      </header>

      {/* Form Pencarian */}
      <div style={{ padding: '16px 16px 0' }}>
        <form onSubmit={handleSubmit} style={cardStyle}>
          <label
            htmlFor="status-lookup-input"
            style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 500, color: '#334155', marginBottom: 8 }}
          >
            Nomor pendaftaran, NISN, atau No. HP
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <input
                id="status-lookup-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="SPMB-001 / NISN / 08xxx"
                style={{ width: '100%', paddingRight: query ? 36 : 16, fontVariantNumeric: 'tabular-nums' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={handleClear}
                  title="Bersihkan"
                  aria-label="Bersihkan pencarian"
                  style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    width: 24, height: 24, borderRadius: 6, border: 'none',
                    background: '#f1f5f9', color: '#475569',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                  }}
                >
                  <X size={14} strokeWidth={1.75} />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={loading}
              style={{
                background: '#1a56db',
                color: '#ffffff',
                border: 'none',
                borderRadius: 12,
                padding: '0 16px',
                fontWeight: 600,
                fontSize: '0.875rem',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {loading ? <RefreshCw size={16} strokeWidth={1.75} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Search size={16} strokeWidth={1.75} />}
              Cari
            </button>
          </div>
          <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 8 }}>
            Contoh: SPMB-001, 10 digit NISN, atau nomor HP saat mendaftar.
          </p>
        </form>

        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '12px 16px', display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 16 }}>
            <AlertCircle size={18} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0, marginTop: 1 }} />
            <p style={{ fontSize: '0.8125rem', color: '#dc2626', lineHeight: 1.5 }}>{error}</p>
          </div>
        )}

        {loading && (
          <div>
            {[120, 100, 88].map((h, i) => (
              <div key={i} className="skeleton" style={{ height: h, marginBottom: 16, borderRadius: 16 }} />
            ))}
          </div>
        )}

        {!loading && hasSearched && !error && results.length === 0 && (
          <div style={{ ...cardStyle, textAlign: 'center', padding: '28px 20px' }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <Search size={20} strokeWidth={1.75} color="#64748b" />
            </div>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a', marginBottom: 6 }}>
              Data tidak ditemukan
            </h2>
            <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.6 }}>
              Periksa kembali nomor pendaftaran, NISN (10 digit), atau nomor HP yang Anda masukkan.
            </p>
          </div>
        )}

        {!loading && results.length > 1 && (
          <div style={{ marginBottom: 16 }}>
            <p style={{ fontSize: '0.75rem', fontWeight: 500, color: '#475569', marginBottom: 8 }}>
              Ditemukan {results.length} pendaftar. Pilih nama peserta:
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {results.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  style={{
                    height: 36,
                    padding: '0 12px',
                    borderRadius: 10,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: i === selectedIdx ? '#1a56db' : '#ffffff',
                    color: i === selectedIdx ? '#ffffff' : '#334155',
                    border: i === selectedIdx ? '1px solid #1a56db' : '1px solid #cbd5e1',
                  }}
                >
                  {r.nama_lengkap} ({r.registration_number})
                </button>
              ))}
            </div>
          </div>
        )}

        {!loading && activeReg && (
          <StatusResultView
            reg={activeReg}
            systemState={systemState}
            verificationStart={verificationStart}
            verificationEnd={verificationEnd}
            verificationHours={verificationHours}
            verificationDailyQuota={verificationDailyQuota}
            reRegistrationStart={reRegistrationStart}
            reRegistrationHours={reRegistrationHours}
            docTypes={docTypes}
            onRefresh={() => performSearch(activeReg.registration_number)}
          />
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

function StatusResultView({
  reg,
  systemState,
  verificationStart,
  verificationEnd,
  verificationHours,
  verificationDailyQuota,
  reRegistrationStart,
  reRegistrationHours,
  docTypes,
  onRefresh,
}: {
  reg: LookupRegistrationResult
  systemState: string
  verificationStart: string | null
  verificationEnd: string | null
  verificationHours: string
  verificationDailyQuota: number
  reRegistrationStart: string | null
  reRegistrationHours: string
  docTypes: ReturnType<typeof useDocumentTypes>['allTypes']
  onRefresh: () => void
}) {
  const stageIdx = SYSTEM_STAGE_ORDER[systemState] ?? 0
  const showVerificationResult = stageIdx >= SYSTEM_STAGE_ORDER.verifikasi
  const isKelulusanStage = systemState === 'pengumuman_kelulusan'
  const isDaftarUlangStage = stageIdx >= SYSTEM_STAGE_ORDER.daftar_ulang
  const isLulus = reg.kelulusan?.status === 'lulus'

  const [showDaftarUlangPopup, setShowDaftarUlangPopup] = useState(false)

  useEffect(() => {
    if (systemState === 'daftar_ulang' && isLulus) {
      setShowDaftarUlangPopup(true)
    } else {
      setShowDaftarUlangPopup(false)
    }
  }, [reg.id, systemState, isLulus])

  const cfg = showVerificationResult
    ? (STATUS_CONFIG[reg.status] ?? STATUS_CONFIG.submitted)
    : PRE_VERIFICATION_STATUS
  const StatusIcon = cfg.icon
  const jalur = reg.jalur_data?.jalur
    ? reg.jalur_data.jalur.charAt(0).toUpperCase() + reg.jalur_data.jalur.slice(1)
    : '-'

  const antrian = reg.antrian
  const antrianCfg = antrian ? ANTRIAN_CONFIG[antrian.status] : null
  const queueNumber = antrian?.nomor_antrian ?? reg.daftar_ulang?.nomor_antrian ?? null
  const scheduleDateRaw = reg.daftar_ulang?.jadwal_tanggal ?? antrian?.jadwal_tanggal ?? reRegistrationStart
  const formattedScheduleDate = scheduleDateRaw ? formatIndonesianFullDate(scheduleDateRaw) : 'Menunggu jadwal panitia'
  const scheduleTime = resolveServiceHoursForDate(
    scheduleDateRaw,
    reg.daftar_ulang?.jam_kedatangan ??
      antrian?.jam_kedatangan ??
      reg.kelulusan?.jam_kedatangan ??
      reRegistrationHours
  )

  // Data antrian & jadwal Verifikasi Berkas (Tahap 1)
  const verifAntrian = reg.antrian_verifikasi ?? null
  const verifAntrianCfg = verifAntrian ? ANTRIAN_CONFIG[verifAntrian.status] : null
  const verifQueueNumber = verifAntrian?.nomor_antrian ?? extractQueueNumberFromReg(reg.registration_number)
  const verifDateRaw =
    verifAntrian?.jadwal_tanggal ??
    computeDateForRegistrationNumber(reg.registration_number, verificationStart, verificationDailyQuota)
  const verifFormattedDate = verifDateRaw ? formatIndonesianFullDate(verifDateRaw) : null
  const verifPeriodText = verificationStart
    ? verificationEnd && verificationEnd.slice(0, 10) !== verificationStart.slice(0, 10)
      ? `${formatIndonesianFullDate(verificationStart)} s.d. ${formatIndonesianFullDate(verificationEnd)}`
      : formatIndonesianFullDate(verificationStart)
    : null
  const isVerifMultiDayUnassigned =
    !verifAntrian?.jadwal_tanggal &&
    Boolean(verificationStart) &&
    Boolean(verificationEnd) &&
    verificationStart!.slice(0, 10) !== verificationEnd!.slice(0, 10) &&
    verificationDailyQuota <= 0
  const verifTime = isVerifMultiDayUnassigned
    ? formatPeriodHoursLabel(verificationHours)
    : resolveServiceHoursForDate(verifDateRaw, verifAntrian?.jam_kedatangan ?? verificationHours)
  const showVerifQueueCard =
    !isKelulusanStage &&
    !isDaftarUlangStage &&
    reg.status !== 'rejected' &&
    (Boolean(verifAntrian) || Boolean(verificationStart) || systemState === 'verifikasi')

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Animasi Konfeti khusus saat tahap Pengumuman Kelulusan & siswa Lulus */}
      <ConfettiBurst active={isKelulusanStage && isLulus} />

      {/* Pop-up Masa Daftar Ulang */}
      <AnimatePresence>
        {showDaftarUlangPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 250,
              background: 'rgba(15, 23, 42, 0.55)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
            onClick={() => setShowDaftarUlangPopup(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              style={{
                width: '100%',
                maxWidth: 380,
                background: '#ffffff',
                borderRadius: 16,
                border: '1px solid #e2e8f0',
                padding: 24,
                textAlign: 'center',
                boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                }}
              >
                <CalendarDays size={24} strokeWidth={1.75} color="#1a56db" />
              </div>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#1a56db' }}>
                Pemberitahuan resmi
              </p>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                Masa daftar ulang telah dibuka
              </h2>
              <p style={{ fontSize: '0.8125rem', color: '#475569', marginTop: 8, lineHeight: 1.55 }}>
                Selamat, Anda dinyatakan lulus seleksi SMP Negeri 2 Kusan Hilir. Silakan hadir sesuai nomor antrian dan jadwal daftar ulang Anda.
              </p>

              <div
                style={{
                  marginTop: 16,
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                  <span style={{ color: '#64748b' }}>Nomor antrian</span>
                  <strong style={{ color: '#1e40af', fontSize: '1rem', fontVariantNumeric: 'tabular-nums' }}>
                    {queueNumber ?? 'Menunggu sinkronisasi'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem', gap: 12 }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Hari & tanggal</span>
                  <strong style={{ color: '#0f172a', textAlign: 'right' }}>{formattedScheduleDate}</strong>
                </div>
                {scheduleTime && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                    <span style={{ color: '#64748b' }}>Jam</span>
                    <strong style={{ color: '#0f172a' }}>{scheduleTime}</strong>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowDaftarUlangPopup(false)}
                style={{
                  width: '100%',
                  height: 44,
                  marginTop: 18,
                  borderRadius: 10,
                  border: 'none',
                  background: '#1a56db',
                  color: '#ffffff',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Lihat nomor antrian
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════════════════════════════
          BLOK UTAMA ATAS — BERUBAH OTOMATIS MENGIKUTI TAHAP SISTEM AKTIF
         ═══════════════════════════════════════════════════════════════════════ */}

      {/* A. Sebelum Pengumuman Kelulusan: Tampilkan Status Pendaftaran / Verifikasi */}
      {!isKelulusanStage && !isDaftarUlangStage && (
        <div
          style={{
            background: cfg.bg,
            border: `1px solid ${cfg.border}`,
            borderRadius: 16,
            padding: 20,
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: '#ffffff', border: `1px solid ${cfg.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <StatusIcon size={20} strokeWidth={1.75} color={cfg.color} />
              </div>
              <div>
                <p style={{ fontSize: '0.75rem', fontWeight: 500, color: cfg.color }}>
                  {showVerificationResult ? 'Status verifikasi' : 'Status pendaftaran'}
                </p>
                <h2 style={{ fontSize: '1rem', fontWeight: 600, color: cfg.color, marginTop: 2 }}>{cfg.label}</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              title="Perbarui status"
              aria-label="Perbarui status"
              style={{
                width: 36, height: 36, borderRadius: 10,
                background: '#ffffff', border: `1px solid ${cfg.border}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: cfg.color,
              }}
            >
              <RefreshCw size={16} strokeWidth={1.75} />
            </button>
          </div>

          <p style={{ fontSize: '0.8125rem', color: '#334155', lineHeight: 1.55 }}>{cfg.desc}</p>

          {showVerificationResult && reg.status === 'rejected' && reg.rejection_reason && (
            <div style={{ marginTop: 12, background: '#ffffff', borderRadius: 10, padding: 12, border: '1px solid #fecaca' }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#dc2626', marginBottom: 4 }}>Catatan penolakan</p>
              <p style={{ fontSize: '0.8125rem', color: '#0f172a', lineHeight: 1.5 }}>{reg.rejection_reason}</p>
            </div>
          )}
        </div>
      )}

      {/* A2. Kartu Jadwal & Nomor Antrian Verifikasi Berkas (Tahap 1) */}
      {showVerifQueueCard && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid #f1f5f9', gap: 8 }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a' }}>
              Jadwal & antrian verifikasi berkas
            </h2>
            {verifAntrianCfg && (
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: verifAntrianCfg.color,
                  background: verifAntrianCfg.bg,
                  border: `1px solid ${verifAntrianCfg.border}`,
                  padding: '3px 10px',
                  borderRadius: 999,
                  flexShrink: 0,
                }}
              >
                {verifAntrian?.status === 'selesai' ? 'Verifikasi selesai' : verifAntrianCfg.label}
              </span>
            )}
          </div>

          <div
            style={{
              background: '#1e40af',
              borderRadius: 12,
              padding: '16px 20px',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 14,
            }}
          >
            <div>
              <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.8)', fontWeight: 500 }}>
                Nomor antrian verifikasi
              </p>
              <p style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
                {verifQueueNumber}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.8)' }}>No. pendaftaran</p>
              <p style={{ fontSize: '0.875rem', fontWeight: 600, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                {reg.registration_number}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8125rem' }}>
            {verifFormattedDate && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0f172a' }}>
                <CalendarDays size={15} strokeWidth={1.75} color="#1a56db" style={{ flexShrink: 0 }} />
                <span>
                  Hari & tanggal: <strong>{verifFormattedDate}</strong>
                </span>
              </div>
            )}
            {verifPeriodText && (!verifFormattedDate || verifPeriodText !== verifFormattedDate) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#475569' }}>
                <CalendarDays size={15} strokeWidth={1.75} color="#64748b" style={{ flexShrink: 0 }} />
                <span>Periode verifikasi: {verifPeriodText}</span>
              </div>
            )}
            {verifTime && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0f172a' }}>
                <Clock size={15} strokeWidth={1.75} color="#1a56db" style={{ flexShrink: 0 }} />
                <span>
                  Jam kedatangan: <strong>{verifTime}</strong>
                </span>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#475569' }}>
              <MapPin size={15} strokeWidth={1.75} color="#64748b" style={{ flexShrink: 0 }} />
              <span>Lokasi: SMP Negeri 2 Kusan Hilir</span>
            </div>
          </div>
        </div>
      )}

      {/* B. Tahap Pengumuman Kelulusan: Pengumuman Kelulusan langsung di paling atas (tanpa box verifikasi) */}
      {isKelulusanStage && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a' }}>Pengumuman kelulusan</h2>
            <button
              type="button"
              onClick={onRefresh}
              title="Perbarui status"
              aria-label="Perbarui status"
              style={{
                width: 32, height: 32, borderRadius: 8,
                background: '#f8fafc', border: '1px solid #e2e8f0',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: '#475569',
              }}
            >
              <RefreshCw size={15} strokeWidth={1.75} />
            </button>
          </div>

          {!reg.kelulusan || reg.kelulusan.status === 'belum_diumumkan' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <Clock size={18} strokeWidth={1.75} color="#475569" style={{ flexShrink: 0 }} />
              <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.5 }}>
                Hasil kelulusan belum diumumkan. Periksa halaman ini secara berkala.
              </p>
            </div>
          ) : isLulus ? (
            <div>
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  background: 'linear-gradient(135deg, #15803d 0%, #16a34a 100%)',
                  borderRadius: 14,
                  padding: '24px 20px',
                  color: '#ffffff',
                  textAlign: 'center',
                  marginBottom: (reg.kelulusan.jadwal_daftar_ulang || reRegistrationStart || reg.kelulusan.lokasi || (reg.kelulusan.persyaratan?.length ?? 0) > 0) ? 16 : 0,
                }}
              >
                <motion.div
                  initial={{ scale: 0.5, rotate: -12 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.1, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: 'rgba(255,255,255,0.18)',
                    border: '1px solid rgba(255,255,255,0.28)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 12px',
                  }}
                >
                  <Trophy size={28} strokeWidth={1.75} color="#ffffff" />
                </motion.div>
                <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.88)', fontWeight: 500 }}>
                  Selamat, {reg.nama_lengkap}
                </p>
                <p style={{ fontSize: '1.375rem', fontWeight: 700, marginTop: 4, letterSpacing: '-0.02em' }}>
                  Anda dinyatakan lulus seleksi
                </p>
                <p style={{ fontSize: '0.8125rem', color: 'rgba(255,255,255,0.9)', marginTop: 4 }}>
                  SMP Negeri 2 Kusan Hilir · Jalur {jalur}
                </p>
              </motion.div>

              {(reg.kelulusan.jadwal_daftar_ulang || reRegistrationStart) && (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                  <CalendarDays size={16} strokeWidth={1.75} color="#15803d" style={{ flexShrink: 0 }} />
                  <p style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#0f172a' }}>
                    Jadwal daftar ulang:{' '}
                    <strong>
                      {reg.kelulusan.jadwal_daftar_ulang || formatIndonesianFullDate(reRegistrationStart)}
                    </strong>
                    {scheduleTime ? ` (${scheduleTime})` : ''}
                  </p>
                </div>
              )}
              {reg.kelulusan.lokasi && (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                  <MapPin size={16} strokeWidth={1.75} color="#15803d" style={{ flexShrink: 0 }} />
                  <p style={{ fontSize: '0.8125rem', color: '#334155' }}>{reg.kelulusan.lokasi}</p>
                </div>
              )}
              {reg.kelulusan.persyaratan && reg.kelulusan.persyaratan.length > 0 && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
                  <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', marginBottom: 8 }}>
                    Persyaratan daftar ulang
                  </p>
                  {reg.kelulusan.persyaratan.map((p, idx) => (
                    <p key={idx} style={{ fontSize: '0.8125rem', color: '#334155', marginBottom: 4, lineHeight: 1.5 }}>
                      · {p}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: 20, textAlign: 'center' }}>
              <XCircle size={26} strokeWidth={1.75} color="#dc2626" style={{ margin: '0 auto 8px' }} />
              <p style={{ fontWeight: 600, color: '#dc2626', fontSize: '1rem', marginBottom: 4 }}>
                Belum lulus seleksi
              </p>
              <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.55 }}>
                Terima kasih telah mengikuti seleksi SPMB SMP Negeri 2 Kusan Hilir.
              </p>
            </div>
          )}
        </div>
      )}

      {/* C. Tahap Daftar Ulang / SPMB Selesai: Banner Lulus Ringkas + Box Nomor Antrian */}
      {isDaftarUlangStage && (
        <>
          {isLulus ? (
            <>
              {/* Banner Kelulusan Diperkecil */}
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 12,
                  padding: '12px 16px',
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                      background: '#15803d',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Trophy size={17} strokeWidth={1.75} color="#ffffff" />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#15803d', lineHeight: 1.3 }}>
                      Selamat, Anda dinyatakan lulus seleksi
                    </p>
                    <p style={{ fontSize: '0.75rem', color: '#166534', marginTop: 1 }}>
                      SMP Negeri 2 Kusan Hilir
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRefresh}
                  title="Perbarui antrian"
                  aria-label="Perbarui antrian"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: '#ffffff',
                    border: '1px solid #bbf7d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#15803d',
                    flexShrink: 0,
                  }}
                >
                  <RefreshCw size={15} strokeWidth={1.75} />
                </button>
              </div>

              {/* Box Nomor Antrian + Hari & Tanggal Daftar Ulang */}
              <div style={cardStyle}>
                <h2 style={sectionTitleStyle}>Antrian daftar ulang</h2>

                <AnimatePresence>
                  {antrian?.status === 'dipanggil' && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      style={{
                        background: '#fffbeb',
                        border: '1.5px solid #f59e0b',
                        borderRadius: 12,
                        padding: 14,
                        marginBottom: 14,
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 12,
                      }}
                    >
                      <BellRing size={20} strokeWidth={1.75} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#92400e' }}>
                          Nomor antrian Anda sedang dipanggil
                        </p>
                        <p style={{ fontSize: '0.75rem', color: '#92400e', marginTop: 2, lineHeight: 1.45 }}>
                          Segera menuju loket daftar ulang di sekolah.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 18px',
                    borderRadius: 12,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    marginBottom: 12,
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: '#1a56db',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Hash size={20} strokeWidth={2} color="#ffffff" />
                    </div>
                    <div>
                      <p style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 500 }}>Nomor antrian</p>
                      <p
                        style={{
                          fontSize: '1.75rem',
                          fontWeight: 700,
                          color: '#1e40af',
                          lineHeight: 1.15,
                          letterSpacing: '-0.02em',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {queueNumber ?? '—'}
                      </p>
                    </div>
                  </div>

                  {antrianCfg && (
                    <span
                      style={{
                        padding: '5px 10px',
                        borderRadius: 8,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: antrianCfg.bg,
                        color: antrianCfg.color,
                        border: `1px solid ${antrianCfg.border}`,
                      }}
                    >
                      {antrianCfg.label}
                    </span>
                  )}
                </div>

                {/* Hari & Tanggal Daftar Ulang */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CalendarDays size={15} strokeWidth={1.75} color="#1a56db" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.8125rem', color: '#475569' }}>Hari & tanggal:</span>
                    <strong style={{ fontSize: '0.8125rem', color: '#0f172a', fontWeight: 600 }}>
                      {formattedScheduleDate}
                    </strong>
                  </div>
                  {scheduleTime && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Clock size={15} strokeWidth={1.75} color="#1a56db" style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: '0.8125rem', color: '#475569' }}>Jam kedatangan:</span>
                      <strong style={{ fontSize: '0.8125rem', color: '#0f172a', fontWeight: 600 }}>
                        {scheduleTime}
                      </strong>
                    </div>
                  )}
                </div>

                {!queueNumber && (
                  <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 10, lineHeight: 1.5 }}>
                    Nomor antrian sedang disiapkan panitia. Tekan tombol muat ulang di atas beberapa saat lagi.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div style={cardStyle}>
              <h2 style={sectionTitleStyle}>Pengumuman kelulusan</h2>
              {!reg.kelulusan || reg.kelulusan.status === 'belum_diumumkan' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <Clock size={18} strokeWidth={1.75} color="#475569" style={{ flexShrink: 0 }} />
                  <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.5 }}>
                    Hasil kelulusan belum diumumkan.
                  </p>
                </div>
              ) : (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: 20, textAlign: 'center' }}>
                  <XCircle size={26} strokeWidth={1.75} color="#dc2626" style={{ margin: '0 auto 8px' }} />
                  <p style={{ fontWeight: 600, color: '#dc2626', fontSize: '1rem', marginBottom: 4 }}>
                    Belum lulus seleksi
                  </p>
                  <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.55 }}>
                    Terima kasih telah mengikuti seleksi SPMB SMP Negeri 2 Kusan Hilir.
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* 2. Identitas Pendaftar */}
      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Identitas pendaftar</h2>
        {[
          ['No. pendaftaran', reg.registration_number],
          ['Nama lengkap', reg.nama_lengkap],
          ['NISN', reg.nisn],
          ['No. HP', reg.no_hp],
          ['Jalur', jalur],
          ['Asal sekolah', reg.data_diri?.asal_sekolah ?? '-'],
        ].map(([label, val], idx, arr) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 16,
              padding: '8px 0',
              borderBottom: idx === arr.length - 1 ? 'none' : '1px solid #f1f5f9',
              fontSize: '0.8125rem',
            }}
          >
            <span style={{ color: '#64748b' }}>{label}</span>
            <span style={{ fontWeight: 500, color: '#0f172a', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {val}
            </span>
          </div>
        ))}
      </div>

      {/* 5. Daftar Dokumen Terunggah */}
      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Dokumen terunggah ({reg.dokumen?.length ?? 0})</h2>
        {!reg.dokumen || reg.dokumen.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: '#64748b' }}>
            Belum ada dokumen tercatat di sistem.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {reg.dokumen.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#0f172a' }}>
                    {getDocLabel(d.type, docTypes)}
                  </p>
                  <p style={{ fontSize: '0.75rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                    {d.file_name}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  {d.file_url && (
                    <a
                      href={d.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#475569', display: 'flex', padding: 4 }}
                      title="Lihat dokumen"
                    >
                      <ExternalLink size={16} strokeWidth={1.75} />
                    </a>
                  )}
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: !showVerificationResult
                        ? '#f1f5f9'
                        : d.status === 'approved'
                          ? '#f0fdf4'
                          : d.status === 'rejected'
                            ? '#fef2f2'
                            : '#eff6ff',
                      color: !showVerificationResult
                        ? '#475569'
                        : d.status === 'approved'
                          ? '#15803d'
                          : d.status === 'rejected'
                            ? '#dc2626'
                            : '#1a56db',
                    }}
                  >
                    {!showVerificationResult
                      ? 'Tercatat'
                      : d.status === 'approved'
                        ? 'Disetujui'
                        : d.status === 'rejected'
                          ? 'Ditolak'
                          : 'Diperiksa'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}
