import { useEffect, useRef } from 'react'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  color: string
  rotation: number
  vRot: number
  opacity: number
}

const COLORS = ['#1a56db', '#0284c7', '#16a34a', '#22c55e', '#f59e0b', '#38bdf8', '#ffffff']

export default function ConfettiBurst({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    const particles: Particle[] = []
    const count = 95

    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0
      const startX = fromLeft ? width * (0.15 + Math.random() * 0.25) : width * (0.6 + Math.random() * 0.25)
      const startY = height * (0.28 + Math.random() * 0.14)
      const angle = (fromLeft ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9
      const speed = 5 + Math.random() * 9

      particles.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        w: 6 + Math.random() * 5,
        h: 4 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        opacity: 1,
      })
    }

    let rafId = 0
    const startTime = performance.now()
    const duration = 3600

    const tick = (now: number) => {
      const elapsed = now - startTime
      ctx.clearRect(0, 0, width, height)

      let alive = 0
      for (const p of particles) {
        p.vy += 0.22
        p.vx *= 0.992
        p.x += p.vx
        p.y += p.vy
        p.rotation += p.vRot

        if (elapsed > duration * 0.58) {
          p.opacity = Math.max(0, 1 - (elapsed - duration * 0.58) / (duration * 0.42))
        }

        if (p.opacity > 0.01 && p.y < height + 40) {
          alive++
          ctx.save()
          ctx.globalAlpha = p.opacity
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
          ctx.restore()
        }
      }

      if (alive > 0 && elapsed < duration) {
        rafId = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, width, height)
      }
    }

    rafId = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(rafId)
    }
  }, [active])

  if (!active) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 150,
      }}
    />
  )
}
