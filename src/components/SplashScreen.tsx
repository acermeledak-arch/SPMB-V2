import { motion, AnimatePresence } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useSystemStore } from '@/store'

interface SplashScreenProps {
  onFinish: () => void
}

// Timing constants
const LETTER_DUR    = 0.42   // durasi tiap huruf mengecil
const LETTER_GAP    = 0.24   // jeda antar huruf
const CONTENT_DELAY = 1.1    // kapan Online/Logo/Sekolah muncul (setelah B selesai)

const REF_FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const { academicYear } = useSystemStore()
  const [phase, setPhase] = useState<'anim' | 'hold' | 'out'>('anim')

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('hold'), 2350)
    const t2 = setTimeout(() => setPhase('out'),  3250)
    const t3 = setTimeout(() => onFinish(),        3800)
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3) }
  }, [onFinish])

  return (
    <AnimatePresence>
      {phase !== 'out' && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: 'easeInOut' }}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100dvh',
            zIndex: 9999,
            color: '#f7fbff',
            background:
              'radial-gradient(ellipse at 50% 42%, rgba(24, 104, 197, 0.48), transparent 48%), ' +
              'linear-gradient(145deg, #071f4e 0%, #0a3478 54%, #07509b 100%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px 20px',
            boxSizing: 'border-box',
            overflow: 'hidden',
            textAlign: 'center',
          }}
        >
          {/* ── Background persis dari Preloader Reference Update.html ── */}
          {/* Lingkaran orbit halus (::before & ::after) */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: 'min(70vw, 760px)',
              height: 'min(70vw, 760px)',
              border: '1px solid rgba(255, 255, 255, 0.055)',
              borderRadius: '50%',
              transform: 'translate(-48%, -42%)',
              pointerEvents: 'none',
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: 'min(70vw, 760px)',
              height: 'min(70vw, 760px)',
              border: '1px solid rgba(255, 255, 255, 0.055)',
              borderRadius: '50%',
              transform: 'translate(48%, 42%) scale(0.72)',
              pointerEvents: 'none',
            }}
          />
          {/* Kurva dekoratif kiri-atas (.spmb-shape.top) */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: -95,
              left: -110,
              width: 390,
              height: 230,
              borderRadius: '0 0 100% 0',
              background: 'linear-gradient(140deg, rgba(52, 145, 235, 0.22), rgba(52, 145, 235, 0))',
              transform: 'rotate(-8deg)',
              opacity: 0.8,
              pointerEvents: 'none',
            }}
          />
          {/* Kurva garis emas kanan-bawah (.spmb-shape.bottom) */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: -110,
              bottom: -140,
              width: 430,
              height: 250,
              borderRadius: '100% 0 0 0',
              borderTop: '2px solid rgba(217, 189, 104, 0.75)',
              transform: 'rotate(-8deg)',
              opacity: 0.8,
              pointerEvents: 'none',
            }}
          />

          {/* ── Konten Utama ── */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              maxWidth: '100%',
            }}
          >
            {/* ── Logo: Overshoot Arrive + Cincin Halo Tunggal (Referensi) + Garis Tepi Biru Glow + Slow Shine Sweep ── */}
            <div
              style={{
                position: 'relative',
                width: 'clamp(120px, 32vw, 154px)',
                height: 'clamp(120px, 32vw, 154px)',
                marginBottom: 22,
                display: 'grid',
                placeItems: 'center',
                isolation: 'isolate',
              }}
            >
              {/* Cincin halo tunggal persis seperti demo_logo_reveal_spmb.html (crest-ring-reveal) */}
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.72 }}
                animate={{ opacity: [0, 0.65, 0.22], scale: [0.72, 1, 1] }}
                transition={{
                  delay: CONTENT_DELAY + 0.24,
                  duration: 0.8,
                  times: [0, 0.55, 1],
                  ease: [0.2, 0.75, 0.25, 1],
                }}
                style={{
                  position: 'absolute',
                  width: 'clamp(108px, 29vw, 140px)',
                  height: 'clamp(108px, 29vw, 140px)',
                  borderRadius: '50%',
                  border: '1px solid rgba(113, 207, 255, 0.55)',
                  pointerEvents: 'none',
                  willChange: 'transform, opacity',
                }}
              />

              {/* Emblem Logo Sekolah: masuk overshoot (crest-arrive) + imitasi gambar garis tepi perisai + slow shine sweep */}
              <motion.div
                initial={{ opacity: 0, scale: 0.76, y: 10 }}
                animate={{ opacity: [0, 1, 1], scale: [0.76, 1.07, 1], y: [10, -2, 0] }}
                transition={{
                  delay: CONTENT_DELAY,
                  duration: 0.85,
                  times: [0, 0.68, 1],
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  height: 'clamp(90px, 24.5vw, 116px)',
                  aspectRatio: '443 / 563',
                  display: 'grid',
                  placeItems: 'center',
                  willChange: 'transform, opacity',
                }}
              >
                {/* Isi Logo Resmi (muncul halus menyusul setelah garis tepi mulai digambar) */}
                <motion.img
                  src="/logo.png"
                  alt="Logo SMPN 2 Kusan Hilir"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    delay: CONTENT_DELAY + 0.32,
                    duration: 0.62,
                    ease: 'easeOut',
                  }}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    filter: 'drop-shadow(0 5px 12px rgba(0,0,0,0.24))',
                    willChange: 'opacity',
                  }}
                />

                {/* Imitasi Garis Tepi Perisai (crest-draw) mengikuti siluet persis logo SMPN 2 (443x563) */}
                <motion.svg
                  aria-hidden="true"
                  viewBox="0 0 443 563"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: [1, 1, 0] }}
                  transition={{
                    delay: CONTENT_DELAY,
                    duration: 1.25,
                    times: [0, 0.72, 1],
                    ease: 'easeOut',
                  }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    overflow: 'visible',
                    pointerEvents: 'none',
                    filter:
                      'drop-shadow(0 0 6px rgba(56, 189, 248, 0.85)) ' +
                      'drop-shadow(0 0 14px rgba(37, 99, 235, 0.65))',
                    willChange: 'opacity',
                  }}
                >
                  <defs>
                    <linearGradient id="spmbCrestStroke" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#bae6fd" />
                      <stop offset="50%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#2563eb" />
                    </linearGradient>
                  </defs>
                  <motion.path
                    d="M 56 3 L 387 3 Q 391 44 440 48 L 440 469 L 218 560 L 3 472 L 3 45 Q 51 42 56 3 Z"
                    fill="none"
                    stroke="url(#spmbCrestStroke)"
                    strokeWidth={10}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      delay: CONTENT_DELAY + 0.02,
                      duration: 0.88,
                      ease: 'easeOut',
                    }}
                  />
                </motion.svg>

                {/* Kilatan cahaya diagonal diperlambat (crest-sweep) di-mask persis mengikuti siluet /logo.png */}
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    overflow: 'hidden',
                    pointerEvents: 'none',
                    WebkitMaskImage: 'url(/logo.png)',
                    maskImage: 'url(/logo.png)',
                    WebkitMaskSize: 'contain',
                    maskSize: 'contain',
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                    WebkitMaskPosition: 'center',
                    maskPosition: 'center',
                  }}
                >
                  <motion.div
                    initial={{ x: '-135%', opacity: 0 }}
                    animate={{ x: ['-135%', '135%'], opacity: [0, 0.9, 0] }}
                    transition={{
                      delay: CONTENT_DELAY + 0.82,
                      duration: 1.22,
                      times: [0, 0.4, 1],
                      ease: 'easeInOut',
                    }}
                    style={{
                      width: '100%',
                      height: '100%',
                      background:
                        'linear-gradient(108deg, transparent 28%, rgba(255,255,255,0.88) 48%, rgba(113,220,255,0.32) 56%, transparent 72%)',
                      willChange: 'transform, opacity',
                    }}
                  />
                </div>
              </motion.div>
            </div>

            {/* ── SPMB + Badge Online (font & styling dari referensi) ── */}
            <div
              aria-label="SPMB Online"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexWrap: 'nowrap',
                whiteSpace: 'nowrap',
                fontFamily: REF_FONT,
                fontSize: 'clamp(3rem, 12.8vw, 4.5rem)',
                lineHeight: 1,
                padding: '4px 0',
                marginBottom: 12,
                maxWidth: '100%',
              }}
            >
              {/* Tiap huruf: zoom-in dari besar ke posisi final */}
              {['S', 'P', 'M', 'B'].map((letter, i) => (
                <motion.span
                  key={letter}
                  aria-hidden="true"
                  initial={{ scale: 4.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{
                    delay: i * LETTER_GAP,
                    duration: LETTER_DUR,
                    ease: [0.16, 1, 0.3, 1],
                    opacity: { duration: 0.1, delay: i * LETTER_GAP },
                  }}
                  style={{
                    fontFamily: REF_FONT,
                    fontWeight: 750,
                    color: '#f7fbff',
                    letterSpacing: '-0.04em',
                    display: 'inline-block',
                    willChange: 'transform, opacity',
                  }}
                >
                  {letter}
                </motion.span>
              ))}

              {/* Badge "Online" — styling gradien pill dari referensi, slide dari kanan */}
              <motion.span
                initial={{ x: 28, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{
                  delay: CONTENT_DELAY,
                  duration: 0.4,
                  ease: 'easeOut',
                }}
                style={{
                  display: 'inline-block',
                  marginLeft: 'clamp(6px, 1.8vw, 10px)',
                  padding: '0.32em 0.54em 0.36em',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #258dd8, #1763bd)',
                  fontFamily: REF_FONT,
                  fontSize: '0.48em',
                  lineHeight: 1,
                  letterSpacing: '-0.5px',
                  fontWeight: 650,
                  color: '#f7fbff',
                  marginBottom: '0.12em',
                  willChange: 'transform, opacity',
                }}
              >
                Online
              </motion.span>
            </div>

            {/* ── Nama sekolah — slide dari kanan ── */}
            <motion.p
              initial={{ x: 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: CONTENT_DELAY + 0.1, duration: 0.38, ease: 'easeOut' }}
              style={{
                color: 'rgba(247, 251, 255, 0.92)',
                fontSize: 'clamp(1.21875rem, 5.2vw, 1.375rem)',
                fontWeight: 600,
                letterSpacing: '0.01em',
                marginBottom: 6,
                willChange: 'transform, opacity',
              }}
            >
              SMP Negeri 2 Kusan Hilir
            </motion.p>

            {/* ── Tahun ajaran — slide dari kanan ── */}
            <motion.p
              initial={{ x: 18, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: CONTENT_DELAY + 0.18, duration: 0.36, ease: 'easeOut' }}
              style={{
                color: 'rgba(247, 251, 255, 0.72)',
                fontSize: 'clamp(0.975rem, 4.4vw, 1.1375rem)',
                fontWeight: 500,
                willChange: 'transform, opacity',
              }}
            >
              Tahun Ajaran {academicYear}
            </motion.p>
          </div>

          {/* ── Loading dots ── */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: CONTENT_DELAY + 0.3, duration: 0.3 }}
            style={{
              position: 'absolute',
              zIndex: 1,
              bottom: 'calc(44px + env(safe-area-inset-bottom, 0px))',
              display: 'flex',
              gap: 10,
            }}
          >
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                animate={{ scale: [1, 1.45, 1], opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 0.75, repeat: Infinity, delay: i * 0.18 }}
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.78)',
                  willChange: 'transform, opacity',
                }}
              />
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
