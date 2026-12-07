import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users2, RefreshCw, CheckCircle, AlertCircle, Bell,
  Clock, UserCheck, CheckCheck, Hash, Phone, Mic2, Monitor, ExternalLink, CalendarDays, Sparkles
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useSystemStore } from '@/store'
import {
  syncLulusQueue,
  syncVerifikasiQueue,
  formatIndonesianFullDate,
  buildDailySchedulePlan,
} from '@/lib/queueSync'
import type { QueueType } from '@/types'

// ─── Types ────────────────────────────────────────────────────────────────────

interface QueueRow {
  id: string
  queue_type: QueueType
  daftar_ulang_id?: string | null
  registration_id: string
  nomor_antrian: string
  nama_peserta: string
  status: 'menunggu' | 'dipanggil' | 'hadir' | 'selesai' | 'lewat'
  call_time?: string
  finish_time?: string
  no_hp?: string
  jalur?: string
  jadwal_tanggal?: string
  jam_kedatangan?: string
}

const STATUS_CONFIG = {
  menunggu:  { label: 'Menunggu',  color: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
  dipanggil: { label: 'Dipanggil', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  hadir:     { label: 'Hadir',     color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
  selesai:   { label: 'Selesai',   color: '#1a56db', bg: '#eff6ff', border: '#bfdbfe' },
  lewat:     { label: 'Lewat',     color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
}

function Toast({ msg, type, onClose }: { msg: string; type: 'success' | 'error'; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        bottom: 84,
        left: '50%',
        transform: 'translateX(-50%)',
        background: type === 'success' ? '#15803d' : '#dc2626',
        color: '#ffffff',
        borderRadius: 10,
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.18)',
        zIndex: 999,
        fontSize: '0.8125rem',
        fontWeight: 500,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
      onClick={onClose}
    >
      {type === 'success' ? <CheckCircle size={15} strokeWidth={1.75} /> : <AlertCircle size={15} strokeWidth={1.75} />}
      {msg}
    </motion.div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function QueueManagementPage() {
  const {
    state: systemState,
    quota: totalQuota,
    verificationStart,
    verificationEnd,
    verificationHours,
    verificationDailyQuota,
    reRegistrationStart,
    reRegistrationEnd,
    reRegistrationHours,
    setVerificationSchedule,
    setReRegistrationDates,
    setReRegistrationHours,
  } = useSystemStore()

  const defaultTab: QueueType =
    systemState === 'pengumuman_kelulusan' || systemState === 'daftar_ulang' || systemState === 'spmb_selesai'
      ? 'daftar_ulang'
      : 'verifikasi'

  const [activeTab, setActiveTab] = useState<QueueType>(defaultTab)
  const [queue, setQueue] = useState<QueueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [showSchedulePanel, setShowSchedulePanel] = useState(false)

  // Schedule state per tab
  const [verifStartDate, setVerifStartDate] = useState(() =>
    verificationStart?.slice(0, 10) || new Date().toISOString().slice(0, 10)
  )
  const [verifEndDate, setVerifEndDate] = useState(() => verificationEnd?.slice(0, 10) || '')
  const [verifJam, setVerifJam] = useState(() => verificationHours || '08.00 - 12.00 WITA')
  const [verifMaxPerDay, setVerifMaxPerDay] = useState(() =>
    verificationDailyQuota > 0 ? String(verificationDailyQuota) : ''
  )

  const [startDate, setStartDate] = useState(() =>
    reRegistrationStart?.slice(0, 10) || new Date().toISOString().slice(0, 10)
  )
  const [endDate, setEndDate] = useState(() => reRegistrationEnd?.slice(0, 10) || '')
  const [jamKedatangan, setJamKedatangan] = useState(() => reRegistrationHours || '08.00 - 12.00 WITA')
  const [maxPerDay, setMaxPerDay] = useState('')
  const [selectedDay, setSelectedDay] = useState<string>('all')
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)

  useEffect(() => {
    if (verificationStart) setVerifStartDate(verificationStart.slice(0, 10))
    if (verificationEnd) setVerifEndDate(verificationEnd.slice(0, 10))
    if (verificationHours) setVerifJam(verificationHours)
  }, [verificationStart, verificationEnd, verificationHours])

  useEffect(() => {
    if (reRegistrationStart) setStartDate(reRegistrationStart.slice(0, 10))
    if (reRegistrationEnd) setEndDate(reRegistrationEnd.slice(0, 10))
    if (reRegistrationHours) setJamKedatangan(reRegistrationHours)
  }, [reRegistrationStart, reRegistrationEnd, reRegistrationHours])

  useEffect(() => {
    supabase
      .from('system_settings')
      .select('*')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        if (typeof data.verification_daily_quota === 'number' && data.verification_daily_quota > 0) {
          setVerifMaxPerDay(String(data.verification_daily_quota))
        }
        if (typeof data.verification_hours === 'string' && data.verification_hours.trim()) {
          setVerifJam(data.verification_hours.trim())
        }
        if (typeof data.re_registration_daily_quota === 'number' && data.re_registration_daily_quota > 0) {
          setMaxPerDay(String(data.re_registration_daily_quota))
        }
        if (typeof data.re_registration_hours === 'string' && data.re_registration_hours.trim()) {
          setJamKedatangan(data.re_registration_hours.trim())
        }
      })
  }, [])

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  const fetchQueue = useCallback(async (autoSyncMissing = false) => {
    setLoading(true)
    if (autoSyncMissing) {
      if (activeTab === 'verifikasi') {
        await syncVerifikasiQueue()
      } else {
        await syncLulusQueue()
      }
    }
    const { data, error } = await supabase
      .from('antrian')
      .select(`
        *,
        registrations:registration_id (
          data_diri,
          jalur_data
        ),
        daftar_ulang:daftar_ulang_id (
          registration_id,
          jadwal_tanggal,
          jam_kedatangan
        )
      `)
      .eq('queue_type', activeTab)
      .order('nomor_antrian', { ascending: true })

    if (!error && data) {
      const rows = data.map((item: Record<string, unknown>) => {
        const rawDu = item.daftar_ulang
        const du = (Array.isArray(rawDu) ? rawDu[0] : rawDu) as Record<string, unknown> | null
        const rawReg = item.registrations
        const reg = (Array.isArray(rawReg) ? rawReg[0] : rawReg) as Record<string, unknown> | null
        const dd = reg?.data_diri as Record<string, unknown> | null
        const jd = reg?.jalur_data as Record<string, unknown> | null
        return {
          id: item.id as string,
          queue_type: (item.queue_type as QueueType) || activeTab,
          daftar_ulang_id: (item.daftar_ulang_id as string | null) ?? null,
          registration_id: item.registration_id as string,
          nomor_antrian: item.nomor_antrian as string,
          nama_peserta: (item.nama_peserta as string) ?? (dd?.nama_lengkap as string) ?? '—',
          status: item.status as QueueRow['status'],
          call_time: item.call_time as string | undefined,
          finish_time: item.finish_time as string | undefined,
          no_hp: dd?.no_hp as string | undefined,
          jalur: jd?.jalur as string | undefined,
          jadwal_tanggal: (item.jadwal_tanggal as string | undefined) ?? (du?.jadwal_tanggal as string | undefined),
          jam_kedatangan: (item.jam_kedatangan as string | undefined) ?? (du?.jam_kedatangan as string | undefined),
        }
      })
      setQueue(rows)
    } else if (error) {
      setQueue([])
    }
    setLoading(false)
  }, [activeTab])

  useEffect(() => {
    setSelectedDay('all')
    fetchQueue(true)

    const channel = supabase
      .channel(`admin-antrian-${activeTab}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'antrian' },
        () => {
          fetchQueue(false)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeTab, fetchQueue])

  const handleSyncQueue = async () => {
    setSyncing(true)
    const isVerif = activeTab === 'verifikasi'
    const activeStart = isVerif ? verifStartDate : startDate
    const activeEnd = isVerif ? verifEndDate : endDate
    const activeJam = (isVerif ? verifJam : jamKedatangan).trim() || '08.00 - 12.00 WITA'
    const parsedMaxPerDay = Math.max(0, Number(isVerif ? verifMaxPerDay : maxPerDay) || 0)

    // Simpan jadwal & jam ke system_settings agar sinkron ke /admin/sistem, /info, /status, & WA
    if (activeStart) {
      const isoStart = new Date(`${activeStart}T00:00:00`).toISOString()
      const isoEnd = activeEnd ? new Date(`${activeEnd}T23:59:59`).toISOString() : undefined
      const { data: sys } = await supabase.from('system_settings').select('id').limit(1).maybeSingle()
      if (sys?.id) {
        if (isVerif) {
          await supabase
            .from('system_settings')
            .update({
              verification_start: isoStart,
              ...(isoEnd ? { verification_end: isoEnd } : {}),
              verification_hours: activeJam,
              verification_daily_quota: parsedMaxPerDay,
              updated_at: new Date().toISOString(),
              updated_by: 'admin',
            })
            .eq('id', sys.id)
          setVerificationSchedule(isoStart, isoEnd ?? verificationEnd, activeJam, parsedMaxPerDay)
        } else {
          const { error: sysErr } = await supabase
            .from('system_settings')
            .update({
              re_registration_start: isoStart,
              ...(isoEnd ? { re_registration_end: isoEnd } : {}),
              re_registration_hours: activeJam,
              re_registration_daily_quota: parsedMaxPerDay,
              updated_at: new Date().toISOString(),
              updated_by: 'admin',
            })
            .eq('id', sys.id)

          if (sysErr) {
            await supabase
              .from('system_settings')
              .update({ re_registration_start: isoStart, updated_at: new Date().toISOString(), updated_by: 'admin' })
              .eq('id', sys.id)
          }
          setReRegistrationDates(isoStart, isoEnd ?? reRegistrationEnd)
          setReRegistrationHours(activeJam)
        }
      }
    }

    const res = isVerif
      ? await syncVerifikasiQueue({
          startDate: activeStart,
          endDate: activeEnd || undefined,
          totalQuota,
          jamKedatangan: activeJam,
          maxPerDay: parsedMaxPerDay,
        })
      : await syncLulusQueue({
          startDate: activeStart,
          endDate: activeEnd || undefined,
          totalQuota,
          jamKedatangan: activeJam,
          maxPerDay: parsedMaxPerDay,
        })
    setSyncing(false)

    if (res.error) {
      showToast('Gagal memperbarui jadwal antrian: ' + res.error, 'error')
    } else if (res.total === 0) {
      showToast('Pengaturan jadwal disimpan (belum ada peserta pada tahap ini)', 'success')
      setShowSchedulePanel(false)
    } else {
      showToast(
        isVerif
          ? `Jadwal diperbarui · ${res.total} antrian verifikasi otomatis dibagi per hari`
          : `Jadwal diperbarui · ${res.total} antrian daftar ulang otomatis dibagi per hari`,
        'success'
      )
      setSelectedDay('all')
      setShowSchedulePanel(false)
      fetchQueue(false)
    }
  }

  const updateStatus = async (id: string, status: QueueRow['status'], extra?: Partial<QueueRow>) => {
    setSaving(id)
    const row = queue.find((q) => q.id === id)
    const updates: Record<string, unknown> = { status, ...extra }
    if (status === 'dipanggil') updates.call_time = new Date().toISOString()
    if (status === 'selesai') updates.finish_time = new Date().toISOString()
    const { error } = await supabase.from('antrian').update(updates).eq('id', id)
    if (!error && row?.daftar_ulang_id && (status === 'hadir' || status === 'selesai')) {
      const duUpdate: Record<string, unknown> = { status_kehadiran: status }
      if (status === 'hadir') duUpdate.waktu_hadir = new Date().toISOString()
      await supabase.from('daftar_ulang').update(duUpdate).eq('id', row.daftar_ulang_id)
    }
    setSaving(null)
    if (!error) {
      showToast(
        status === 'dipanggil' ? 'Peserta dipanggil' :
        status === 'hadir' ? 'Peserta dikonfirmasi hadir' :
        status === 'selesai'
          ? (activeTab === 'verifikasi' ? 'Verifikasi berkas selesai' : 'Proses daftar ulang selesai')
          : 'Status antrian diperbarui',
        'success'
      )
      fetchQueue()
    } else {
      showToast('Gagal memperbarui status', 'error')
    }
  }

  const availableDays = useMemo(() => {
    const counts = new Map<string, number>()
    queue.forEach((q) => {
      if (q.jadwal_tanggal) {
        const key = q.jadwal_tanggal.slice(0, 10)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    })
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }))
  }, [queue])

  const visibleQueue = useMemo(() => {
    if (selectedDay === 'all') return queue
    return queue.filter((q) => q.jadwal_tanggal?.slice(0, 10) === selectedDay)
  }, [queue, selectedDay])

  const stats = {
    menunggu: visibleQueue.filter((q) => q.status === 'menunggu').length,
    dipanggil: visibleQueue.filter((q) => q.status === 'dipanggil').length,
    hadir: visibleQueue.filter((q) => q.status === 'hadir').length,
    selesai: visibleQueue.filter((q) => q.status === 'selesai').length,
  }

  const activePlan = useMemo(
    () =>
      buildDailySchedulePlan({
        startDate: activeTab === 'verifikasi' ? verifStartDate : startDate,
        endDate: (activeTab === 'verifikasi' ? verifEndDate : endDate) || null,
        totalQuota,
        maxPerDay: Number(activeTab === 'verifikasi' ? verifMaxPerDay : maxPerDay) || 0,
        jamKedatangan: activeTab === 'verifikasi' ? verifJam : jamKedatangan,
      }),
    [
      activeTab,
      verifStartDate,
      verifEndDate,
      verifMaxPerDay,
      verifJam,
      startDate,
      endDate,
      maxPerDay,
      jamKedatangan,
      totalQuota,
    ]
  )

  const sedangDipanggil = queue.find((q) => q.status === 'dipanggil')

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
              {activeTab === 'verifikasi' ? 'Antrian verifikasi berkas' : 'Antrian daftar ulang'}
            </h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <a
              href={`/display?type=${activeTab}`}
              target="_blank"
              rel="noreferrer"
              title="Buka layar TV antrian di tab baru"
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 8,
                background: '#ffffff',
                color: '#1e40af',
                fontSize: '0.8125rem',
                fontWeight: 600,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Monitor size={15} strokeWidth={1.75} />
              Layar TV
              <ExternalLink size={12} strokeWidth={2} />
            </a>
            <button
              onClick={() => fetchQueue(true)}
              title="Muat ulang antrian"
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
                flexShrink: 0,
              }}
            >
              <RefreshCw size={16} strokeWidth={1.75} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            </button>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 96px' }}>
        {/* ─ Tab 2 Tahap Kedatangan: Verifikasi Berkas vs Daftar Ulang ────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 4,
            marginBottom: 16,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          {([
            { key: 'verifikasi' as QueueType, label: '1. Verifikasi berkas' },
            { key: 'daftar_ulang' as QueueType, label: '2. Daftar ulang' },
          ]).map((t) => {
            const active = activeTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 9,
                  border: 'none',
                  background: active ? '#1a56db' : 'transparent',
                  color: active ? '#ffffff' : '#475569',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        {/* ─ Sedang Dipanggil Banner ─────────────────────────────────────────── */}
        <AnimatePresence>
          {sedangDipanggil && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              style={{
                background: '#b45309',
                borderRadius: 12,
                padding: '14px 16px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Mic2 size={20} strokeWidth={1.75} style={{ color: '#ffffff' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.75rem', fontWeight: 500 }}>
                  Sedang dipanggil
                </p>
                <p
                  style={{
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '1rem',
                    marginTop: 2,
                    fontVariantNumeric: 'tabular-nums',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  No. {sedangDipanggil.nomor_antrian} — {sedangDipanggil.nama_peserta}
                </p>
              </div>
              <button
                onClick={() => updateStatus(sedangDipanggil.id, 'hadir')}
                disabled={saving === sedangDipanggil.id}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  background: '#ffffff',
                  border: 'none',
                  color: '#92400e',
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <UserCheck size={14} strokeWidth={1.75} /> Hadir
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─ Panel Atur Hari/Tanggal & Sinkronkan Antrian ────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '14px 16px',
            marginBottom: 16,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CalendarDays size={16} strokeWidth={1.75} style={{ color: '#1a56db' }} />
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
                  {activeTab === 'verifikasi'
                    ? 'Pembagian jadwal verifikasi berkas (otomatis)'
                    : 'Pembagian jadwal daftar ulang (otomatis)'}
                </p>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2, lineHeight: 1.45 }}>
                  {activePlan.summaryText}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSchedulePanel((v) => !v)}
              style={{
                padding: '7px 12px',
                borderRadius: 8,
                border: '1px solid #bfdbfe',
                background: showSchedulePanel ? '#eff6ff' : '#ffffff',
                color: '#1a56db',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {showSchedulePanel ? 'Tutup' : 'Ubah jadwal'}
            </button>
          </div>

          {showSchedulePanel && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                    {activeTab === 'verifikasi' ? 'Tanggal mulai verifikasi' : 'Tanggal mulai daftar ulang'}
                  </label>
                  <input
                    type="date"
                    value={activeTab === 'verifikasi' ? verifStartDate : startDate}
                    onChange={(e) =>
                      activeTab === 'verifikasi'
                        ? setVerifStartDate(e.target.value)
                        : setStartDate(e.target.value)
                    }
                    style={{ fontSize: '0.8125rem', padding: '9px 12px', borderRadius: 8 }}
                  />
                  {(activeTab === 'verifikasi' ? verifStartDate : startDate) && (
                    <p style={{ fontSize: '0.75rem', color: '#1a56db', fontWeight: 500, marginTop: 4 }}>
                      {formatIndonesianFullDate(activeTab === 'verifikasi' ? verifStartDate : startDate)}
                    </p>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                    Tanggal selesai periode
                  </label>
                  <input
                    type="date"
                    value={activeTab === 'verifikasi' ? verifEndDate : endDate}
                    onChange={(e) =>
                      activeTab === 'verifikasi'
                        ? setVerifEndDate(e.target.value)
                        : setEndDate(e.target.value)
                    }
                    style={{ fontSize: '0.8125rem', padding: '9px 12px', borderRadius: 8 }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                    Jam layanan (opsional)
                  </label>
                  <input
                    value={activeTab === 'verifikasi' ? verifJam : jamKedatangan}
                    onChange={(e) =>
                      activeTab === 'verifikasi'
                        ? setVerifJam(e.target.value)
                        : setJamKedatangan(e.target.value)
                    }
                    placeholder="08.00 - 12.00 WITA"
                    style={{ fontSize: '0.8125rem', padding: '9px 12px', borderRadius: 8 }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                    Batas manual/hari (0 = rumus otomatis)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeTab === 'verifikasi' ? verifMaxPerDay : maxPerDay}
                    onChange={(e) =>
                      activeTab === 'verifikasi'
                        ? setVerifMaxPerDay(e.target.value)
                        : setMaxPerDay(e.target.value)
                    }
                    placeholder="0 = bagi otomatis"
                    style={{ fontSize: '0.8125rem', padding: '9px 12px', borderRadius: 8 }}
                  />
                </div>
              </div>

              {activePlan.buckets.length > 0 && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
                  <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                    Rincian pembagian otomatis (Sabtu & Minggu libur):
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {activePlan.buckets.map((b, idx) => (
                      <span
                        key={b.date}
                        style={{
                          fontSize: '0.75rem',
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: b.isFriday ? '#fffbeb' : '#eff6ff',
                          border: `1px solid ${b.isFriday ? '#fde68a' : '#bfdbfe'}`,
                          color: b.isFriday ? '#92400e' : '#1e40af',
                          fontWeight: 500,
                        }}
                      >
                        H{idx + 1} · {formatIndonesianFullDate(b.date).split(',')[0]}: <strong>{b.capacity} siswa</strong> ({b.hours.replace(' WITA', '')})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncQueue}
                style={{
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#1a56db',
                  color: '#ffffff',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: syncing ? 'not-allowed' : 'pointer',
                  opacity: syncing ? 0.7 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                {syncing
                  ? <RefreshCw size={14} strokeWidth={2} style={{ animation: 'spin 1s linear infinite' }} />
                  : <Sparkles size={14} strokeWidth={1.75} />}
                {syncing ? 'Memperbarui jadwal...' : 'Simpan & perbarui jadwal antrian'}
              </button>
            </div>
          )}
        </section>

        {/* ─ Filter per Hari / Tanggal Daftar Ulang ──────────────────────────── */}
        {availableDays.length > 1 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 14, paddingBottom: 2 }}>
            <button
              type="button"
              onClick={() => setSelectedDay('all')}
              style={{
                padding: '6px 12px',
                borderRadius: 999,
                border: `1px solid ${selectedDay === 'all' ? '#1a56db' : '#cbd5e1'}`,
                background: selectedDay === 'all' ? '#1a56db' : '#ffffff',
                color: selectedDay === 'all' ? '#ffffff' : '#334155',
                fontSize: '0.75rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              Semua hari ({queue.length})
            </button>
            {availableDays.map((d, idx) => {
              const active = selectedDay === d.date
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDay(d.date)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: `1px solid ${active ? '#1a56db' : '#cbd5e1'}`,
                    background: active ? '#1a56db' : '#ffffff',
                    color: active ? '#ffffff' : '#334155',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  Hari {idx + 1}: {formatIndonesianFullDate(d.date)} ({d.count})
                </button>
              )
            })}
          </div>
        )}

        {/* ─ Stats Mini ─────────────────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 16 }}>
          {[
            { label: 'Menunggu',  value: stats.menunggu,  dot: '#64748b' },
            { label: 'Dipanggil', value: stats.dipanggil, dot: '#b45309' },
            { label: 'Hadir',     value: stats.hadir,     dot: '#15803d' },
            { label: 'Selesai',   value: stats.selesai,   dot: '#1a56db' },
          ].map((s) => (
            <div
              key={s.label}
              style={{
                background: '#ffffff',
                borderRadius: 10,
                padding: '12px 8px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              }}
            >
              <p
                style={{
                  fontSize: '1.375rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {s.value}
              </p>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot }} />
                <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 500 }}>{s.label}</span>
              </div>
            </div>
          ))}
        </div>

        {/* ─ Queue List ─────────────────────────────────────────────────────── */}
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} style={{ height: 80, background: '#e2e8f0', borderRadius: 12, opacity: 0.5 }} />
            ))}
          </div>
        ) : visibleQueue.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 20px',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
            }}
          >
            <Users2 size={36} strokeWidth={1.5} style={{ color: '#94a3b8', margin: '0 auto 12px' }} />
            <p style={{ fontWeight: 600, color: '#334155', fontSize: '0.9375rem' }}>Belum ada peserta di antrian ini</p>
            <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 4 }}>
              {activeTab === 'verifikasi'
                ? 'Pendaftar baru (berstatus Menunggu) otomatis masuk ke daftar antrian ini begitu selesai mendaftar'
                : 'Peserta otomatis masuk ke daftar antrian ini begitu ditetapkan Lulus di menu Pengumuman'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {visibleQueue.map((item) => {
              const sc = STATUS_CONFIG[item.status]
              const isSaving = saving === item.id
              const isCalled = item.status === 'dipanggil'
              return (
                <div
                  key={item.id}
                  style={{
                    background: isCalled ? '#fffbeb' : '#ffffff',
                    border: `1px solid ${isCalled ? '#fde68a' : '#e2e8f0'}`,
                    borderRadius: 12,
                    padding: '14px 16px',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Nomor */}
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 10,
                        background: sc.bg,
                        border: `1px solid ${sc.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: '1.125rem',
                          fontWeight: 700,
                          color: sc.color,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {item.nomor_antrian}
                      </span>
                    </div>

                    {/* Info */}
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
                        {item.nama_peserta}
                      </p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: sc.color,
                            background: sc.bg,
                            border: `1px solid ${sc.border}`,
                            padding: '1px 8px',
                            borderRadius: 999,
                          }}
                        >
                          {sc.label}
                        </span>
                        {item.jalur && (
                          <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'capitalize' }}>
                            Jalur {item.jalur}
                          </span>
                        )}
                      </div>
                      {item.call_time && (
                        <p
                          style={{
                            fontSize: '0.75rem',
                            color: '#64748b',
                            marginTop: 4,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          <Clock size={12} strokeWidth={1.75} /> Dipanggil pukul {new Date(item.call_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                      {item.status === 'menunggu' && (
                        <button
                          onClick={() => updateStatus(item.id, 'dipanggil')}
                          disabled={!!saving}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background: '#b45309',
                            color: '#ffffff',
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            opacity: saving ? 0.6 : 1,
                          }}
                        >
                          {isSaving
                            ? <RefreshCw size={12} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                            : <Bell size={12} strokeWidth={1.75} />}
                          Panggil
                        </button>
                      )}
                      {item.status === 'dipanggil' && (
                        <>
                          <button
                            onClick={() => updateStatus(item.id, 'hadir')}
                            disabled={!!saving}
                            style={{
                              padding: '7px 12px',
                              borderRadius: 8,
                              border: 'none',
                              background: '#15803d',
                              color: '#ffffff',
                              fontWeight: 600,
                              fontSize: '0.75rem',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 5,
                            }}
                          >
                            <UserCheck size={12} strokeWidth={1.75} /> Hadir
                          </button>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              onClick={() => updateStatus(item.id, 'dipanggil')}
                              disabled={!!saving}
                              style={{
                                padding: '5px 8px',
                                borderRadius: 8,
                                border: '1px solid #fde68a',
                                background: '#ffffff',
                                color: '#b45309',
                                fontWeight: 600,
                                fontSize: '0.75rem',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <Bell size={11} strokeWidth={1.75} /> Ulang
                            </button>
                            <button
                              onClick={() => updateStatus(item.id, 'lewat')}
                              disabled={!!saving}
                              style={{
                                padding: '5px 8px',
                                borderRadius: 8,
                                border: '1px solid #fecaca',
                                background: '#fef2f2',
                                color: '#dc2626',
                                fontWeight: 600,
                                fontSize: '0.75rem',
                                cursor: 'pointer',
                              }}
                            >
                              Lewat
                            </button>
                          </div>
                        </>
                      )}
                      {item.status === 'hadir' && (
                        <button
                          onClick={() => updateStatus(item.id, 'selesai')}
                          disabled={!!saving}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background: '#1a56db',
                            color: '#ffffff',
                            fontWeight: 600,
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                          }}
                        >
                          <CheckCheck size={13} strokeWidth={1.75} /> Selesai
                        </button>
                      )}
                      {(item.status === 'selesai' || item.status === 'lewat') && (
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: sc.bg,
                            border: `1px solid ${sc.border}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Hash size={14} strokeWidth={1.75} style={{ color: sc.color }} />
                        </div>
                      )}
                    </div>
                  </div>

                  {(item.no_hp || item.jadwal_tanggal) && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: '1px solid #e2e8f0',
                      }}
                    >
                      {item.jadwal_tanggal && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <CalendarDays size={12} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                          <span style={{ fontSize: '0.75rem', color: '#334155', fontWeight: 500 }}>
                            {formatIndonesianFullDate(item.jadwal_tanggal)}
                            {item.jam_kedatangan ? ` · ${item.jam_kedatangan}` : ''}
                          </span>
                        </div>
                      )}
                      {item.no_hp && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Phone size={12} strokeWidth={1.75} style={{ color: '#64748b' }} />
                          <span style={{ fontSize: '0.75rem', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                            {item.no_hp}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      </AnimatePresence>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
