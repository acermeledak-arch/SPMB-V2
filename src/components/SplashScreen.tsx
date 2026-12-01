import { motion, AnimatePresence } from 'framer-motion'
import { useEffect, useState } from 'react'

interface SplashScreenProps {
  onFinish: () => void
}

// Timing constants
const LETTER_DUR    = 0.42   // durasi tiap huruf mengecil
const LETTER_GAP    = 0.26   // jeda antar huruf
const CONTENT_DELAY = 1.15   // kapan Online/Logo/Sekolah muncul (setelah B selesai)

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [phase, setPhase] = useState<'anim' | 'hold' | 'out'>('anim')

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('hold'), 1600)
    const t2 = setTimeout(() => setPhase('out'),  2400)
    const t3 = setTimeout(() => onFinish(),        2950)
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
            zIndex: 9999,
            background: 'var(--gradient-hero)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {/* ── Background decorative ── */}
          <div style={{ position: 'absolute', top: -80, right: -80, width: 280, height: 280, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -60, left: -60, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />

          {/* ── Logo (fade in bersama Online) ── */}
          <motion.img
            src="/logo.png"
            alt="Logo SMPN 2 Kusan Hilir"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: CONTENT_DELAY, duration: 0.5, ease: 'easeOut' }}
            style={{
              width: 96,
              height: 96,
              objectFit: 'contain',
              marginBottom: 18,
              filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.3)) drop-shadow(0 2px 6px rgba(0,0,0,0.15))',
              willChange: 'opacity',
            }}
          />

          {/* ── SPMB + Online row ── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 0,
              overflow: 'hidden',   // clip huruf besar yang overflow
              lineHeight: 1,
              marginBottom: 10,
            }}
          >
            {/* Tiap huruf: muncul raksasa lalu mengecil ke posisi final */}
            {['S', 'P', 'M', 'B'].map((letter, i) => (
              <motion.span
                key={letter}
                initial={{ scale: 22, opacity: 0 }}
                animate={{ scale: 1,  opacity: 1 }}
                transition={{
                  delay: i * LETTER_GAP,
                  duration: LETTER_DUR,
                  ease: [0.16, 1, 0.3, 1],           // fast-in, ease-out landing
                  opacity: { duration: 0.08, delay: i * LETTER_GAP },  // muncul cepat lalu shrink
                }}
                style={{
                  fontSize: '3.75rem',
                  fontWeight: 900,
                  color: '#ffffff',
                  letterSpacing: '-0.03em',
                  display: 'inline-block',
                  willChange: 'transform, opacity',
                  textShadow: '0 2px 16px rgba(0,0,0,0.2)',
                }}
              >
                {letter}
              </motion.span>
            ))}

            {/* "Online" — slide dari kanan ke posisi */}
            <motion.span
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0,  opacity: 1 }}
              transition={{
                delay: CONTENT_DELAY,
                duration: 0.42,
                ease: 'easeOut',
              }}
              style={{
                fontSize: '1.79rem',
                fontWeight: 400,
                color: 'rgba(255,255,255,0.88)',
                marginLeft: 10,
                letterSpacing: '0.01em',
                willChange: 'transform, opacity',
              }}
            >
              Online
            </motion.span>
          </div>

          {/* ── Nama sekolah — slide dari kanan ── */}
          <motion.p
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0,  opacity: 1 }}
            transition={{ delay: CONTENT_DELAY + 0.1, duration: 0.4, ease: 'easeOut' }}
            style={{
              color: 'rgba(255,255,255,0.78)',
              fontSize: '1.062rem',
              fontWeight: 600,
              letterSpacing: '0.01em',
              marginBottom: 4,
              willChange: 'transform, opacity',
            }}
          >
            SMP Negeri 2 Kusan Hilir
          </motion.p>

          {/* ── Tahun ajaran — slide dari kanan ── */}
          <motion.p
            initial={{ x: 30, opacity: 0 }}
            animate={{ x: 0,  opacity: 1 }}
            transition={{ delay: CONTENT_DELAY + 0.2, duration: 0.38, ease: 'easeOut' }}
            style={{
              color: 'rgba(255,255,255,0.42)',
              fontSize: '0.847rem',
              fontWeight: 500,
              willChange: 'transform, opacity',
            }}
          >
            Tahun Ajaran 2027/2028
          </motion.p>

          {/* ── Loading dots ── */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: CONTENT_DELAY + 0.35, duration: 0.3 }}
            style={{ position: 'absolute', bottom: 56, display: 'flex', gap: 8 }}
          >
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                animate={{ scale: [1, 1.5, 1], opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 0.75, repeat: Infinity, delay: i * 0.18 }}
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.7)',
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
