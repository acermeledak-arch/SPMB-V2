import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWizardStore, useSystemStore } from '@/store'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useDocumentTypes } from '@/hooks/useDocumentTypes'
import { deleteFromGDrive } from '@/lib/gas'
import {
  CheckCircle2, Loader2, AlertCircle, AlertTriangle,
  SearchCheck, Copy, Check, UserPlus, ChevronLeft,
} from 'lucide-react'
import { motion } from 'framer-motion'

interface Props { onNext: () => void; onBack: () => void }

type SubmitState = 'idle' | 'saving' | 'done' | 'error'

export default function StepSubmit({ onBack }: Props) {
  const navigate = useNavigate()
  const { academicYear, studentUploadEnabled } = useSystemStore()
  const { registration, uploadedDocs, setLastRegistrationNumber, reset } = useWizardStore()
  const selectedJalur = registration.jalur_data?.jalur
  const { types: activeTypes } = useDocumentTypes({ onlyActive: true, jalur: selectedJalur })

  const [state, setState] = useState<SubmitState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [regNumber, setRegNumber] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [copied, setCopied] = useState(false)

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

      const result = data as { success?: boolean; registration_number?: string; error?: string } | null
      if (!result?.success || !result.registration_number) {
        throw new Error(result?.error ?? 'Gagal menyimpan pendaftaran. Silakan coba lagi.')
      }

      if (orphanedDocs.length > 0) {
        Promise.allSettled(orphanedDocs.map((d) => deleteFromGDrive(d.file_id!)))
      }

      setRegNumber(result.registration_number)
      setLastRegistrationNumber(result.registration_number)
      setState('done')
      reset()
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

  // Bukti Pendaftaran Berhasil
  if (state === 'done') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: 24,
          textAlign: 'center',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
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
            margin: '0 auto 16px',
          }}
        >
          <CheckCircle2 size={28} strokeWidth={1.75} color="#16a34a" />
        </div>

        <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: 8, color: '#0f172a' }}>
          Pendaftaran berhasil dikirim
        </h2>
        <p style={{ fontSize: '0.875rem', color: '#475569', marginBottom: 20, lineHeight: 1.55 }}>
          {studentUploadEnabled
            ? 'Data dan berkas Anda sudah diterima panitia. Simpan atau tangkap layar nomor pendaftaran berikut.'
            : 'Data pendaftaran Anda sudah diterima panitia. Simpan nomor pendaftaran berikut dan siapkan berkas fisik asli untuk dipindai panitia saat verifikasi atau daftar ulang.'}
        </p>

        {/* Kartu Bukti Nomor Pendaftaran */}
        <div
          style={{
            background: '#1e40af',
            borderRadius: 14,
            padding: '20px 24px',
            margin: '0 auto 20px',
            maxWidth: 300,
            color: '#ffffff',
          }}
        >
          <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '0.75rem', fontWeight: 500, marginBottom: 6 }}>
            Nomor pendaftaran
          </p>
          <p
            style={{
              color: '#ffffff',
              fontSize: '1.5rem',
              fontWeight: 700,
              letterSpacing: '0.03em',
              fontVariantNumeric: 'tabular-nums',
              marginBottom: 14,
            }}
          >
            {regNumber}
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

        <p style={{ fontSize: '0.8125rem', color: '#475569', marginBottom: 24, lineHeight: 1.6 }}>
          Gunakan nomor pendaftaran, NISN, atau No. HP pada menu <strong style={{ fontWeight: 600, color: '#0f172a' }}>Cek status</strong> untuk memantau verifikasi, kelulusan, dan jadwal daftar ulang.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <button
            type="button"
            onClick={() => navigate('/status')}
            style={{
              width: '100%',
              height: 48,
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
            Lihat status berkas
          </button>

          <button
            type="button"
            onClick={() => {
              reset()
              setState('idle')
              setRegNumber(null)
              setAgreed(false)
            }}
            style={{
              width: '100%',
              height: 48,
              background: '#ffffff',
              color: '#334155',
              borderRadius: 12,
              fontWeight: 600,
              fontSize: '0.875rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              border: '1px solid #cbd5e1',
              cursor: 'pointer',
            }}
          >
            <UserPlus size={16} strokeWidth={1.75} />
            Daftar peserta lain
          </button>
        </div>
      </motion.div>
    )
  }

  // Konfirmasi & Kirim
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
          disabled={state === 'saving'}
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
            cursor: 'pointer',
          }}
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
          Kembali
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!agreed || state === 'saving'}
          style={{
            flex: 2,
            height: 48,
            background: (!agreed || state === 'saving') ? '#e2e8f0' : '#16a34a',
            color: (!agreed || state === 'saving') ? '#64748b' : '#ffffff',
            borderRadius: 12,
            fontWeight: 600,
            fontSize: '0.9375rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            border: 'none',
            cursor: agreed && state !== 'saving' ? 'pointer' : 'not-allowed',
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
    </div>
  )
}
