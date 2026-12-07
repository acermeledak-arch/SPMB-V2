import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useWizardStore, useSystemStore } from '@/store'
import type { JalurPendaftaran, JalurData } from '@/types'
import {
  ChevronLeft, ChevronRight, MapPin, Trophy, Heart,
  ArrowLeftRight, PenLine, AlertCircle, HelpCircle, X, Lock, Check,
} from 'lucide-react'
import FormField from './FormField'
import { useForm } from 'react-hook-form'
import DomisiliMapPicker, { type MapPickResult } from '@/components/DomisiliMapPicker'

interface Props { onNext: () => void; onBack: () => void }

const JALUR_OPTIONS: { key: JalurPendaftaran; label: string; desc: string; icon: React.ElementType }[] = [
  { key: 'domisili', label: 'Domisili', desc: 'Berdasarkan jarak rumah ke sekolah', icon: MapPin },
  { key: 'prestasi', label: 'Prestasi', desc: 'Berdasarkan prestasi akademik atau non-akademik', icon: Trophy },
  { key: 'afirmasi', label: 'Afirmasi', desc: 'Untuk keluarga kurang mampu (KIP, PKH, atau SKTM)', icon: Heart },
  { key: 'mutasi', label: 'Mutasi', desc: 'Mengikuti perpindahan tugas orang tua', icon: ArrowLeftRight },
]

const TINGKAT_PRESTASI = ['Tingkat Kecamatan', 'Tingkat Kabupaten/Kota', 'Tingkat Provinsi', 'Tingkat Nasional', 'Tingkat Internasional']
const PERINGKAT_PRESTASI = ['Juara 1', 'Juara 2', 'Juara 3', 'Harapan 1', 'Harapan 2', 'Peserta']
const JENIS_AFIRMASI = ['KIP (Kartu Indonesia Pintar)', 'PKH (Program Keluarga Harapan)', 'SKTM (Surat Keterangan Tidak Mampu)']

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
  marginBottom: 16,
  paddingBottom: 12,
  borderBottom: '1px solid #f1f5f9',
}

function parseCoords(str?: string): { lat: number; lng: number } | null {
  if (!str) return null
  const parts = str.split(',').map((s) => Number(s.trim()))
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { lat: parts[0], lng: parts[1] }
  }
  return null
}

