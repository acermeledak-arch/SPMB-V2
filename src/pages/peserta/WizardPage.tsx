import { motion, AnimatePresence } from 'framer-motion'
import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWizardStore, useSystemStore } from '@/store'
import { WIZARD_STEPS, type WizardStep } from '@/types'
import {
  User, Home, Users, Route, FileUp, ClipboardCheck, Send,
  Check, Lock, RotateCcw, SearchCheck, Megaphone, ArrowLeft,
  FileCheck2, CheckCircle2, Info,
} from 'lucide-react'

import StepDataDiri        from './wizard/StepDataDiri'
import StepKondisiKeluarga from './wizard/StepKondisiKeluarga'
import StepDataOrangTua    from './wizard/StepDataOrangTua'
import StepJalur           from './wizard/StepJalur'
import StepDokumen         from './wizard/StepDokumen'
import StepReview          from './wizard/StepReview'
import StepSubmit          from './wizard/StepSubmit'

const STEP_ICONS: Record<WizardStep, React.ElementType> = {
  data_diri:         User,
  kondisi_keluarga:  Home,
  data_orang_tua:    Users,
  jalur_pendaftaran: Route,
  upload_dokumen:    FileUp,
  review:            ClipboardCheck,
  submit:            Send,
}

const STEP_COMPONENTS: Record<WizardStep, React.ComponentType<{ onNext: () => void; onBack: () => void }>> = {
  data_diri:         StepDataDiri,
  kondisi_keluarga:  StepKondisiKeluarga,
  data_orang_tua:    StepDataOrangTua,
  jalur_pendaftaran: StepJalur,
  upload_dokumen:    StepDokumen,
  review:            StepReview,
  submit:            StepSubmit,
}

function scrollToTopInstant() {
  if (typeof window === 'undefined') return
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
}

