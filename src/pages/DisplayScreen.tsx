import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Volume2, VolumeX, Clock, Users, Wifi, WifiOff, Megaphone } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { resolveServiceHoursForDate } from '@/lib/queueSync'
import type { QueueType } from '@/types'

// ─── Types ────────────────────────────────────────────────────────────────────

interface QueueEntry {
  id: string
  nomor_antrian: string
  nama_peserta: string
  status: 'menunggu' | 'dipanggil' | 'hadir' | 'selesai' | 'lewat'
  jalur?: string
  call_time?: string
}

// ─── GMT+8 Clock Hook ──────────────────────────────────────────────────────────

function useGMT8Clock() {
  const toGMT8 = () => {
    const now = new Date()
    return new Date(now.getTime() + 8 * 3600 * 1000)
  }

  const [time, setTime] = useState(toGMT8)

  useEffect(() => {
    const id = setInterval(() => setTime(toGMT8()), 1000)
    return () => clearInterval(id)
  }, [])

  const pad = (n: number) => String(n).padStart(2, '0')
  const hours   = pad(time.getUTCHours())
  const minutes = pad(time.getUTCMinutes())
  const seconds = pad(time.getUTCSeconds())

  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
  const MONTHS = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ]
  const dayName  = DAYS[time.getUTCDay()]
  const date     = time.getUTCDate()
  const month    = MONTHS[time.getUTCMonth()]
  const year     = time.getUTCFullYear()

  return { hours, minutes, seconds, dayName, date, month, year }
}

// ─── TTS — Smart Voice Selection ─────────────────────────────────────────────

const VOICE_PRIORITY = [
  'microsoft andika online (natural)',
  'microsoft andika',
  'microsoft gadis online (natural)',
  'microsoft gadis',
  'google bahasa indonesia',
  'google indonesia',
  'indonesia',
  'indonesian',
]

let _cachedVoice: SpeechSynthesisVoice | null | undefined = undefined

function getBestVoice(): SpeechSynthesisVoice | null {
  if (_cachedVoice !== undefined) return _cachedVoice

  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) { _cachedVoice = null; return null }

  for (const keyword of VOICE_PRIORITY) {
    const found = voices.find((v) => v.name.toLowerCase().includes(keyword))
    if (found) { _cachedVoice = found; return found }
  }

  const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'))
  _cachedVoice = idVoice ?? null
  return _cachedVoice
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => { _cachedVoice = undefined }
}

function speak(text: string, repeatCount = 2) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()

  const voice = getBestVoice()
  const segments = text.split(',').map((s) => s.trim()).filter(Boolean)

  let count = 0

  const sayAll = () => {
    if (count >= repeatCount) return
    count++

    let segIdx = 0

    const nextSegment = () => {
      if (segIdx >= segments.length) {
        if (count < repeatCount) setTimeout(sayAll, 1200)
        return
      }

      const seg = segments[segIdx++]
      const utter = new SpeechSynthesisUtterance(seg)

      if (voice) utter.voice = voice
      utter.lang   = voice?.lang ?? 'id-ID'
      utter.rate   = 1.0
      utter.pitch  = 1.05
      utter.volume = 1.0

      utter.onend = () => setTimeout(nextSegment, 280)
      window.speechSynthesis.speak(utter)
    }

    nextSegment()
  }

  setTimeout(sayAll, 80)
}

// ─── Waiting Ticket ────────────────────────────────────────────────────────────