export default function StepJalur({ onNext, onBack }: Props) {
  const { registration, updateRegistration, markStepComplete } = useWizardStore()
  const { activeJalur } = useSystemStore()
  const saved = registration.jalur_data

  const [jalur, setJalur] = useState<JalurPendaftaran | ''>(() =>
    saved?.jalur && activeJalur.includes(saved.jalur) ? saved.jalur : ''
  )
  const [metodeJarak, setMetodeJarak] = useState<'maps' | 'manual'>(saved?.metode_jarak ?? 'maps')
  const [showDomisiliHelp, setShowDomisiliHelp] = useState(false)
  const [seenDomisiliHelp, setSeenDomisiliHelp] = useState(Boolean(saved?.jarak_rumah_ke_sekolah))
  const detailSectionRef = useRef<HTMLDivElement>(null)

  const scrollToDetail = useCallback(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        const el = detailSectionRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        const targetY = Math.max(0, window.scrollY + rect.top - 16)
        window.scrollTo({ top: targetY, behavior: 'smooth' })
      }, 60)
    })
  }, [])

  const closeDomisiliHelp = () => {
    setShowDomisiliHelp(false)
    scrollToDetail()
  }

  useEffect(() => {
    if (jalur && !activeJalur.includes(jalur)) {
      setJalur('')
    }
  }, [activeJalur, jalur])

  const [mapResult, setMapResult] = useState<MapPickResult | null>(() => {
    const c = parseCoords(saved?.koordinat_rumah)
    if (c && typeof saved?.jarak_meter === 'number' && saved.jarak_rumah_ke_sekolah) {
      return {
        lat: c.lat,
        lng: c.lng,
        distanceMeters: saved.jarak_meter,
        formattedDistance: saved.jarak_rumah_ke_sekolah,
      }
    }
    return null
  })
  const [mapError, setMapError] = useState<string | null>(null)

  const initialCoords = useMemo(() => parseCoords(saved?.koordinat_rumah), [saved?.koordinat_rumah])

  const { register, handleSubmit, setValue, formState: { errors } } = useForm<JalurData>({
    defaultValues: saved ?? {},
  })

  function handleMapChange(res: MapPickResult) {
    setMapResult(res)
    setMapError(null)
    setValue('jarak_rumah_ke_sekolah', res.formattedDistance, { shouldValidate: true })
  }

  function onSubmit(data: JalurData) {
    if (!jalur) return

    if (jalur === 'domisili') {
      if (metodeJarak === 'maps') {
        if (!mapResult) {
          setMapError('Tandai posisi rumah Anda di peta terlebih dahulu, atau pilih Tulis manual.')
          return
        }
        updateRegistration({
          jalur_data: {
            jalur: 'domisili',
            metode_jarak: 'maps',
            jarak_rumah_ke_sekolah: mapResult.formattedDistance,
            jarak_meter: mapResult.distanceMeters,
            koordinat_rumah: `${mapResult.lat.toFixed(6)}, ${mapResult.lng.toFixed(6)}`,
          },
        })
      } else {
        updateRegistration({
          jalur_data: {
            jalur: 'domisili',
            metode_jarak: 'manual',
            jarak_rumah_ke_sekolah: data.jarak_rumah_ke_sekolah?.trim(),
          },
        })
      }
    } else {
      updateRegistration({ jalur_data: { ...data, jalur } })
    }

    markStepComplete('jalur_pendaftaran')
    onNext()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      {/* Pilih Jalur */}
      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Pilih jalur pendaftaran</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {JALUR_OPTIONS.map((opt) => {
            const Icon = opt.icon
            const isOpen = activeJalur.includes(opt.key)
            const isSelected = jalur === opt.key && isOpen
            return (
              <button
                key={opt.key}
                type="button"
                disabled={!isOpen}
                onClick={() => {
                  if (!isOpen) return
                  setJalur(opt.key)
                  if (opt.key === 'domisili' && !seenDomisiliHelp) {
                    setShowDomisiliHelp(true)
                    setSeenDomisiliHelp(true)
                  }
                  scrollToDetail()
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: isSelected ? '1.5px solid #1a56db' : '1px solid #e2e8f0',
                  background: !isOpen ? '#f8fafc' : isSelected ? '#eff6ff' : '#ffffff',
                  opacity: isOpen ? 1 : 0.65,
                  cursor: isOpen ? 'pointer' : 'not-allowed',
                  textAlign: 'left',
                  transition: 'background-color 0.15s ease, border-color 0.15s ease',
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: !isOpen ? '#f1f5f9' : isSelected ? '#dbeafe' : '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isOpen ? (
                    <Icon size={18} strokeWidth={1.75} color={isSelected ? '#1a56db' : '#475569'} />
                  ) : (
                    <Lock size={16} strokeWidth={1.75} color="#64748b" />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                    <span style={{ fontSize: '0.875rem', fontWeight: 600, color: !isOpen ? '#64748b' : '#0f172a' }}>
                      {opt.label}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.6875rem',
                        fontWeight: 500,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: isOpen ? '#f0fdf4' : '#f1f5f9',
                        color: isOpen ? '#15803d' : '#64748b',
                      }}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: isOpen ? '#16a34a' : '#94a3b8' }} />
                      {isOpen ? 'Dibuka' : 'Ditutup'}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>{opt.desc}</p>
                </div>

                {isSelected && (
                  <div
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: '#1a56db',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Check size={12} strokeWidth={2.5} color="#ffffff" />
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {activeJalur.length === 0 ? (
          <p style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: 12, fontWeight: 500 }}>
            Saat ini belum ada jalur pendaftaran yang dibuka oleh panitia.
          </p>
        ) : !jalur ? (
          <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 12 }}>
            Pilih salah satu jalur yang sedang dibuka untuk melanjutkan.
          </p>
        ) : null}
      </div>

      {/* Kontainer Detail Jalur (target auto-scroll saat jalur dipilih) */}
      <div ref={detailSectionRef} style={{ scrollMarginTop: 16 }}>
      {/* Detail Jalur: Domisili */}
      {jalur === 'domisili' && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a' }}>
              Detail jalur domisili
            </h2>
            <button
              type="button"
              onClick={() => setShowDomisiliHelp(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 28,
                padding: '0 10px',
                borderRadius: 8,
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                color: '#334155',
                fontSize: '0.75rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <HelpCircle size={14} strokeWidth={1.75} color="#1a56db" />
              Panduan
            </button>
          </div>

          {/* Toggle 2 Mode Penentuan Jarak */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 4,
              padding: 4,
              borderRadius: 12,
              background: '#f1f5f9',
              marginBottom: 16,
            }}
          >
            <button
              type="button"
              onClick={() => { setMetodeJarak('maps'); setMapError(null) }}
              style={{
                height: 36,
                borderRadius: 8,
                border: 'none',
                background: metodeJarak === 'maps' ? '#ffffff' : 'transparent',
                color: metodeJarak === 'maps' ? '#1a56db' : '#475569',
                fontWeight: 600,
                fontSize: '0.8125rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                boxShadow: metodeJarak === 'maps' ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                cursor: 'pointer',
                transition: 'background-color 0.15s ease, color 0.15s ease',
              }}
            >
              <MapPin size={15} strokeWidth={1.75} />
              Pinpoint Maps
            </button>
            <button
              type="button"
              onClick={() => { setMetodeJarak('manual'); setMapError(null) }}
              style={{
                height: 36,
                borderRadius: 8,
                border: 'none',
                background: metodeJarak === 'manual' ? '#ffffff' : 'transparent',
                color: metodeJarak === 'manual' ? '#1a56db' : '#475569',
                fontWeight: 600,
                fontSize: '0.8125rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                boxShadow: metodeJarak === 'manual' ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                cursor: 'pointer',
                transition: 'background-color 0.15s ease, color 0.15s ease',
              }}
            >
              <PenLine size={15} strokeWidth={1.75} />
              Tulis manual
            </button>
          </div>

          {metodeJarak === 'maps' ? (
            <div>
              <DomisiliMapPicker
                initialCoords={initialCoords}
                onChange={handleMapChange}
              />
              {mapError && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
                  <AlertCircle size={14} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0 }} />
                  <p style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 500 }}>{mapError}</p>
                </div>
              )}
            </div>
          ) : (
            <FormField label="Jarak rumah ke sekolah" error={errors.jarak_rumah_ke_sekolah?.message}>
              <input
                {...register('jarak_rumah_ke_sekolah', {
                  validate: (v) => (metodeJarak !== 'manual' || Boolean(v?.trim()) ? true : 'Jarak rumah wajib diisi'),
                })}
                placeholder="Contoh: 1,5 km atau 500 meter"
              />
            </FormField>
          )}
        </div>
      )}

      {/* Detail Jalur: Prestasi */}
      {jalur === 'prestasi' && (
        <div style={cardStyle}>
          <h2 style={sectionTitleStyle}>Detail jalur prestasi</h2>
          <FormField label="Jenis kejuaraan atau prestasi" error={errors.jenis_prestasi?.message}>
            <input {...register('jenis_prestasi', { required: 'Wajib diisi' })} placeholder="Contoh: Olimpiade Matematika, Hafidz Quran" />
          </FormField>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <FormField label="Peringkat" error={errors.peringkat_prestasi?.message}>
              <select {...register('peringkat_prestasi', { required: 'Wajib dipilih' })}>
                <option value="">Pilih</option>
                {PERINGKAT_PRESTASI.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </FormField>
            <FormField label="Tingkat" error={errors.tingkat_prestasi?.message}>
              <select {...register('tingkat_prestasi', { required: 'Wajib dipilih' })}>
                <option value="">Pilih</option>
                {TINGKAT_PRESTASI.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </FormField>
          </div>
        </div>
      )}

      {/* Detail Jalur: Afirmasi */}
      {jalur === 'afirmasi' && (
        <div style={cardStyle}>
          <h2 style={sectionTitleStyle}>Detail jalur afirmasi</h2>
          <FormField label="Jenis bantuan sosial" error={errors.jenis_afirmasi?.message}>
            <select {...register('jenis_afirmasi', { required: 'Wajib dipilih' })}>
              <option value="">Pilih</option>
              {JENIS_AFIRMASI.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </FormField>
          <FormField label="No. KIP / PKH / SKTM (opsional)" error={errors.no_pkh?.message} required={false}>
            <input {...register('no_pkh')} placeholder="Nomor kartu atau surat jika ada" />
          </FormField>
        </div>
      )}

      {/* Detail Jalur: Mutasi */}
      {jalur === 'mutasi' && (
        <div style={cardStyle}>
          <h2 style={sectionTitleStyle}>Detail jalur mutasi</h2>
          <FormField label="Alasan mutasi atau pindah" error={errors.alasan_mutasi?.message}>
            <input {...register('alasan_mutasi', { required: 'Wajib diisi' })} placeholder="Contoh: Orang tua pindah tugas" />
          </FormField>
          <FormField label="Daerah asal" error={errors.asal_daerah?.message}>
            <input {...register('asal_daerah', { required: 'Wajib diisi' })} placeholder="Kota atau kabupaten asal" />
          </FormField>
        </div>
      )}
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        <button
          type="button"
          onClick={onBack}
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
          type="submit"
          disabled={!jalur}
          style={{
            flex: 2,
            height: 48,
            background: jalur ? '#1a56db' : '#e2e8f0',
            color: jalur ? '#ffffff' : '#64748b',
            borderRadius: 12,
            fontWeight: 600,
            fontSize: '0.9375rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            border: 'none',
            cursor: jalur ? 'pointer' : 'not-allowed',
            boxShadow: jalur ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
          }}
        >
          Lanjut
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>

      {/* Pop-up panduan penentuan jarak */}
      <AnimatePresence>
        {showDomisiliHelp && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={closeDomisiliHelp}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.48)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 360,
                background: '#ffffff',
                borderRadius: 16,
                padding: 20,
                boxShadow: '0 16px 40px rgba(15, 23, 42, 0.2)',
                border: '1px solid #e2e8f0',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <HelpCircle size={18} strokeWidth={1.75} color="#1a56db" />
                  <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a' }}>
                    Cara menentukan jarak rumah
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeDomisiliHelp}
                  aria-label="Tutup panduan"
                  style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: '#f8fafc', border: '1px solid #e2e8f0',
                    color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, padding: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <MapPin size={15} strokeWidth={1.75} color="#1a56db" />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e40af' }}>
                      1. Pinpoint Maps (disarankan)
                    </span>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: '#334155', lineHeight: 1.55 }}>
                    Titik sekolah sudah terkunci di peta. Tekan <strong style={{ fontWeight: 600 }}>Gunakan Lokasi Saya</strong> atau ketuk dan geser pin merah ke posisi rumah Anda (tersedia tampilan Satelit). Jarak dihitung otomatis oleh sistem.
                  </p>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <PenLine size={15} strokeWidth={1.75} color="#475569" />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a' }}>
                      2. Tulis manual
                    </span>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.55 }}>
                    Gunakan pilihan ini jika GPS sedang bermasalah atau Anda sudah mengetahui perkiraan jarak rumah ke sekolah (contoh: 1,5 km atau 500 meter).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDomisiliHelp}
                style={{
                  width: '100%',
                  height: 44,
                  borderRadius: 12,
                  background: '#1a56db',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Mengerti
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  )
}
