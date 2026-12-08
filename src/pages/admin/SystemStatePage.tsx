import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Settings2, Activity, Calendar, Users, ChevronRight, Clock,
  CheckCircle, AlertCircle, Save, RefreshCw, Info, KeyRound,
  MapPin, Trophy, Heart, ArrowLeftRight, FileUp, ScanLine,
  RotateCcw, Trash2, AlertTriangle, MessageSquare, Send,
  Wifi, WifiOff, ExternalLink
} from 'lucide-react'
import { useSystemStore } from '@/store'
import { useSystemSettings } from '@/hooks/useAdminData'
import { changeAdminPin } from '@/lib/adminAuth'
import { supabase } from '@/lib/supabase'
import {
  syncLulusQueue,
  syncVerifikasiQueue,
  formatIndonesianFullDate,
  formatPeriodHoursLabel,
  buildDailySchedulePlan,
} from '@/lib/queueSync'
import {
  sendTestWa,
  diagnoseWaSetup,
  checkFonnteDeviceStatus,
  type WaDiagnosis,
  type FonnteDeviceStatus,
} from '@/lib/whatsapp'
import type { SystemState, JalurPendaftaran } from '@/types'

const JALUR_ITEMS: { key: JalurPendaftaran; label: string; desc: string; icon: typeof MapPin }[] = [
  { key: 'domisili', label: 'Jalur Domisili', desc: 'Berdasarkan jarak rumah ke sekolah', icon: MapPin },
  { key: 'prestasi', label: 'Jalur Prestasi', desc: 'Prestasi akademik dan non-akademik', icon: Trophy },
  { key: 'afirmasi', label: 'Jalur Afirmasi', desc: 'Keluarga kurang mampu (KIP/PKH/SKTM)', icon: Heart },
  { key: 'mutasi',   label: 'Jalur Mutasi',   desc: 'Perpindahan tugas orang tua', icon: ArrowLeftRight },
]

// ─── State Flow ───────────────────────────────────────────────────────────────