function WaitingTicket({ nomor }: { nomor: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      style={{
        background: 'rgba(255, 255, 255, 0.1)',
        border: '1px solid rgba(255, 255, 255, 0.2)',
        borderRadius: 12,
        padding: '10px 20px',
        textAlign: 'center',
        minWidth: 72,
      }}
    >
      <p style={{ fontSize: '0.6875rem', color: 'rgba(255, 255, 255, 0.72)', fontWeight: 500, marginBottom: 2 }}>
        No.
      </p>
      <p
        style={{
          fontSize: '1.375rem',
          fontWeight: 700,
          color: '#ffffff',
          letterSpacing: '-0.02em',
          lineHeight: 1.1,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {nomor}
      </p>
    </motion.div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function DisplayScreen() {
  const [searchParams]              = useSearchParams()
  const typeParam                   = searchParams.get('type')
  const forcedType: QueueType | null =
    typeParam === 'verifikasi' || typeParam === 'daftar_ulang' ? typeParam : null

  const [queueType, setQueueType]   = useState<QueueType>(forcedType ?? 'daftar_ulang')
  const [serviceHours, setServiceHours] = useState<string>('08.00 - 12.00 WITA')
  const [current, setCurrent]       = useState<QueueEntry | null>(null)
  const [waiting, setWaiting]       = useState<QueueEntry[]>([])
  const [ttsEnabled, setTtsEnabled] = useState(true)
  const [isRealtime, setIsRealtime] = useState(false)
  const [callKey, setCallKey]       = useState(0)
  const prevIdRef                   = useRef<string | null>(null)
  const prevCallKeyRef              = useRef<string | null>(null)
  const clock                       = useGMT8Clock()

  // Deteksi otomatis tahap aktif & jam layanan dari system_settings
  useEffect(() => {
    async function loadMeta() {
      const { data } = await supabase
        .from('system_settings')
        .select('state, verification_hours, re_registration_hours')
        .limit(1)
        .maybeSingle()

      if (!data) return
      const autoType: QueueType =
        data.state === 'verifikasi' || data.state === 'pendaftaran_dibuka' || data.state === 'pendaftaran_ditutup'
          ? 'verifikasi'
          : 'daftar_ulang'
      const resolvedType = forcedType ?? autoType
      setQueueType(resolvedType)
      const hrs = resolvedType === 'verifikasi'
        ? (data.verification_hours as string | null)
        : (data.re_registration_hours as string | null)
      const nowWita = new Date(Date.now() + 8 * 3600 * 1000)
      const todayWitaYmd = `${nowWita.getUTCFullYear()}-${String(nowWita.getUTCMonth() + 1).padStart(2, '0')}-${String(nowWita.getUTCDate()).padStart(2, '0')}`
      setServiceHours(resolveServiceHoursForDate(todayWitaYmd, hrs))
    }
    loadMeta()
  }, [forcedType])

  // ── Fetch queue data ──────────────────────────────────────────────────────
  const fetchQueue = useCallback(async () => {
    const { data, error } = await supabase
      .from('antrian')
      .select(`
        id, nomor_antrian, nama_peserta, status, call_time,
        registrations:registration_id ( jalur_data )
      `)
      .eq('queue_type', queueType)
      .in('status', ['menunggu', 'dipanggil'])
      .order('nomor_antrian', { ascending: true })

    if (!error && data) {
      const mapped = data.map((item: Record<string, unknown>) => {
        const rawReg = item.registrations
        const reg = (Array.isArray(rawReg) ? rawReg[0] : rawReg) as Record<string, unknown> | null
        const jd  = reg?.jalur_data as Record<string, unknown> | null
        return {
          id:            item.id as string,
          nomor_antrian: item.nomor_antrian as string,
          nama_peserta:  (item.nama_peserta as string) ?? '—',
          status:        item.status as QueueEntry['status'],
          call_time:     item.call_time as string | undefined,
          jalur:         jd?.jalur as string | undefined,
        }
      })

      const dipanggil = mapped.find((q) => q.status === 'dipanggil') ?? null
      const menunggu  = mapped.filter((q) => q.status === 'menunggu').slice(0, 6)

      if (dipanggil) {
        const nextCallKey = `${dipanggil.id}__${dipanggil.call_time ?? ''}`
        if (nextCallKey !== prevCallKeyRef.current) {
          prevCallKeyRef.current = nextCallKey
          prevIdRef.current = dipanggil.id
          setCallKey((k) => k + 1)
          if (ttsEnabled) {
            const deskLabel = queueType === 'verifikasi' ? 'meja verifikasi berkas.' : 'meja pendaftaran ulang.'
            setTimeout(() => {
              speak(
                `Nomor antrian ${dipanggil.nomor_antrian}, ` +
                `${dipanggil.nama_peserta}, ` +
                `silakan menuju ${deskLabel}`,
                1
              )
            }, 600)
          }
        }
      } else {
        prevIdRef.current = null
        prevCallKeyRef.current = null
      }

      setCurrent(dipanggil)
      setWaiting(menunggu)
    }
  }, [ttsEnabled, queueType])

  // ── Supabase Realtime subscription ────────────────────────────────────────
  useEffect(() => {
    fetchQueue()

    const channel = supabase
      .channel('display_antrian')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'antrian' },
        () => { fetchQueue() }
      )
      .subscribe((status) => {
        setIsRealtime(status === 'SUBSCRIBED')
      })

    const poll = setInterval(fetchQueue, 6000)

    return () => {
      supabase.removeChannel(channel)
      clearInterval(poll)
    }
  }, [fetchQueue])

  const JALUR_MAP: Record<string, string> = {
    domisili: 'Jalur Domisili',
    zonasi:   'Jalur Domisili',
    prestasi: 'Jalur Prestasi',
    afirmasi: 'Jalur Afirmasi',
    mutasi:   'Jalur Mutasi',
    reguler:  'Jalur Reguler',
  }

  const jalurLabel = (j?: string) =>
    j ? (JALUR_MAP[j.toLowerCase()] ?? j) : ''

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'linear-gradient(155deg, #091a36 0%, #0f2952 52%, #153973 100%)',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'var(--font-sans)',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Subtle architectural dot & diagonal texture */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage:
            'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px), repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.025) 0px, rgba(255, 255, 255, 0.025) 1px, transparent 1px, transparent 36px)',
          backgroundSize: '28px 28px, 100% 100%',
        }}
      />

      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      <header
        style={{
          position: 'relative',
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 32px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
          background: 'rgba(9, 26, 54, 0.65)',
          flexShrink: 0,
        }}
      >
        {/* Logo + Sekolah */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src="/logo.png"
            alt="Logo SMPN 2 Kusan Hilir"
            style={{ width: 44, height: 44, objectFit: 'contain' }}
          />
          <div>
            <p style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.78)', fontWeight: 500 }}>
              {queueType === 'verifikasi' ? 'Antrian verifikasi berkas' : 'Antrian daftar ulang'} · {serviceHours}
            </p>
            <p
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.0625rem',
                color: '#ffffff',
                fontWeight: 700,
                letterSpacing: '-0.01em',
                lineHeight: 1.25,
                marginTop: 2,
              }}
            >
              SPMB — SMPN 2 Kusan Hilir
            </p>
          </div>
        </div>

        {/* Clock Center */}
        <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', textAlign: 'center' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: 4,
              fontFamily: 'var(--font-display)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span style={{ fontSize: '2.125rem', fontWeight: 700, color: '#ffffff', lineHeight: 1 }}>
              {clock.hours}
            </span>
            <span style={{ fontSize: '1.875rem', fontWeight: 700, color: 'rgba(255, 255, 255, 0.55)', lineHeight: 1 }}>:</span>
            <span style={{ fontSize: '2.125rem', fontWeight: 700, color: '#ffffff', lineHeight: 1 }}>
              {clock.minutes}
            </span>
            <span style={{ fontSize: '1.875rem', fontWeight: 700, color: 'rgba(255, 255, 255, 0.55)', lineHeight: 1 }}>:</span>
            <span style={{ fontSize: '2.125rem', fontWeight: 700, color: 'rgba(255, 255, 255, 0.8)', lineHeight: 1 }}>
              {clock.seconds}
            </span>
          </div>
          <p style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.72)', fontWeight: 500, marginTop: 4 }}>
            {clock.dayName}, {clock.date} {clock.month} {clock.year} · WITA
          </p>
        </div>

        {/* Right controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255, 255, 255, 0.1)',
              borderRadius: 999,
              padding: '6px 12px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
            }}
          >
            {isRealtime ? (
              <>
                <Wifi size={13} strokeWidth={1.75} style={{ color: '#4ade80' }} />
                <span style={{ fontSize: '0.75rem', color: '#bbf7d0', fontWeight: 600 }}>Langsung</span>
              </>
            ) : (
              <>
                <WifiOff size={13} strokeWidth={1.75} style={{ color: '#fbbf24' }} />
                <span style={{ fontSize: '0.75rem', color: '#fde68a', fontWeight: 600 }}>Sinkronisasi</span>
              </>
            )}
          </div>

          <button
            onClick={() => setTtsEnabled((v) => !v)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: ttsEnabled ? 'rgba(34, 197, 94, 0.18)' : 'rgba(255, 255, 255, 0.1)',
              border: `1px solid ${ttsEnabled ? 'rgba(74, 222, 128, 0.45)' : 'rgba(255, 255, 255, 0.2)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'background 0.18s ease-out',
            }}
            title={ttsEnabled ? 'Matikan suara panggilan' : 'Aktifkan suara panggilan'}
            aria-label={ttsEnabled ? 'Matikan suara panggilan' : 'Aktifkan suara panggilan'}
          >
            {ttsEnabled
              ? <Volume2 size={18} strokeWidth={1.75} style={{ color: '#4ade80' }} />
              : <VolumeX size={18} strokeWidth={1.75} style={{ color: 'rgba(255, 255, 255, 0.55)' }} />}
          </button>
        </div>
      </header>

      {/* ── MAIN BODY ────────────────────────────────────────────────────────── */}
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 32px',
          position: 'relative',
          zIndex: 5,
        }}
      >
        <AnimatePresence mode="wait">
          {current ? (
            /* ── SEDANG DIPANGGIL ──────────────────────────────────────────── */
            <motion.div
              key={`called-${callKey}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              style={{ width: '100%', maxWidth: 760, textAlign: 'center' }}
            >
              {/* Status pill */}
              <div style={{ marginBottom: 24 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    background: '#d97706',
                    borderRadius: 999,
                    padding: '8px 20px',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#ffffff',
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ffffff' }} />
                  Sedang dipanggil
                </span>
              </div>

              {/* Nomor besar */}
              <div
                style={{
                  display: 'inline-block',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: 24,
                  padding: '24px 64px',
                  marginBottom: 24,
                }}
              >
                <p
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(4.5rem, 15vw, 9rem)',
                    fontWeight: 800,
                    color: '#ffffff',
                    lineHeight: 1,
                    letterSpacing: '-0.03em',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {current.nomor_antrian}
                </p>
              </div>

              {/* Nama peserta */}
              <div>
                <p
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(1.625rem, 4vw, 2.5rem)',
                    fontWeight: 700,
                    color: '#ffffff',
                    letterSpacing: '-0.02em',
                    marginBottom: 8,
                  }}
                >
                  {current.nama_peserta}
                </p>
                {current.jalur && (
                  <p
                    style={{
                      fontSize: 'clamp(0.9375rem, 2vw, 1.125rem)',
                      color: '#bfdbfe',
                      fontWeight: 500,
                    }}
                  >
                    {jalurLabel(current.jalur)}
                  </p>
                )}
              </div>

              {/* Instruction */}
              <div style={{ marginTop: 24 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 'clamp(0.8125rem, 1.5vw, 1rem)',
                    color: 'rgba(255, 255, 255, 0.85)',
                    fontWeight: 500,
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.16)',
                    borderRadius: 999,
                    padding: '8px 20px',
                  }}
                >
                  <Megaphone size={16} strokeWidth={1.75} style={{ color: '#93c5fd', flexShrink: 0 }} />
                  {queueType === 'verifikasi'
                    ? 'Silakan menuju meja verifikasi berkas'
                    : 'Silakan menuju meja pendaftaran ulang'}
                </span>
              </div>
            </motion.div>
          ) : (
            /* ── IDLE STATE ────────────────────────────────────────────────── */
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              style={{ textAlign: 'center' }}
            >
              <div
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: 24,
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 24px',
                }}
              >
                <Clock size={44} strokeWidth={1.5} style={{ color: '#93c5fd' }} />
              </div>
              <p
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(1.75rem, 4.5vw, 2.75rem)',
                  fontWeight: 700,
                  color: '#ffffff',
                  letterSpacing: '-0.02em',
                  marginBottom: 8,
                }}
              >
                Menunggu panggilan
              </p>
              <p style={{ fontSize: 'clamp(0.9375rem, 2vw, 1.0625rem)', color: 'rgba(255, 255, 255, 0.72)', fontWeight: 500 }}>
                Nomor antrian akan tampil saat dipanggil oleh panitia
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ── ANTRIAN MENUNGGU FOOTER ──────────────────────────────────────────── */}
      <footer
        style={{
          position: 'relative',
          zIndex: 10,
          borderTop: '1px solid rgba(255, 255, 255, 0.12)',
          background: 'rgba(9, 26, 54, 0.72)',
          padding: '16px 32px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, maxWidth: 1200, margin: '0 auto' }}>
          {/* Label */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <Users size={16} strokeWidth={1.75} style={{ color: '#93c5fd' }} />
            <p style={{ fontSize: '0.8125rem', color: 'rgba(255, 255, 255, 0.8)', fontWeight: 600, whiteSpace: 'nowrap' }}>
              Antrian berikutnya
            </p>
          </div>

          {/* Divider */}
          <div style={{ width: 1, height: 36, background: 'rgba(255, 255, 255, 0.16)', flexShrink: 0 }} />

          {/* Tickets */}
          <div style={{ display: 'flex', gap: 12, overflowX: 'auto', flex: 1 }}>
            <AnimatePresence>
              {waiting.length === 0 ? (
                <p style={{ fontSize: '0.875rem', color: 'rgba(255, 255, 255, 0.6)', fontWeight: 500, alignSelf: 'center' }}>
                  Tidak ada antrian menunggu
                </p>
              ) : (
                waiting.map((w) => (
                  <WaitingTicket key={w.id} nomor={w.nomor_antrian} />
                ))
              )}
            </AnimatePresence>
          </div>

          {/* Total count */}
          {waiting.length > 0 && (
            <div style={{ flexShrink: 0, textAlign: 'right' }}>
              <p
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  color: '#ffffff',
                  lineHeight: 1.1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {waiting.length}
              </p>
              <p style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.7)', fontWeight: 500 }}>
                menunggu
              </p>
            </div>
          )}
        </div>
      </footer>

      <style>{`
        html, body { overflow: hidden; }
      `}</style>
    </div>
  )
}
