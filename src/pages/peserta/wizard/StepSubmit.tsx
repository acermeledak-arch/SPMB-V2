import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWizardStore, useSystemStore } from '@/store'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useDocumentTypes } from '@/hooks/useDocumentTypes'
import { deleteFromGDrive } from '@/lib/gas'
import { isWaAutoEnabledLive, sendDaftarWa } from '@/lib/whatsapp'
import {
  CheckCircle2, Loader2, AlertCircle, AlertTriangle,
  SearchCheck, Copy, Check, ChevronLeft, MessageSquare,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

interface Props { onNext: () => void; onBack: () => void }

type SubmitState = 'idle' | 'saving' | 'done' | 'error'

export default function StepSubmit({ onBack }: Props) {
  const navigate = useNavigate()
  const { academicYear, studentUploadEnabled, waAutoEnabled } = useSystemStore()
  const { registration, uploadedDocs, setLastRegistrationNumber, reset } = useWizardStore()
  const selectedJalur = registration.jalur_data?.jalur
  const { types: activeTypes } = useDocumentTypes({ onlyActive: true, jalur: selectedJalur })

  const [state, setState] = useState<SubmitState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [regNumber, setRegNumber] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [countdown, setCountdown] = useState(4)
  const [waNotice, setWaNotice] = useState<'sending' | 'sent' | 'failed' | null>(null)

  const goToStatus = useCallback(() => {
    reset()
    navigate('/status', { replace: true })
  }, [reset, navigate])

  // Auto-redirect ke halaman status pendaftaran setelah pop-up berhasil tampil (tunggu pengiriman WA selesai)
  useEffect(() => {
    if (state !== 'done' || !regNumber || waNotice === 'sending') return

    if (countdown <= 0) {
      goToStatus()
      return
    }

    const timer = setTimeout(() => {
      setCountdown((c) => c - 1)
    }, 1000)

    return () => clearTimeout(timer)
  }, [state, regNumber, countdown, waNotice, goToStatus])

  async function handleSubmit() {
    if (!agreed) return

    if (!isSupabaseConfigured) {
      setError('Supabase belum dikonfigurasi di .env.local. Lengkapi pengaturan Supabase terlebih dahulu.')
      setState('error')
      return
    }

    if (!registration.data_diri) {
      setError('Data diri belum lengkap. Kembali ke langkah sebelumnya untuk melengkapi formulir.')
      setState('error')
      return
    }

    setState('saving')
    setError(null)

    try {
      const activeCodes = new Set(activeTypes.map((t) => t.code))
      const allDraftDocs = studentUploadEnabled
        ? Object.values(uploadedDocs).filter((d): d is NonNullable<typeof d> => Boolean(d))
        : []

      const validDocs = activeCodes.size > 0
        ? allDraftDocs.filter((d) => activeCodes.has(d.type))
        : allDraftDocs
      const orphanedDocs = studentUploadEnabled && activeCodes.size > 0
        ? allDraftDocs.filter((d) => !activeCodes.has(d.type) && Boolean(d.file_id))
        : []

      const dokumenPayload = validDocs.map((d) => ({
        type: d.type,
        file_name: d.file_name,
        file_id: d.file_id ?? null,
        file_url: d.file_url ?? null,
      }))

      const { data, error: rpcError } = await supabase.rpc('submit_registration', {
        p_academic_year: academicYear,
        p_data_diri: registration.data_diri,
        p_kondisi_keluarga: registration.kondisi_keluarga ?? null,
        p_data_orang_tua: registration.data_orang_tua ?? null,
        p_jalur_data: registration.jalur_data ?? null,
        p_dokumen: dokumenPayload,
      })

      if (rpcError) throw new Error(rpcError.message)

      const result = data as { success?: boolean; id?: string; registration_number?: string; error?: string } | null
      if (!result?.success || !result.registration_number) {
        throw new Error(result?.error ?? 'Gagal menyimpan pendaftaran. Silakan coba lagi.')
      }

      if (orphanedDocs.length > 0) {
        Promise.allSettled(orphanedDocs.map((d) => deleteFromGDrive(d.file_id!)))
      }

      // Simpan nomor pendaftaran & tampilkan pop-up berhasil segera
      setLastRegistrationNumber(result.registration_number)
      setRegNumber(result.registration_number)
      setCountdown(4)
      setState('done')

      // Cek langsung status wa_auto_enabled dari DB agar tidak tertahan cache localStorage
      const waActive = await isWaAutoEnabledLive(waAutoEnabled)
      if (waActive && result.id && registration.data_diri.no_hp) {
        setWaNotice('sending')
        const waRes = await sendDaftarWa({
          registrationId: result.id,
          registrationNumber: result.registration_number,
          namaLengkap: registration.data_diri.nama_lengkap,
          phone: registration.data_diri.no_hp,
          jalur: registration.jalur_data?.jalur,
          studentUploadEnabled,
        })
        setWaNotice(waRes.ok ? 'sent' : 'failed')
      } else {
        setWaNotice(null)
      }
    } catch (err: unknown) {
      console.error('Submit error:', err)
      setError(err instanceof Error ? err.message : 'Gagal mengirim data. Periksa koneksi lalu coba lagi.')
      setState('error')
    }
  }

  function handleCopy() {
    if (!regNumber) return
    navigator.clipboard?.writeText(regNumber)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Konfirmasi & Kirim (+ Pop-up Berhasil & Auto-Redirect ke /status)
  return (
    <div>
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: 20,
          marginBottom: 16,
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        }}
      >
        <h2
          style={{
            fontSize: '0.9375rem',
            fontWeight: 600,
            color: '#0f172a',
            marginBottom: 16,
            paddingBottom: 12,
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          Konfirmasi pengiriman
        </h2>

        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: 12,
            padding: '12px 14px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <AlertTriangle size={18} strokeWidth={1.75} color="#b45309" style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={{ fontSize: '0.8125rem', color: '#92400e', lineHeight: 1.55 }}>
            {studentUploadEnabled
              ? 'Pastikan seluruh data dan dokumen yang Anda isi sudah benar. Setelah dikirim, data tidak dapat diubah sendiri tanpa menghubungi panitia.'
              : 'Pastikan seluruh data yang Anda isi sudah benar. Berkas fisik asli dibawa saat verifikasi atau daftar ulang di sekolah untuk dipindai oleh panitia.'}
          </p>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
            cursor: 'pointer',
            padding: '12px 14px',
            borderRadius: 12,
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
          }}
        >
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            disabled={state === 'saving' || state === 'done'}
            style={{ width: 18, height: 18, marginTop: 2, accentColor: '#1a56db', cursor: 'pointer', flexShrink: 0 }}
          />
          <span style={{ fontSize: '0.875rem', color: '#0f172a', lineHeight: 1.55 }}>
            Saya menyatakan bahwa semua data yang saya isi adalah benar dan dapat dipertanggungjawabkan. Data tidak sesuai dapat berakibat pembatalan pendaftaran.
          </span>
        </label>
      </div>

      {state === 'error' && error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '12px 16px', display: 'flex', gap: 8, marginBottom: 16 }}>
          <AlertCircle size={18} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={{ fontSize: '0.8125rem', color: '#dc2626', lineHeight: 1.5 }}>{error}</p>
        </div>
      )}

      <div style={{ display: 'flex', gap: 12 }}>
        <button
          type="button"
          onClick={onBack}
          disabled={state === 'saving' || state === 'done'}
          style={{
            flex: 1,
            height: 48,
            borderRadius: 12,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            fontWeight: 600,
            fontSize: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            color: '#334155',
            cursor: state === 'saving' || state === 'done' ? 'not-allowed' : 'pointer',
          }}
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
          Kembali
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!agreed || state === 'saving' || state === 'done'}
          style={{
            flex: 2,
            height: 48,
            background: (!agreed || state === 'saving' || state === 'done') ? '#e2e8f0' : '#16a34a',
            color: (!agreed || state === 'saving' || state === 'done') ? '#64748b' : '#ffffff',
            borderRadius: 12,
            fontWeight: 600,
            fontSize: '0.9375rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            border: 'none',
            cursor: agreed && state !== 'saving' && state !== 'done' ? 'pointer' : 'not-allowed',
            transition: 'background-color 0.15s ease',
          }}
        >
          {state === 'saving' ? (
            <>
              <Loader2 size={18} strokeWidth={1.75} style={{ animation: 'spin 0.8s linear infinite' }} />
              Mengirim...
            </>
          ) : (
            <>
              <CheckCircle2 size={18} strokeWidth={1.75} />
              Kirim pendaftaran
            </>
          )}
        </button>
      </div>

      {/* Pop-up Pendaftaran Berhasil + Auto-Redirect ke /status */}
      <AnimatePresence>
        {state === 'done' && regNumber && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 300,
              background: 'rgba(15, 23, 42, 0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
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
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                }}
              >
                <CheckCircle2 size={28} strokeWidth={1.75} color="#15803d" />
              </div>

              <h2 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
                Pendaftaran berhasil dikirim
              </h2>
              <p style={{ fontSize: '0.8125rem', color: '#475569', marginBottom: 16, lineHeight: 1.55 }}>
                {studentUploadEnabled
                  ? 'Data dan berkas Anda sudah diterima panitia. Simpan nomor pendaftaran berikut.'
                  : 'Data pendaftaran Anda sudah diterima panitia. Simpan nomor berikut dan bawa berkas fisik asli saat verifikasi atau daftar ulang.'}
              </p>

              {/* Kartu Nomor Pendaftaran */}
              <div
                style={{
                  background: '#1e40af',
                  borderRadius: 12,
                  padding: '16px 20px',
                  marginBottom: 16,
                  color: '#ffffff',
                }}
              >
                <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 500, marginBottom: 4 }}>
                  Nomor pendaftaran
                </p>
                <p
                  style={{
                    color: '#ffffff',
                    fontSize: '1.5rem',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    fontVariantNumeric: 'tabular-nums',
                    marginBottom: 6,
                  }}
                >
                  {regNumber}
                </p>
                <p style={{ color: 'rgba(255,255,255,0.82)', fontSize: '0.75rem', marginBottom: 12 }}>
                  Angka belakang otomatis menjadi nomor antrian daftar ulang Anda
                </p>
                <button
                  type="button"
                  onClick={handleCopy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 32,
                    padding: '0 12px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.25)',
                    background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {copied ? <><Check size={14} strokeWidth={1.75} /> Tersalin</> : <><Copy size={14} strokeWidth={1.75} /> Salin nomor</>}
                </button>
              </div>

              {waNotice && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 999,
                    marginBottom: 12,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    background: waNotice === 'sent' ? '#f0fdf4' : waNotice === 'sending' ? '#eff6ff' : '#fffbeb',
                    color: waNotice === 'sent' ? '#15803d' : waNotice === 'sending' ? '#1e40af' : '#b45309',
                    border: `1px solid ${waNotice === 'sent' ? '#bbf7d0' : waNotice === 'sending' ? '#bfdbfe' : '#fde68a'}`,
                  }}
                >
                  {waNotice === 'sending' ? (
                    <Loader2 size={13} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} />
                  ) : (
                    <MessageSquare size={13} strokeWidth={2} />
                  )}
                  {waNotice === 'sending'
                    ? 'Mengirim bukti pendaftaran ke WhatsApp...'
                    : waNotice === 'sent'
                      ? 'Bukti nomor pendaftaran terkirim ke WhatsApp Anda'
                      : 'Pendaftaran tersimpan (notifikasi WA tidak terkirim)'}
                </div>
              )}

              <p style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 14, fontVariantNumeric: 'tabular-nums' }}>
                {waNotice === 'sending'
                  ? 'Menunggu pengiriman pesan WhatsApp selesai...'
                  : <>Mengalihkan otomatis ke halaman Cek Status dalam <strong style={{ color: '#1a56db' }}>{countdown}</strong> detik...</>}
              </p>

              <button
                type="button"
                onClick={goToStatus}
                style={{
                  width: '100%',
                  height: 46,
                  background: '#1a56db',
                  color: '#ffffff',
                  borderRadius: 12,
                  fontWeight: 600,
                  fontSize: '0.9375rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <SearchCheck size={18} strokeWidth={1.75} />
                Lihat status sekarang
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