const STATE_FLOW: { key: SystemState; label: string; desc: string; color: string; bg: string; border: string }[] = [
  { key: 'pendaftaran_dibuka',   label: 'Pendaftaran Dibuka',   desc: 'Calon siswa dapat mengisi formulir', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
  { key: 'pendaftaran_ditutup',  label: 'Pendaftaran Ditutup',  desc: 'Masa pendaftaran berakhir',          color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  { key: 'verifikasi',           label: 'Verifikasi Dokumen',   desc: 'Panitia memverifikasi berkas',       color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' },
  { key: 'pengumuman_kelulusan', label: 'Pengumuman Kelulusan', desc: 'Hasil seleksi diumumkan',            color: '#1e40af', bg: '#eff6ff', border: '#bfdbfe' },
  { key: 'daftar_ulang',         label: 'Daftar Ulang',         desc: 'Peserta lulus mendaftar ulang',      color: '#1a56db', bg: '#eff6ff', border: '#bfdbfe' },
  { key: 'spmb_selesai',         label: 'SPMB Selesai',         desc: 'Seluruh proses telah selesai',       color: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
]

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
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
      onClick={onClose}
    >
      {type === 'success' ? <CheckCircle size={15} strokeWidth={1.75} /> : <AlertCircle size={15} strokeWidth={1.75} />}
      {msg}
    </motion.div>
  )
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function SystemStatePage() {
  const {
    setState: setStoreState,
    activeJalur: storeActiveJalur,
    setActiveJalur: setStoreActiveJalur,
    studentUploadEnabled: storeStudentUpload,
    setStudentUploadEnabled: setStoreStudentUpload,
    waAutoEnabled: storeWaAuto,
    setWaAutoEnabled: setStoreWaAuto,
    setVerificationSchedule,
    setReRegistrationDates,
    setReRegistrationHours,
  } = useSystemStore()
  const { settings, loading, updateSettings, refresh } = useSystemSettings()

  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [confirmState, setConfirmState] = useState<SystemState | null>(null)

  // Ganti PIN Admin
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmNewPin, setConfirmNewPin] = useState('')
  const [savingPin, setSavingPin] = useState(false)

  // Reset Counter Nomor Pendaftaran / Antrian
  const [resetModalMode, setResetModalMode] = useState<'counter' | 'clear' | null>(null)
  const [resetStartNum, setResetStartNum] = useState('1')
  const [resetPin, setResetPin] = useState('')
  const [resettingCounter, setResettingCounter] = useState(false)

  // Tes kirim WhatsApp Fonnte & status koneksi WA Business
  const [testWaPhone, setTestWaPhone] = useState('')
  const [sendingTestWa, setSendingTestWa] = useState(false)
  const [waDiag, setWaDiag] = useState<WaDiagnosis | null>(null)
  const [diagnosingWa, setDiagnosingWa] = useState(false)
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

  // Local editable fields
  const [quota, setQuota] = useState('')
  const [verifDailyQuota, setVerifDailyQuota] = useState('')
  const [dailyQuota, setDailyQuota] = useState('')
  const [regStart, setRegStart] = useState('')
  const [regEnd, setRegEnd] = useState('')
  const [verifStart, setVerifStart] = useState('')
  const [verifEnd, setVerifEnd] = useState('')
  const [verifHours, setVerifHours] = useState('08.00 - 12.00 WITA')
  const [reRegStart, setReRegStart] = useState('')
  const [reRegEnd, setReRegEnd] = useState('')
  const [reRegHours, setReRegHours] = useState('08.00 - 12.00 WITA')
  const [editMode, setEditMode] = useState(false)

  const enterEdit = () => {
    if (!settings) return
    setQuota(String(settings.registration_quota))
    setVerifDailyQuota(settings.verification_daily_quota ? String(settings.verification_daily_quota) : '')
    setDailyQuota(settings.re_registration_daily_quota ? String(settings.re_registration_daily_quota) : '')
    setRegStart(settings.registration_start?.slice(0, 10) ?? '')
    setRegEnd(settings.registration_end?.slice(0, 10) ?? '')
    setVerifStart(settings.verification_start?.slice(0, 10) ?? '')
    setVerifEnd(settings.verification_end?.slice(0, 10) ?? '')
    setVerifHours(settings.verification_hours?.trim() || '08.00 - 12.00 WITA')
    setReRegStart(settings.re_registration_start?.slice(0, 10) ?? '')
    setReRegEnd(settings.re_registration_end?.slice(0, 10) ?? '')
    setReRegHours(settings.re_registration_hours?.trim() || '08.00 - 12.00 WITA')
    setEditMode(true)
  }

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const handleChangeState = async (newState: SystemState) => {
    setConfirmState(null)
    setSaving(true)
    const { error } = await updateSettings({ state: newState, updated_by: 'admin' })
    if (!error) {
      setStoreState(newState)
      if (newState === 'verifikasi') {
        const res = await syncVerifikasiQueue({
          startDate: settings?.verification_start?.slice(0, 10),
          endDate: settings?.verification_end?.slice(0, 10),
          totalQuota: settings?.registration_quota ?? 160,
          jamKedatangan: settings?.verification_hours?.trim() || '08.00 - 12.00 WITA',
          maxPerDay: settings?.verification_daily_quota ?? 0,
        })
        setSaving(false)
        if (res.error) {
          showToast('Status diubah ke Verifikasi, namun sinkron antrian gagal: ' + res.error, 'error')
        } else if (res.total > 0) {
          showToast(`Verifikasi aktif · ${res.total} pendaftar menunggu masuk antrian verifikasi`, 'success')
        } else {
          showToast('Status diubah ke Verifikasi (belum ada pendaftar berstatus Menunggu)', 'success')
        }
        return
      }
      if (newState === 'daftar_ulang') {
        const res = await syncLulusQueue({
          startDate: settings?.re_registration_start?.slice(0, 10),
          endDate: settings?.re_registration_end?.slice(0, 10),
          totalQuota: settings?.registration_quota ?? 160,
          jamKedatangan: settings?.re_registration_hours?.trim() || '08.00 - 12.00 WITA',
          maxPerDay: settings?.re_registration_daily_quota ?? 0,
        })
        setSaving(false)
        if (res.error) {
          showToast('Status diubah ke Daftar Ulang, namun sinkron antrian gagal: ' + res.error, 'error')
        } else if (res.total > 0) {
          showToast(`Daftar Ulang aktif · ${res.total} siswa lulus masuk antrian (mengikuti nomor pendaftaran)`, 'success')
        } else {
          showToast('Status diubah ke Daftar Ulang (belum ada siswa ditetapkan Lulus)', 'success')
        }
        return
      }
      setSaving(false)
      showToast('Status sistem berhasil diperbarui', 'success')
    } else {
      setSaving(false)
      showToast('Gagal memperbarui: ' + error, 'error')
    }
  }

  const activeJalurList: JalurPendaftaran[] = Array.isArray(settings?.active_jalur)
    ? settings.active_jalur
    : storeActiveJalur

  const handleToggleJalur = async (key: JalurPendaftaran) => {
    const isOn = activeJalurList.includes(key)
    const next = isOn
      ? activeJalurList.filter((j) => j !== key)
      : [...activeJalurList, key]

    setStoreActiveJalur(next)
    const { error } = await updateSettings({ active_jalur: next, updated_by: 'admin' })
    if (!error) {
      const label = JALUR_ITEMS.find((j) => j.key === key)?.label ?? key
      showToast(`${label} ${isOn ? 'ditutup' : 'dibuka'}`, 'success')
    } else {
      setStoreActiveJalur(activeJalurList)
      showToast('Gagal memperbarui jalur: ' + error, 'error')
    }
  }

  const isStudentUploadEnabled =
    typeof settings?.student_upload_enabled === 'boolean'
      ? settings.student_upload_enabled
      : storeStudentUpload

  const handleToggleStudentUpload = async () => {
    const next = !isStudentUploadEnabled
    setStoreStudentUpload(next)
    const { error } = await updateSettings({ student_upload_enabled: next, updated_by: 'admin' })
    if (!error) {
      showToast(
        next
          ? 'Mode diubah: Siswa mengunggah dokumen saat mendaftar'
          : 'Mode diubah: Dokumen dipindai panitia saat verifikasi / daftar ulang',
        'success'
      )
    } else {
      setStoreStudentUpload(isStudentUploadEnabled)
      showToast('Gagal menyimpan mode dokumen: ' + error, 'error')
    }
  }

  const isWaAutoEnabled =
    typeof settings?.wa_auto_enabled === 'boolean'
      ? settings.wa_auto_enabled
      : storeWaAuto

  const handleToggleWaAuto = async () => {
    const next = !isWaAutoEnabled
    setStoreWaAuto(next)
    const { error } = await updateSettings({ wa_auto_enabled: next, updated_by: 'admin' })
    if (!error) {
      showToast(
        next
          ? 'Notifikasi WhatsApp otomatis diaktifkan (Slot Daftar & Kelulusan)'
          : 'Notifikasi WhatsApp otomatis dimatikan',
        'success'
      )
    } else {
      setStoreWaAuto(isWaAutoEnabled)
      showToast('Gagal menyimpan pengaturan WA: ' + error, 'error')
    }
  }

  const handleDiagnoseWa = async () => {
    setDiagnosingWa(true)
    const result = await diagnoseWaSetup()
    setWaDiag(result)
    if (result.deviceInfo) setWaDevice(result.deviceInfo)
    setDiagnosingWa(false)
  }

  const handleSendTestWa = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanPhone = testWaPhone.replace(/\D/g, '')
    if (cleanPhone.length < 9) {
      showToast('Masukkan nomor WhatsApp tujuan yang valid (08xxx)', 'error')
      return
    }
    setSendingTestWa(true)
    const res = await sendTestWa(cleanPhone)
    setSendingTestWa(false)
    if (res.ok) {
      showToast('Pesan uji coba WhatsApp berhasil dikirim via Fonnte', 'success')
    } else {
      showToast(res.error ?? 'Gagal mengirim pesan uji coba WA', 'error')
    }
  }

  const handleSaveSettings = async () => {
    setSaving(true)
    const parsedVerifDailyQuota = Math.max(0, Number(verifDailyQuota) || 0)
    const parsedDailyQuota = Math.max(0, Number(dailyQuota) || 0)
    const nextVerifStart = verifStart ? new Date(`${verifStart}T00:00:00`).toISOString() : undefined
    const nextVerifEnd = verifEnd ? new Date(`${verifEnd}T23:59:59`).toISOString() : undefined
    const cleanVerifHours = verifHours.trim() || '08.00 - 12.00 WITA'
    const nextReRegStart = reRegStart ? new Date(`${reRegStart}T00:00:00`).toISOString() : undefined
    const nextReRegEnd = reRegEnd ? new Date(`${reRegEnd}T23:59:59`).toISOString() : undefined
    const cleanReRegHours = reRegHours.trim() || '08.00 - 12.00 WITA'

    const { error } = await updateSettings({
      registration_quota: Number(quota),
      verification_daily_quota: parsedVerifDailyQuota,
      re_registration_daily_quota: parsedDailyQuota,
      registration_start: regStart ? new Date(`${regStart}T00:00:00`).toISOString() : undefined,
      registration_end: regEnd ? new Date(`${regEnd}T23:59:59`).toISOString() : undefined,
      verification_start: nextVerifStart,
      verification_end: nextVerifEnd,
      verification_hours: cleanVerifHours,
      re_registration_start: nextReRegStart,
      re_registration_end: nextReRegEnd,
      re_registration_hours: cleanReRegHours,
      updated_by: 'admin',
    })
    if (!error) {
      setVerificationSchedule(nextVerifStart ?? null, nextVerifEnd ?? null, cleanVerifHours, parsedVerifDailyQuota)
      setReRegistrationDates(nextReRegStart ?? null, nextReRegEnd ?? null)
      setReRegistrationHours(cleanReRegHours)
      if (verifStart) {
        await syncVerifikasiQueue({
          startDate: verifStart,
          endDate: verifEnd || undefined,
          totalQuota: Number(quota) || 160,
          jamKedatangan: cleanVerifHours,
          maxPerDay: parsedVerifDailyQuota,
        })
      }
      if (reRegStart) {
        await syncLulusQueue({
          startDate: reRegStart,
          endDate: reRegEnd || undefined,
          totalQuota: Number(quota) || 160,
          jamKedatangan: cleanReRegHours,
          maxPerDay: parsedDailyQuota,
        })
      }
      setSaving(false)
      setEditMode(false)
      showToast('Pengaturan & jadwal antrian otomatis diperbarui', 'success')
    } else {
      setSaving(false)
      showToast('Gagal menyimpan: ' + error, 'error')
    }
  }

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!oldPin.trim() || !newPin.trim()) {
      showToast('Isi PIN lama dan PIN baru', 'error')
      return
    }
    if (newPin.trim().length < 4) {
      showToast('PIN baru minimal 4 karakter', 'error')
      return
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      showToast('Konfirmasi PIN baru tidak cocok', 'error')
      return
    }
    setSavingPin(true)
    const res = await changeAdminPin(oldPin, newPin)
    setSavingPin(false)
    if (res.ok) {
      setOldPin('')
      setNewPin('')
      setConfirmNewPin('')
      showToast('PIN Admin berhasil diubah', 'success')
    } else {
      showToast(res.error ?? 'Gagal mengubah PIN', 'error')
    }
  }

  const openResetModal = (mode: 'counter' | 'clear') => {
    setResetStartNum('1')
    setResetPin('')
    setResetModalMode(mode)
  }

  const handleConfirmResetCounter = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetModalMode) return
    const parsedStart = Math.max(1, Math.floor(Number(resetStartNum) || 1))
    if (!resetPin.trim()) {
      showToast('Masukkan PIN Admin untuk konfirmasi', 'error')
      return
    }
    setResettingCounter(true)
    const { data, error } = await supabase.rpc('reset_registration_counter', {
      pin_input: resetPin.trim(),
      start_from: parsedStart,
      clear_data: resetModalMode === 'clear',
    })
    setResettingCounter(false)

    if (error) {
      showToast(
        error.message.includes('reset_registration_counter')
          ? 'Fungsi reset belum dipasang di Supabase SQL Editor'
          : 'Gagal reset counter: ' + error.message,
        'error'
      )
      return
    }

    const res = data as { success?: boolean; next_number?: string; cleared?: boolean; error?: string } | null
    if (!res?.success) {
      showToast(res?.error ?? 'Gagal mereset nomor pendaftaran', 'error')
      return
    }

    setResetModalMode(null)
    setResetPin('')
    showToast(
      res.cleared
        ? `Data simulasi dihapus · Nomor berikutnya mulai dari ${res.next_number}`
        : `Counter direset · Nomor pendaftaran berikutnya: ${res.next_number}`,
      'success'
    )
  }

  const currentState = settings?.state ?? 'pendaftaran_dibuka'
  const currentIdx = STATE_FLOW.findIndex((s) => s.key === currentState)
  const currentInfo = STATE_FLOW[currentIdx] ?? STATE_FLOW[0]

  const fmt = (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'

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
              Manajemen sistem
            </h1>
          </div>
          <button
            onClick={refresh}
            title="Muat ulang pengaturan"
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
      </header>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 96px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* ─ State Sekarang ─────────────────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '16px 20px',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: currentInfo.bg,
                border: `1px solid ${currentInfo.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Activity size={18} strokeWidth={1.75} style={{ color: currentInfo.color }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 500, color: '#64748b' }}>Status sistem saat ini</p>
              <p style={{ fontWeight: 700, fontSize: '1.0625rem', color: '#0f172a', marginTop: 2 }}>
                {currentInfo.label}
              </p>
              <p style={{ fontSize: '0.8125rem', color: '#475569', marginTop: 2 }}>{currentInfo.desc}</p>
            </div>
          </div>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              color: currentInfo.color,
              background: currentInfo.bg,
              border: `1px solid ${currentInfo.border}`,
              padding: '3px 10px',
              borderRadius: 999,
              flexShrink: 0,
            }}
          >
            Aktif
          </span>
        </section>

        {/* ─ State Machine Flow ─────────────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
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
              <Settings2 size={16} strokeWidth={1.75} style={{ color: '#1a56db' }} />
            </div>
            <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Tahapan status sistem</h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {STATE_FLOW.map((s, idx) => {
              const isActive = s.key === currentState
              const isPast = idx < currentIdx
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => !isActive && setConfirmState(s.key)}
                  disabled={isActive || saving}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    borderRadius: 10,
                    cursor: isActive ? 'default' : 'pointer',
                    border: `1px solid ${isActive ? s.border : '#e2e8f0'}`,
                    background: isActive ? s.bg : isPast ? '#f8fafc' : '#ffffff',
                    transition: 'background 0.15s ease-out, border-color 0.15s ease-out',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: isActive ? s.color : isPast ? '#e2e8f0' : '#f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isPast ? (
                        <CheckCircle size={14} strokeWidth={1.75} style={{ color: '#64748b' }} />
                      ) : isActive ? (
                        <Activity size={14} strokeWidth={1.75} style={{ color: '#ffffff' }} />
                      ) : (
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                          {idx + 1}
                        </span>
                      )}
                    </div>
                    <div style={{ textAlign: 'left' }}>
                      <p style={{ fontSize: '0.875rem', fontWeight: 600, color: isActive ? s.color : isPast ? '#64748b' : '#0f172a' }}>
                        {s.label}
                      </p>
                      <p style={{ fontSize: '0.75rem', color: isActive ? s.color : '#64748b', marginTop: 2 }}>
                        {s.desc}
                      </p>
                    </div>
                  </div>
                  {!isActive && <ChevronRight size={16} strokeWidth={1.75} style={{ color: '#94a3b8', flexShrink: 0 }} />}
                  {isActive && (
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: s.color,
                        background: '#ffffff',
                        padding: '2px 10px',
                        borderRadius: 999,
                        border: `1px solid ${s.border}`,
                      }}
                    >
                      Aktif
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div
            style={{
              marginTop: 12,
              padding: '10px 12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              display: 'flex',
              gap: 8,
              alignItems: 'flex-start',
            }}
          >
            <Info size={15} strokeWidth={1.75} style={{ color: '#1a56db', marginTop: 1, flexShrink: 0 }} />
            <p style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.5 }}>
              Pilih tahapan lain untuk berpindah status. Perubahan akan langsung berlaku bagi seluruh calon siswa.
            </p>
          </div>
        </section>

        {/* ─ Toggle Buka/Tutup per Jalur Masuk ──────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
            <div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>
                Jalur pendaftaran aktif
              </h2>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 2 }}>
                Aktifkan hanya jalur yang sedang dibuka pada tahap pendaftaran saat ini
              </p>
            </div>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 999,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                color: '#1a56db',
                flexShrink: 0,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {activeJalurList.length}/4 aktif
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {JALUR_ITEMS.map((item) => {
              const Icon = item.icon
              const isOn = activeJalurList.includes(item.key)
              return (
                <div
                  key={item.key}
                  onClick={() => handleToggleJalur(item.key)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleToggleJalur(item.key)
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: isOn ? '#ffffff' : '#f8fafc',
                    border: `1px solid ${isOn ? '#bfdbfe' : '#e2e8f0'}`,
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease-out, background 0.15s ease-out',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 8,
                        background: isOn ? '#eff6ff' : '#f1f5f9',
                        border: `1px solid ${isOn ? '#bfdbfe' : '#e2e8f0'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={17} strokeWidth={1.75} color={isOn ? '#1a56db' : '#64748b'} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: isOn ? '#0f172a' : '#64748b' }}>
                          {item.label}
                        </span>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            padding: '1px 8px',
                            borderRadius: 999,
                            background: isOn ? '#f0fdf4' : '#f1f5f9',
                            color: isOn ? '#15803d' : '#64748b',
                            border: `1px solid ${isOn ? '#bbf7d0' : '#e2e8f0'}`,
                          }}
                        >
                          {isOn ? 'Dibuka' : 'Ditutup'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.75rem', color: isOn ? '#475569' : '#94a3b8', marginTop: 2 }}>
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  {/* Switch Toggle */}
                  <div
                    style={{
                      width: 44,
                      height: 24,
                      borderRadius: 999,
                      padding: 2,
                      background: isOn ? '#15803d' : '#cbd5e1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isOn ? 'flex-end' : 'flex-start',
                      flexShrink: 0,
                      transition: 'background 0.18s ease-out',
                    }}
                  >
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: '#ffffff',
                        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.2)',
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* ─ Mode Pengunggahan Dokumen Siswa ────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
            <div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>
                Mode unggah dokumen siswa
              </h2>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 2 }}>
                Tentukan apakah calon siswa wajib mengunggah berkas saat mendaftar atau cukup dipindai oleh panitia
              </p>
            </div>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 999,
                background: isStudentUploadEnabled ? '#f0fdf4' : '#eff6ff',
                border: `1px solid ${isStudentUploadEnabled ? '#bbf7d0' : '#bfdbfe'}`,
                color: isStudentUploadEnabled ? '#15803d' : '#1a56db',
                flexShrink: 0,
              }}
            >
              {isStudentUploadEnabled ? 'Upload siswa aktif' : 'Scan panitia'}
            </span>
          </div>

          <div
            onClick={handleToggleStudentUpload}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                void handleToggleStudentUpload()
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '14px',
              borderRadius: 10,
              background: isStudentUploadEnabled ? '#ffffff' : '#f8fafc',
              border: `1px solid ${isStudentUploadEnabled ? '#bfdbfe' : '#e2e8f0'}`,
              cursor: 'pointer',
              transition: 'border-color 0.15s ease-out, background 0.15s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {isStudentUploadEnabled
                  ? <FileUp size={17} strokeWidth={1.75} color="#1a56db" />
                  : <ScanLine size={17} strokeWidth={1.75} color="#1a56db" />}
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
                  {isStudentUploadEnabled
                    ? 'Siswa mengunggah dokumen saat mendaftar'
                    : 'Siswa tidak perlu mengunggah dokumen saat mendaftar'}
                </p>
                <p style={{ fontSize: '0.75rem', color: '#475569', marginTop: 4, lineHeight: 1.5 }}>
                  {isStudentUploadEnabled
                    ? 'Formulir pendaftaran menampilkan 7 langkah (termasuk Upload Dokumen). Panitia tetap dapat mengganti atau memindai ulang berkas saat verifikasi.'
                    : 'Formulir pendaftaran otomatis menjadi 6 langkah (langkah Upload Dokumen dilewati). Berkas fisik dibawa saat verifikasi/daftar ulang lalu dipindai atau di-bulk upload oleh panitia.'}
                </p>
              </div>
            </div>

            {/* Switch Toggle */}
            <div
              style={{
                width: 44,
                height: 24,
                borderRadius: 999,
                padding: 2,
                background: isStudentUploadEnabled ? '#15803d' : '#cbd5e1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isStudentUploadEnabled ? 'flex-end' : 'flex-start',
                flexShrink: 0,
                transition: 'background 0.18s ease-out',
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  background: '#ffffff',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.2)',
                }}
              />
            </div>
          </div>
        </section>

        {/* ─ Notifikasi WhatsApp Otomatis (Fonnte) ──────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
            <div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>
                Notifikasi WhatsApp otomatis (Fonnte)
              </h2>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 2 }}>
                Aktif 2 pesan/siswa: (1) Konfirmasi Daftar & Jadwal Verifikasi, (2) Pengumuman Kelulusan khusus siswa Lulus
              </p>
            </div>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 999,
                background: isWaAutoEnabled ? '#f0fdf4' : '#f8fafc',
                border: `1px solid ${isWaAutoEnabled ? '#bbf7d0' : '#e2e8f0'}`,
                color: isWaAutoEnabled ? '#15803d' : '#64748b',
                flexShrink: 0,
              }}
            >
              {isWaAutoEnabled ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>

          <div
            onClick={handleToggleWaAuto}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                void handleToggleWaAuto()
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '14px',
              borderRadius: 10,
              background: isWaAutoEnabled ? '#ffffff' : '#f8fafc',
              border: `1px solid ${isWaAutoEnabled ? '#bbf7d0' : '#e2e8f0'}`,
              cursor: 'pointer',
              marginBottom: 14,
              transition: 'border-color 0.15s ease-out, background 0.15s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: isWaAutoEnabled ? '#f0fdf4' : '#f1f5f9',
                  border: `1px solid ${isWaAutoEnabled ? '#bbf7d0' : '#e2e8f0'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <MessageSquare size={17} strokeWidth={1.75} color={isWaAutoEnabled ? '#15803d' : '#64748b'} />
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
                  {isWaAutoEnabled
                    ? 'Pengiriman WA otomatis aktif'
                    : 'Pengiriman WA otomatis dimatikan'}
                </p>
                <p style={{ fontSize: '0.75rem', color: '#475569', marginTop: 4, lineHeight: 1.5 }}>
                  Memerlukan Environment Variable <code style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: 4 }}>FONNTE_TOKEN</code> di Vercel. Siswa yang ditolak tidak dikirimi pesan otomatis (dihubungi pribadi oleh panitia).
                </p>
              </div>
            </div>

            {/* Switch Toggle */}
            <div
              style={{
                width: 44,
                height: 24,
                borderRadius: 999,
                padding: 2,
                background: isWaAutoEnabled ? '#15803d' : '#cbd5e1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isWaAutoEnabled ? 'flex-end' : 'flex-start',
                flexShrink: 0,
                transition: 'background 0.18s ease-out',
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  background: '#ffffff',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.2)',
                }}
              />
            </div>
          </div>

          {/* Status Koneksi Perangkat WA Business (Fonnte) */}
          {waDevice && !waDevice.unavailableLocal && (
            <div
              style={{
                marginBottom: 14,
                padding: '12px 14px',
                borderRadius: 10,
                background: waDevice.connected ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${waDevice.connected ? '#bbf7d0' : '#fecaca'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
                {waDevice.connected
                  ? <Wifi size={17} strokeWidth={1.75} color="#15803d" style={{ flexShrink: 0 }} />
                  : <WifiOff size={17} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0 }} />}
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: '0.8125rem', fontWeight: 700, color: waDevice.connected ? '#15803d' : '#dc2626' }}>
                    {waDevice.connected
                      ? 'Perangkat WA Business terhubung'
                      : 'Perangkat WA Business terputus / logout'}
                  </p>
                  <p style={{ fontSize: '0.75rem', color: waDevice.connected ? '#166534' : '#991b1b', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                    {waDevice.connected
                      ? [
                          waDevice.device ? `Nomor: ${waDevice.device}` : null,
                          waDevice.quota ? `Sisa kuota: ${waDevice.quota}` : null,
                          waDevice.packageName ? `Paket: ${waDevice.packageName}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : waDevice.error || 'Silakan login ke Fonnte dan scan ulang QR WhatsApp Business.'}
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {!waDevice.connected && (
                  <a
                    href="https://md.fonnte.com/new/device.php"
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      height: 30,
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
                    Scan QR
                    <ExternalLink size={12} strokeWidth={2} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={refreshWaDevice}
                  disabled={checkingWaDevice}
                  style={{
                    height: 30,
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

          {/* Diagnosa Konfigurasi WA */}
          <div style={{ marginBottom: 14 }}>
            <button
              type="button"
              onClick={handleDiagnoseWa}
              disabled={diagnosingWa}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid #bfdbfe',
                background: '#eff6ff',
                color: '#1e40af',
                fontSize: '0.8125rem',
                fontWeight: 600,
                cursor: diagnosingWa ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {diagnosingWa
                ? <RefreshCw size={14} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                : <Info size={14} strokeWidth={1.75} />}
              Periksa konfigurasi WhatsApp
            </button>

            {waDiag && (
              <div
                style={{
                  marginTop: 10,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {[
                  { ok: waDiag.settingColumnOk, label: 'Kolom wa_auto_enabled di database' },
                  { ok: waDiag.logColumnOk, label: 'Kolom wa_log di database' },
                  { ok: waDiag.enabled === true, label: waDiag.enabled === true ? 'Toggle WA otomatis: Aktif' : 'Toggle WA otomatis: Nonaktif (nyalakan dulu)' },
                  { ok: waDiag.apiOk, label: 'Endpoint /api/send-wa terpasang' },
                  {
                    ok: waDiag.deviceConnected === true,
                    label:
                      waDiag.deviceConnected === true
                        ? `Perangkat WA Business terhubung${waDiag.deviceInfo?.device ? ` (${waDiag.deviceInfo.device})` : ''}`
                        : 'Perangkat WA Business di Fonnte terputus / logout',
                  },
                ].map((row) => (
                  <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78125rem', color: row.ok ? '#15803d' : '#dc2626', fontWeight: 500 }}>
                    {row.ok
                      ? <CheckCircle size={14} strokeWidth={1.75} />
                      : <AlertCircle size={14} strokeWidth={1.75} />}
                    {row.label}
                  </div>
                ))}
                {waDiag.messages.length > 0 && (
                  <p style={{ fontSize: '0.71875rem', color: '#991b1b', lineHeight: 1.5, marginTop: 4, wordBreak: 'break-word' }}>
                    {waDiag.messages.join(' | ')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Tes Kirim WA */}
          <form
            onSubmit={handleSendTestWa}
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: 12,
            }}
          >
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
              Uji koneksi Fonnte (kirim pesan tes ke nomor Anda)
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="tel"
                inputMode="numeric"
                value={testWaPhone}
                onChange={(e) => setTestWaPhone(e.target.value.replace(/\D/g, '').slice(0, 14))}
                placeholder="08xxxxxxxxxx"
                style={{ flex: 1, padding: '9px 12px', fontSize: '0.875rem', fontVariantNumeric: 'tabular-nums' }}
              />
              <button
                type="submit"
                disabled={sendingTestWa || !testWaPhone.trim()}
                style={{
                  padding: '0 14px',
                  borderRadius: 10,
                  border: 'none',
                  background: sendingTestWa || !testWaPhone.trim() ? '#cbd5e1' : '#1a56db',
                  color: '#ffffff',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: sendingTestWa || !testWaPhone.trim() ? 'not-allowed' : 'pointer',
                  flexShrink: 0,
                }}
              >
                {sendingTestWa
                  ? <RefreshCw size={14} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                  : <Send size={14} strokeWidth={1.75} />}
                Tes kirim
              </button>
            </div>
          </form>
        </section>

        {/* ─ Kuota & Jadwal ─────────────────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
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
                <Calendar size={16} strokeWidth={1.75} style={{ color: '#1a56db' }} />
              </div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Kuota & jadwal</h2>
            </div>
            {!editMode && (
              <button
                onClick={enterEdit}
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#1a56db',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 8,
                  padding: '6px 12px',
                  cursor: 'pointer',
                }}
              >
                Ubah
              </button>
            )}
          </div>

          {!editMode ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: 'Kuota total', value: settings?.registration_quota ? `${settings.registration_quota} siswa` : '—', icon: Users },
                { label: 'Buka pendaftaran', value: fmt(settings?.registration_start), icon: Calendar },
                { label: 'Tutup pendaftaran', value: fmt(settings?.registration_end), icon: Calendar },
                { label: 'Mulai verifikasi berkas', value: settings?.verification_start ? formatIndonesianFullDate(settings.verification_start) : '—', icon: Calendar },
                { label: 'Selesai verifikasi berkas', value: settings?.verification_end ? formatIndonesianFullDate(settings.verification_end) : '—', icon: Calendar },
                { label: 'Jam verifikasi berkas', value: formatPeriodHoursLabel(settings?.verification_hours), icon: Clock },
                {
                  label: 'Pembagian harian verifikasi',
                  value: buildDailySchedulePlan({
                    startDate: settings?.verification_start,
                    endDate: settings?.verification_end,
                    totalQuota: settings?.registration_quota ?? 160,
                    maxPerDay: settings?.verification_daily_quota ?? 0,
                    jamKedatangan: settings?.verification_hours,
                  }).summaryText,
                  icon: Users,
                },
                { label: 'Mulai daftar ulang', value: settings?.re_registration_start ? formatIndonesianFullDate(settings.re_registration_start) : '—', icon: Calendar },
                { label: 'Selesai daftar ulang', value: settings?.re_registration_end ? formatIndonesianFullDate(settings.re_registration_end) : '—', icon: Calendar },
                { label: 'Jam daftar ulang', value: formatPeriodHoursLabel(settings?.re_registration_hours), icon: Clock },
                {
                  label: 'Pembagian harian daftar ulang',
                  value: buildDailySchedulePlan({
                    startDate: settings?.re_registration_start,
                    endDate: settings?.re_registration_end,
                    totalQuota: settings?.registration_quota ?? 160,
                    maxPerDay: settings?.re_registration_daily_quota ?? 0,
                    jamKedatangan: settings?.re_registration_hours,
                  }).summaryText,
                  icon: Users,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 14px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <item.icon size={14} strokeWidth={1.75} style={{ color: '#64748b', flexShrink: 0 }} />
                    <span style={{ fontSize: '0.8125rem', color: '#475569', fontWeight: 500 }}>{item.label}</span>
                  </div>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                  Kuota total siswa
                </label>
                <input type="number" value={quota} onChange={(e) => setQuota(e.target.value)} min={1} max={500} />
              </div>

              {/* Blok 1: Pendaftaran */}
              <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a' }}>Periode pendaftaran</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }}>Buka pendaftaran</label>
                    <input type="date" value={regStart} onChange={(e) => setRegStart(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }}>Tutup pendaftaran</label>
                    <input type="date" value={regEnd} onChange={(e) => setRegEnd(e.target.value)} />
                  </div>
                </div>
              </div>

              {/* Blok 2: Verifikasi Berkas */}
              <div style={{ padding: 12, borderRadius: 10, background: '#f0f9ff', border: '1px solid #bae6fd', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0369a1' }}>Tahap 1 · Jadwal verifikasi berkas</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Mulai verifikasi</label>
                    <input type="date" value={verifStart} onChange={(e) => setVerifStart(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Selesai verifikasi</label>
                    <input type="date" value={verifEnd} onChange={(e) => setVerifEnd(e.target.value)} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Jam kedatangan</label>
                    <input
                      value={verifHours}
                      onChange={(e) => setVerifHours(e.target.value)}
                      placeholder="08.00 - 12.00 WITA"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Kuota per hari (opsional)</label>
                    <input
                      type="number"
                      value={verifDailyQuota}
                      onChange={(e) => setVerifDailyQuota(e.target.value)}
                      min={0}
                      max={500}
                      placeholder="0 = semua 1 hari"
                    />
                  </div>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 500, lineHeight: 1.45 }}>
                  {buildDailySchedulePlan({
                    startDate: verifStart || null,
                    endDate: verifEnd || null,
                    totalQuota: Number(quota) || 160,
                    maxPerDay: Number(verifDailyQuota) || 0,
                    jamKedatangan: verifHours,
                  }).summaryText}
                </p>
                <p style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.45 }}>
                  Kosongkan/isi 0 pada Kuota per hari agar sistem membagi otomatis sesuai jumlah hari kerja (Senin–Kamis 4 jam, Jumat 3 jam, Sabtu–Minggu libur). Setiap siswa menerima 1 hari & jam pasti di WA.
                </p>
              </div>

              {/* Blok 3: Daftar Ulang */}
              <div style={{ padding: 12, borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e40af' }}>Tahap 2 · Jadwal daftar ulang</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Mulai daftar ulang</label>
                    <input type="date" value={reRegStart} onChange={(e) => setReRegStart(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Selesai daftar ulang</label>
                    <input type="date" value={reRegEnd} onChange={(e) => setReRegEnd(e.target.value)} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Jam kedatangan</label>
                    <input
                      value={reRegHours}
                      onChange={(e) => setReRegHours(e.target.value)}
                      placeholder="08.00 - 12.00 WITA"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>Kuota per hari (opsional)</label>
                    <input
                      type="number"
                      value={dailyQuota}
                      onChange={(e) => setDailyQuota(e.target.value)}
                      min={0}
                      max={500}
                      placeholder="0 = semua 1 hari"
                    />
                  </div>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#1e40af', fontWeight: 500, lineHeight: 1.45 }}>
                  {buildDailySchedulePlan({
                    startDate: reRegStart || null,
                    endDate: reRegEnd || null,
                    totalQuota: Number(quota) || 160,
                    maxPerDay: Number(dailyQuota) || 0,
                    jamKedatangan: reRegHours,
                  }).summaryText}
                </p>
                <p style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.45 }}>
                  Kosongkan/isi 0 agar dibagi otomatis proporsional sesuai hari kerja (Senin–Kamis 08.00–12.00, Jumat 08.00–11.00, Sabtu–Minggu libur).
                </p>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setEditMode(false)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    borderRadius: 10,
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#334155',
                    cursor: 'pointer',
                  }}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={saving}
                  style={{
                    flex: 2,
                    padding: '12px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#1a56db',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#ffffff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  {saving
                    ? <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                    : <Save size={15} strokeWidth={1.75} />}
                  Simpan perubahan
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ─ Keamanan: Ganti PIN Admin ──────────────────────────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <KeyRound size={17} strokeWidth={1.75} color="#1a56db" />
            </div>
            <div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>Ganti PIN Admin</h2>
              <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>PIN bawaan awal adalah 123456</p>
            </div>
          </div>

          <form onSubmit={handleChangePin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                PIN lama
              </label>
              <input type="password" inputMode="numeric" value={oldPin} onChange={(e) => setOldPin(e.target.value)} placeholder="Masukkan PIN saat ini" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                  PIN baru
                </label>
                <input type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="Minimal 4 digit" />
              </div>
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                  Konfirmasi PIN baru
                </label>
                <input type="password" inputMode="numeric" value={confirmNewPin} onChange={(e) => setConfirmNewPin(e.target.value)} placeholder="Ulangi PIN baru" />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingPin}
              style={{
                marginTop: 4,
                padding: '12px',
                borderRadius: 10,
                border: 'none',
                background: '#1a56db',
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {savingPin
                ? <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                : <Save size={15} strokeWidth={1.75} />}
              Simpan PIN baru
            </button>
          </form>
        </section>

        {/* ─ Pemeliharaan: Reset Nomor Pendaftaran & Antrian ────────────────── */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: '#fffbeb',
                border: '1px solid #fde68a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <RotateCcw size={17} strokeWidth={1.75} color="#b45309" />
            </div>
            <div>
              <h2 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>
                Reset nomor pendaftaran & antrian
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                Kembalikan urutan ke SPMB-001 (antrian 001) setelah selesai simulasi uji coba
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              type="button"
              onClick={() => openResetModal('counter')}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                border: '1px solid #bfdbfe',
                background: '#eff6ff',
                color: '#1e40af',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <RotateCcw size={15} strokeWidth={1.75} />
              Reset nomor urut saja (tanpa hapus data)
            </button>

            <button
              type="button"
              onClick={() => openResetModal('clear')}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                border: '1px solid #fecaca',
                background: '#fef2f2',
                color: '#dc2626',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Trash2 size={15} strokeWidth={1.75} />
              Hapus semua data simulasi & reset ke SPMB-001
            </button>
          </div>
        </section>
      </div>

      {/* Confirm Dialog */}
      <AnimatePresence>
        {confirmState && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.5)',
              zIndex: 200,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              padding: '0 16px 28px',
            }}
            onClick={() => setConfirmState(null)}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              style={{
                background: '#ffffff',
                borderRadius: 16,
                padding: '24px 20px',
                width: '100%',
                maxWidth: 420,
                border: '1px solid #e2e8f0',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a', marginBottom: 8 }}>
                Konfirmasi perubahan status
              </h3>
              <p style={{ fontSize: '0.875rem', color: '#475569', marginBottom: 20, lineHeight: 1.55 }}>
                Ubah status sistem ke{' '}
                <strong style={{ color: STATE_FLOW.find((s) => s.key === confirmState)?.color }}>
                  {STATE_FLOW.find((s) => s.key === confirmState)?.label}
                </strong>
                ? Perubahan ini akan langsung berlaku bagi seluruh pengguna.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setConfirmState(null)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    borderRadius: 10,
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#334155',
                    fontWeight: 600,
                    fontSize: '0.875rem',
                    cursor: 'pointer',
                  }}
                >
                  Batal
                </button>
                <button
                  onClick={() => handleChangeState(confirmState)}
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
                  Ya, ubah status
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Konfirmasi Reset Nomor Pendaftaran / Antrian */}
      <AnimatePresence>
        {resetModalMode && (() => {
          const previewNum = Math.max(1, Math.floor(Number(resetStartNum) || 1))
          const previewCode = previewNum < 1000 ? String(previewNum).padStart(3, '0') : String(previewNum)
          const isClear = resetModalMode === 'clear'
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(15, 23, 42, 0.54)',
                zIndex: 210,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
              }}
              onClick={() => !resettingCounter && setResetModalMode(null)}
            >
              <motion.form
                onSubmit={handleConfirmResetCounter}
                initial={{ y: 16, scale: 0.96, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                exit={{ y: 12, scale: 0.96, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                style={{
                  background: '#ffffff',
                  borderRadius: 16,
                  padding: '22px 20px',
                  width: '100%',
                  maxWidth: 420,
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 20px 44px rgba(15, 23, 42, 0.22)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <h3 style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a', marginBottom: 6 }}>
                  {isClear ? 'Hapus data simulasi & reset nomor?' : 'Reset counter nomor pendaftaran'}
                </h3>
                <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.55, marginBottom: 14 }}>
                  {isClear
                    ? 'Seluruh pendaftar, catatan dokumen, kelulusan, daftar ulang, dan antrian akan dihapus permanen. Pengaturan sistem, PIN Admin, jenis dokumen, dan pengumuman tetap aman.'
                    : 'Hanya mengatur ulang urutan nomor pendaftaran berikutnya tanpa menghapus pendaftar yang sudah tersimpan.'}
                </p>

                {isClear && (
                  <div
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: 10,
                      padding: '10px 12px',
                      marginBottom: 14,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}
                  >
                    <AlertTriangle size={16} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: '0.75rem', color: '#991b1b', lineHeight: 1.5 }}>
                      Tindakan ini tidak dapat dibatalkan. Jika ada berkas uji coba di Google Drive, hapus folder uji cobanya secara manual di Drive.
                    </p>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
                  <div>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                      Mulai dari nomor urut
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input
                        type="number"
                        min={1}
                        max={9999}
                        value={resetStartNum}
                        onChange={(e) => setResetStartNum(e.target.value)}
                        style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}
                      />
                      <span
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          color: '#1e40af',
                          fontSize: '0.8125rem',
                          fontWeight: 700,
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        SPMB-{previewCode} · {previewCode}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                      Konfirmasi PIN Admin
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={resetPin}
                      onChange={(e) => setResetPin(e.target.value)}
                      placeholder="Masukkan PIN Admin"
                      autoFocus
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    disabled={resettingCounter}
                    onClick={() => setResetModalMode(null)}
                    style={{
                      flex: 1,
                      padding: '12px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#334155',
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                    }}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={resettingCounter || !resetPin.trim()}
                    style={{
                      flex: 2,
                      padding: '12px',
                      borderRadius: 10,
                      border: 'none',
                      background: resettingCounter || !resetPin.trim() ? '#cbd5e1' : isClear ? '#dc2626' : '#1a56db',
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      color: '#ffffff',
                      cursor: resettingCounter || !resetPin.trim() ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    {resettingCounter
                      ? <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                      : isClear
                        ? <Trash2 size={15} strokeWidth={1.75} />
                        : <RotateCcw size={15} strokeWidth={1.75} />}
                    {isClear ? 'Hapus & reset' : 'Reset counter'}
                  </button>
                </div>
              </motion.form>
            </motion.div>
          )
        })()}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      </AnimatePresence>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
