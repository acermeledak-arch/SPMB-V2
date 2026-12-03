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

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const { academicYear } = useSystemStore()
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
            width: '100%',
            height: '100dvh',
            zIndex: 9999,
            background: 'var(--gradient-hero)',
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
          {/* ── Background decorative ── */}
          <div style={{ position: 'absolute', top: -80, right: -80, width: 240, height: 240, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -60, left: -60, width: 180, height: 180, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />

          {/* ── Logo (fade in bersama Online) ── */}
          <motion.img
            src="/logo.png"
            alt="Logo SMPN 2 Kusan Hilir"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: CONTENT_DELAY, duration: 0.45, ease: 'easeOut' }}
            style={{
              width: 'clamp(94px, 26vw, 125px)',
              height: 'clamp(94px, 26vw, 125px)',
              objectFit: 'contain',
              marginBottom: 20,
              filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.28))',
              willChange: 'transform, opacity',
            }}
          />

          {/* ── SPMB + Online row (responsif untuk layar HP sempit) ── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              flexWrap: 'nowrap',
              whiteSpace: 'nowrap',
              lineHeight: 1.08,
              padding: '4px 0',
              marginBottom: 10,
              maxWidth: '100%',
            }}
          >
            {/* Tiap huruf: zoom-in dari besar ke posisi final (scale 4.5 aman untuk GPU mobile) */}
            {['S', 'P', 'M', 'B'].map((letter, i) => (
              <motion.span
                key={letter}
                initial={{ scale: 4.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  delay: i * LETTER_GAP,
                  duration: LETTER_DUR,
                  ease: [0.16, 1, 0.3, 1],
                  opacity: { duration: 0.1, delay: i * LETTER_GAP },
                }}
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(3.25rem, 14.3vw, 4.875rem)',
                  fontWeight: 900,
                  color: '#ffffff',
                  letterSpacing: '-0.03em',
                  display: 'inline-block',
                  willChange: 'transform, opacity',
                  textShadow: '0 2px 14px rgba(0,0,0,0.22)',
                }}
              >
                {letter}
              </motion.span>
            ))}

            {/* "Online" — slide dari kanan ke posisi */}
            <motion.span
              initial={{ x: 28, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{
                delay: CONTENT_DELAY,
                duration: 0.4,
                ease: 'easeOut',
              }}
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(1.625rem, 6.8vw, 2.275rem)',
                fontWeight: 400,
                color: 'rgba(255,255,255,0.9)',
                marginLeft: 'clamp(8px, 2.6vw, 13px)',
                letterSpacing: '0.01em',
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
              color: 'rgba(255,255,255,0.88)',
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
              color: 'rgba(255,255,255,0.68)',
              fontSize: 'clamp(0.975rem, 4.4vw, 1.1375rem)',
              fontWeight: 500,
              willChange: 'transform, opacity',
            }}
          >
            Tahun Ajaran {academicYear}
          </motion.p>

          {/* ── Loading dots ── */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: CONTENT_DELAY + 0.3, duration: 0.3 }}
            style={{
              position: 'absolute',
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