export default function WizardPage() {
  const navigate = useNavigate()
  const { state: systemState, academicYear, studentUploadEnabled } = useSystemStore()
  const { currentStep, completedSteps, setStep, reset } = useWizardStore()
  const [direction, setDirection] = useState(1)
  const [showPrepModal, setShowPrepModal] = useState(() => completedSteps.length === 0)

  const visibleSteps = useMemo(
    () => (studentUploadEnabled ? WIZARD_STEPS : WIZARD_STEPS.filter((s) => s.key !== 'upload_dokumen')),
    [studentUploadEnabled]
  )

  useEffect(() => {
    if (!studentUploadEnabled && currentStep === 'upload_dokumen') {
      setStep('review')
    }
  }, [studentUploadEnabled, currentStep, setStep])

  useEffect(() => {
    if (!showPrepModal || systemState !== 'pendaftaran_dibuka') return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [showPrepModal, systemState])

  const effectiveStep: WizardStep =
    !studentUploadEnabled && currentStep === 'upload_dokumen' ? 'review' : currentStep
  const rawIndex = visibleSteps.findIndex((s) => s.key === effectiveStep)
  const currentIndex = rawIndex >= 0 ? rawIndex : 0
  const StepComponent = STEP_COMPONENTS[effectiveStep]

  // Pastikan setiap perpindahan langkah selalu kembali mulus ke posisi paling atas (y = 0)
  // tanpa bentrok dengan animasi exit AnimatePresence atau scroll anchoring Chrome mobile
  useEffect(() => {
    scrollToTopInstant()
    const rafId = window.requestAnimationFrame(scrollToTopInstant)
    const timerId = window.setTimeout(scrollToTopInstant, 240)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timerId)
    }
  }, [effectiveStep])

  if (systemState !== 'pendaftaran_dibuka') {
    return (
      <div style={{ minHeight: '100dvh', background: '#f8fafc', display: 'flex', flexDirection: 'column' }}>
        <header className="spmb-header" style={{ padding: '16px 16px 20px' }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              height: 36, padding: '0 12px', borderRadius: 8,
              background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff', fontSize: '0.8125rem', fontWeight: 500, cursor: 'pointer',
            }}
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            Kembali
          </button>
        </header>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: '#fef2f2', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            <Lock size={24} strokeWidth={1.75} color="#dc2626" />
          </div>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#0f172a', marginBottom: 8 }}>
            Pendaftaran sedang ditutup
          </h2>
          <p style={{ fontSize: '0.875rem', color: '#475569', marginBottom: 24, maxWidth: 320, lineHeight: 1.6 }}>
            Formulir pendaftaran SPMB Tahun Ajaran {academicYear} belum dibuka atau telah berakhir. Pantau status berkas dan pengumuman resmi sekolah.
          </p>
          <div style={{ display: 'flex', gap: 12, width: '100%', maxWidth: 320 }}>
            <button
              type="button"
              onClick={() => navigate('/status')}
              style={{
                flex: 1, height: 48, borderRadius: 12,
                background: '#1a56db', color: '#ffffff', fontWeight: 600,
                fontSize: '0.875rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                border: 'none', cursor: 'pointer',
              }}
            >
              <SearchCheck size={16} strokeWidth={1.75} />
              Cek status
            </button>
            <button
              type="button"
              onClick={() => navigate('/info')}
              style={{
                flex: 1, height: 48, borderRadius: 12,
                background: '#ffffff', color: '#334155', fontWeight: 600,
                fontSize: '0.875rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                border: '1px solid #cbd5e1', cursor: 'pointer',
              }}
            >
              <Megaphone size={16} strokeWidth={1.75} />
              Info SPMB
            </button>
          </div>
        </div>
      </div>
    )
  }

  function blurActiveElement() {
    const el = document.activeElement
    if (el instanceof HTMLElement) el.blur()
  }

  function goNext() {
    const nextIndex = currentIndex + 1
    if (nextIndex < visibleSteps.length) {
      blurActiveElement()
      setDirection(1)
      setStep(visibleSteps[nextIndex].key)
    }
  }

  function goBack() {
    const prevIndex = currentIndex - 1
    if (prevIndex >= 0) {
      blurActiveElement()
      setDirection(-1)
      setStep(visibleSteps[prevIndex].key)
    }
  }

  function jumpToStep(targetIndex: number) {
    const target = visibleSteps[targetIndex]
    const isReachable = completedSteps.includes(target.key) || targetIndex <= currentIndex
    if (!isReachable || targetIndex === currentIndex) return
    blurActiveElement()
    setDirection(targetIndex > currentIndex ? 1 : -1)
    setStep(target.key)
  }

  function handleResetDraft() {
    if (window.confirm('Mulai ulang formulir dari awal? Isian draft di perangkat ini akan dibersihkan.')) {
      reset()
    }
  }

  const progressPct = Math.round(((currentIndex + 1) / visibleSteps.length) * 100)

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc', display: 'flex', flexDirection: 'column' }}>
      {/* Header Institusional */}
      <header className="spmb-header" style={{ padding: '16px 16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Kembali ke menu utama"
            style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', flexShrink: 0,
              transition: 'background-color 0.15s ease',
            }}
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </button>

          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '0.75rem', fontWeight: 500, lineHeight: 1.3 }}>
              SPMB SMPN 2 Kusan Hilir · TA {academicYear}
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.125rem', fontWeight: 600, lineHeight: 1.3, marginTop: 2 }}>
              {visibleSteps[currentIndex].label}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {completedSteps.length > 0 && (
              <button
                type="button"
                onClick={handleResetDraft}
                title="Reset draft formulir"
                aria-label="Reset draft formulir"
                style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
                  color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={14} strokeWidth={1.75} />
              </button>
            )}
            <span
              style={{
                background: 'rgba(255,255,255,0.16)',
                borderRadius: 8,
                padding: '4px 10px',
                color: '#ffffff',
                fontSize: '0.75rem',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {currentIndex + 1}/{visibleSteps.length}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div style={{ background: 'rgba(255,255,255,0.2)', borderRadius: 4, height: 4, overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              background: '#ffffff',
              borderRadius: 4,
              width: `${progressPct}%`,
              transition: 'width 0.25s ease-out',
            }}
          />
        </div>
      </header>

      {/* Stepper Bar */}
      <div style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '12px 16px' }}>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          {visibleSteps.map((step, i) => {
            const isDone = completedSteps.includes(step.key)
            const isCurrent = step.key === effectiveStep
            const isClickable = isDone || i < currentIndex
            const Icon = STEP_ICONS[step.key]
            return (
              <button
                key={step.key}
                type="button"
                onClick={() => jumpToStep(i)}
                disabled={!isClickable && !isCurrent}
                title={step.label}
                aria-label={step.label}
                style={{
                  flex: 1,
                  height: 36,
                  borderRadius: 10,
                  background: isCurrent
                    ? '#1a56db'
                    : isDone
                      ? '#eff6ff'
                      : '#f8fafc',
                  border: isCurrent
                    ? '1px solid #1a56db'
                    : isDone
                      ? '1px solid #bfdbfe'
                      : '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isClickable ? 'pointer' : 'default',
                  transition: 'background-color 0.15s ease, border-color 0.15s ease',
                  padding: 0,
                }}
              >
                {isDone && !isCurrent ? (
                  <Check size={16} strokeWidth={2} color="#1a56db" />
                ) : (
                  <Icon
                    size={16}
                    strokeWidth={1.75}
                    color={isCurrent ? '#ffffff' : '#94a3b8'}
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Step Content */}
      <div style={{ flex: 1, padding: '16px 0 32px', overflowAnchor: 'none' }}>
        <AnimatePresence mode="wait" custom={direction} onExitComplete={scrollToTopInstant}>
          <motion.div
            key={effectiveStep}
            custom={direction}
            initial={{ x: direction * 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction * -20, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ padding: '0 16px' }}
          >
            <StepComponent onNext={goNext} onBack={goBack} />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Pop-up Panduan Sebelum Mengisi Formulir */}
      <AnimatePresence>
        {showPrepModal && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Panduan sebelum mengisi formulir pendaftaran"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9990,
              background: 'rgba(15, 23, 42, 0.56)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              style={{
                width: '100%',
                maxWidth: 400,
                maxHeight: '88dvh',
                overflowY: 'auto',
                background: '#ffffff',
                borderRadius: 20,
                border: '1px solid #e2e8f0',
                boxShadow: '0 24px 48px rgba(15, 23, 42, 0.24)',
                padding: 20,
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Info size={22} strokeWidth={1.75} color="#1a56db" />
                </div>
                <div>
                  <h2 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                    Perhatian sebelum mendaftar
                  </h2>
                  <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                    Mohon baca panduan singkat berikut terlebih dahulu
                  </p>
                </div>
              </div>

              {/* Blok 1: Pendampingan Orang Tua / Orang Dewasa */}
              <div
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: 14,
                  padding: '12px 14px',
                  marginBottom: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Users size={18} strokeWidth={1.75} color="#b45309" style={{ flexShrink: 0 }} />
                <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#92400e', lineHeight: 1.4 }}>
                  Wajib didampingi orang tua atau orang dewasa
                </p>
              </div>

              {/* Blok 2: Dokumen Pendukung Pengisian */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: '14px',
                  marginBottom: 18,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <FileCheck2 size={17} strokeWidth={1.75} color="#1a56db" />
                  <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a' }}>
                    Siapkan dokumen berikut untuk membantu pengisian:
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { name: 'Kartu Keluarga (KK)', note: 'Untuk melihat NIK dan alamat lengkap' },
                    { name: 'Akta Kelahiran', note: 'Untuk memastikan ejaan nama, tempat & tanggal lahir' },
                    { name: 'Kartu NISN / Rapor SD', note: 'Untuk melihat 10 digit nomor NISN peserta' },
                    { name: 'SKHU / Surat Keterangan Lulus', note: 'Untuk input nilai rata-rata' },
                    { name: 'Sertifikat TKA', note: 'Untuk input nilai Matematika dan Bahasa Indonesia' },
                  ].map((doc) => (
                    <div key={doc.name} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <CheckCircle2 size={15} strokeWidth={2} color="#1a56db" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e293b', lineHeight: 1.35 }}>
                          {doc.name}
                        </p>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>
                          {doc.note}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tombol Aksi */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowPrepModal(false)}
                  style={{
                    width: '100%',
                    height: 46,
                    borderRadius: 12,
                    background: '#1a56db',
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: '0.9375rem',
                    border: 'none',
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(26, 86, 219, 0.24)',
                  }}
                >
                  Saya mengerti, mulai daftar
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  style={{
                    width: '100%',
                    height: 40,
                    borderRadius: 10,
                    background: 'transparent',
                    color: '#64748b',
                    fontWeight: 500,
                    fontSize: '0.8125rem',
                    border: '1px solid #e2e8f0',
                    cursor: 'pointer',
                  }}
                >
                  Kembali ke beranda
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
