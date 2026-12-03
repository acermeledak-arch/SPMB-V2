import { useEffect, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'

interface BirthDatePickerProps {
  value?: string // ISO format: YYYY-MM-DD
  onChange: (value: string) => void
  hasError?: boolean
}

type PickerStep = 'year' | 'month' | 'day'

const BULAN_PENUH = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const BULAN_SINGKAT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
]

const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

// Rentang default tahun lahir calon peserta SMP (2009–2020 = 12 tahun langsung tampil tanpa scroll)
const DEFAULT_YEAR_START = 2009
const YEARS_PER_PAGE = 12
const MIN_YEAR = 1995
const MAX_YEAR = new Date().getFullYear()

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null
  return { year: y, month: m - 1, day: d }
}

function formatDisplayDate(iso?: string): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return ''
  return `${parsed.day} ${BULAN_SINGKAT[parsed.month]} ${parsed.year}`
}

function toIsoDate(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

export default function BirthDatePicker({ value, onChange, hasError }: BirthDatePickerProps) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<PickerStep>('year')
  const [yearPageStart, setYearPageStart] = useState(DEFAULT_YEAR_START)
  const [selectedYear, setSelectedYear] = useState<number | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null)
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  const parsedCurrent = parseIsoDate(value)

  function openModal() {
    const parsed = parseIsoDate(value)
    if (parsed) {
      setSelectedYear(parsed.year)
      setSelectedMonth(parsed.month)
      setSelectedDay(parsed.day)
      // Pusatkan halaman tahun jika nilai tersimpan di luar halaman default
      if (parsed.year < DEFAULT_YEAR_START || parsed.year >= DEFAULT_YEAR_START + YEARS_PER_PAGE) {
        setYearPageStart(Math.max(MIN_YEAR, parsed.year - 5))
      } else {
        setYearPageStart(DEFAULT_YEAR_START)
      }
    } else {
      setSelectedYear(null)
      setSelectedMonth(null)
      setSelectedDay(null)
      setYearPageStart(DEFAULT_YEAR_START)
    }
    setStep('year')
    setOpen(true)
  }

  // Tutup dengan tombol Escape & kunci scroll latar saat modal terbuka
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function handleSelectYear(year: number) {
    setSelectedYear(year)
    setStep('month')
  }

  function handleSelectMonth(monthIdx: number) {
    setSelectedMonth(monthIdx)
    setStep('day')
  }

  function handleSelectDay(day: number) {
    if (selectedYear === null || selectedMonth === null) return
    setSelectedDay(day)
    onChange(toIsoDate(selectedYear, selectedMonth, day))
    setOpen(false)
  }

  // Hitung daftar tahun halaman aktif
  const years = Array.from({ length: YEARS_PER_PAGE }, (_, i) => yearPageStart + i)
    .filter((y) => y >= MIN_YEAR && y <= MAX_YEAR)

  // Hitung kalender untuk langkah pilih tanggal
  const daysInMonth =
    selectedYear !== null && selectedMonth !== null
      ? new Date(selectedYear, selectedMonth + 1, 0).getDate()
      : 31
  const firstDayOffset =
    selectedYear !== null && selectedMonth !== null
      ? new Date(selectedYear, selectedMonth, 1).getDay()
      : 0

  const displayText = formatDisplayDate(value)

  return (
    <>
      {/* Trigger button — tampilan identik dengan input teks */}
      <button
        type="button"
        onClick={openModal}
        aria-label="Pilih tanggal lahir"
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          background: '#ffffff',
          color: displayText ? 'var(--color-text)' : 'var(--color-text-light)',
          border: `1.5px solid ${hasError ? 'var(--color-error)' : 'var(--color-border)'}`,
          borderRadius: 'var(--radius-md)',
          padding: '13px 14px',
          fontSize: '0.9375rem',
          fontWeight: displayText ? 400 : 400,
          textAlign: 'left',
          lineHeight: 1.4,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {displayText || 'Pilih tanggal'}
        </span>
        <Calendar size={17} strokeWidth={1.75} color="#64748b" style={{ flexShrink: 0 }} />
      </button>

      {/* Stepped Modal: 1. Tahun -> 2. Bulan -> 3. Tanggal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pilih tanggal lahir"
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 360,
              background: '#ffffff',
              borderRadius: 20,
              border: '1px solid #e2e8f0',
              boxShadow: '0 20px 44px rgba(15, 23, 42, 0.22)',
              overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '16px 18px 14px',
                borderBottom: '1px solid #f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', marginBottom: 2 }}>
                  Pilih tanggal lahir
                </h3>
                <p style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {step === 'year' && 'Langkah 1 dari 3: pilih tahun lahir'}
                  {step === 'month' && 'Langkah 2 dari 3: pilih bulan lahir'}
                  {step === 'day' && 'Langkah 3 dari 3: pilih tanggal lahir'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#475569',
                  flexShrink: 0,
                }}
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            {/* Step Pills (Breadcrumb 1. Tahun · 2. Bulan · 3. Tanggal) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: 6,
                padding: '12px 18px',
                background: '#f8fafc',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              {[
                {
                  key: 'year' as const,
                  label: selectedYear ? String(selectedYear) : '1. Tahun',
                  enabled: true,
                },
                {
                  key: 'month' as const,
                  label: selectedMonth !== null ? BULAN_SINGKAT[selectedMonth] : '2. Bulan',
                  enabled: selectedYear !== null,
                },
                {
                  key: 'day' as const,
                  label: selectedDay !== null ? `Tgl ${selectedDay}` : '3. Tanggal',
                  enabled: selectedYear !== null && selectedMonth !== null,
                },
              ].map((item) => {
                const isActive = step === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!item.enabled}
                    onClick={() => item.enabled && setStep(item.key)}
                    style={{
                      padding: '7px 8px',
                      borderRadius: 10,
                      fontSize: '0.75rem',
                      fontWeight: isActive ? 700 : 600,
                      background: isActive ? '#eff6ff' : '#ffffff',
                      color: isActive ? '#1a56db' : item.enabled ? '#334155' : '#94a3b8',
                      border: `1px solid ${isActive ? '#bfdbfe' : '#e2e8f0'}`,
                      cursor: item.enabled ? 'pointer' : 'not-allowed',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>

            {/* Body */}
            <div style={{ padding: 18 }}>
              {/* ── STEP 1: TAHUN ── */}
              {step === 'year' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 12,
                    }}
                  >
                    <button
                      type="button"
                      disabled={yearPageStart <= MIN_YEAR}
                      onClick={() => setYearPageStart((p) => Math.max(MIN_YEAR, p - YEARS_PER_PAGE))}
                      aria-label="Tahun sebelumnya"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: yearPageStart <= MIN_YEAR ? '#cbd5e1' : '#334155',
                        cursor: yearPageStart <= MIN_YEAR ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <ChevronLeft size={16} strokeWidth={2} />
                    </button>
                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                      {years[0]} – {years[years.length - 1]}
                    </span>
                    <button
                      type="button"
                      disabled={yearPageStart + YEARS_PER_PAGE > MAX_YEAR}
                      onClick={() => setYearPageStart((p) => Math.min(MAX_YEAR - YEARS_PER_PAGE + 1, p + YEARS_PER_PAGE))}
                      aria-label="Tahun berikutnya"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: yearPageStart + YEARS_PER_PAGE > MAX_YEAR ? '#cbd5e1' : '#334155',
                        cursor: yearPageStart + YEARS_PER_PAGE > MAX_YEAR ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <ChevronRight size={16} strokeWidth={2} />
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {years.map((y) => {
                      const isChosen = selectedYear === y || parsedCurrent?.year === y
                      return (
                        <button
                          key={y}
                          type="button"
                          onClick={() => handleSelectYear(y)}
                          style={{
                            height: 44,
                            borderRadius: 10,
                            fontSize: '0.9375rem',
                            fontWeight: isChosen ? 700 : 500,
                            background: isChosen ? '#1a56db' : '#f8fafc',
                            color: isChosen ? '#ffffff' : '#0f172a',
                            border: `1px solid ${isChosen ? '#1a56db' : '#e2e8f0'}`,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {y}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* ── STEP 2: BULAN ── */}
              {step === 'month' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 12,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setStep('year')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: '#1a56db',
                        background: 'transparent',
                        padding: '4px 0',
                      }}
                    >
                      <ChevronLeft size={14} strokeWidth={2} />
                      Ganti tahun
                    </button>
                    <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                      Tahun {selectedYear}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {BULAN_PENUH.map((namaBulan, idx) => {
                      const isChosen =
                        selectedMonth === idx ||
                        (parsedCurrent?.year === selectedYear && parsedCurrent?.month === idx)
                      return (
                        <button
                          key={namaBulan}
                          type="button"
                          onClick={() => handleSelectMonth(idx)}
                          style={{
                            height: 42,
                            borderRadius: 10,
                            fontSize: '0.8125rem',
                            fontWeight: isChosen ? 700 : 500,
                            background: isChosen ? '#1a56db' : '#f8fafc',
                            color: isChosen ? '#ffffff' : '#0f172a',
                            border: `1px solid ${isChosen ? '#1a56db' : '#e2e8f0'}`,
                          }}
                        >
                          {namaBulan}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* ── STEP 3: TANGGAL ── */}
              {step === 'day' && selectedYear !== null && selectedMonth !== null && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 12,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setStep('month')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: '#1a56db',
                        background: 'transparent',
                        padding: '4px 0',
                      }}
                    >
                      <ChevronLeft size={14} strokeWidth={2} />
                      Ganti bulan
                    </button>
                    <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                      {BULAN_PENUH[selectedMonth]} {selectedYear}
                    </span>
                  </div>

                  {/* Header hari */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 6 }}>
                    {HARI_SINGKAT.map((h) => (
                      <div
                        key={h}
                        style={{
                          textAlign: 'center',
                          fontSize: '0.6875rem',
                          fontWeight: 600,
                          color: '#64748b',
                          padding: '4px 0',
                        }}
                      >
                        {h}
                      </div>
                    ))}
                  </div>

                  {/* Grid tanggal */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
                    {Array.from({ length: firstDayOffset }, (_, i) => (
                      <div key={`empty-${i}`} />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const d = i + 1
                      const isChosen =
                        parsedCurrent?.year === selectedYear &&
                        parsedCurrent?.month === selectedMonth &&
                        parsedCurrent?.day === d
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleSelectDay(d)}
                          style={{
                            height: 38,
                            borderRadius: 10,
                            fontSize: '0.8125rem',
                            fontWeight: isChosen ? 700 : 500,
                            background: isChosen ? '#1a56db' : '#f8fafc',
                            color: isChosen ? '#ffffff' : '#0f172a',
                            border: `1px solid ${isChosen ? '#1a56db' : 'transparent'}`,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {d}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
