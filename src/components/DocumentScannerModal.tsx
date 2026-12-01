import { useEffect, useRef, useState, useCallback } from 'react'
import {
  X,
  Camera,
  Image as ImageIcon,
  RotateCw,
  Check,
  RefreshCw,
  Sparkles,
  Maximize2,
  SwitchCamera,
  Loader2,
  AlertCircle,
  ArrowLeft,
  Sliders,
} from 'lucide-react'
import {
  DEFAULT_QUAD,
  FULL_QUAD,
  type QuadPoints,
  type ScanFilter,
  loadImage,
  rotateImage90,
  detectDocumentQuad,
  warpPerspective,
  applyScanFilter,
  canvasToJpegFile,
} from '@/lib/docScanner'

interface DocumentScannerModalProps {
  open: boolean
  docLabel: string
  docType: string
  onClose: () => void
  onComplete: (file: File) => void
}

type Stage = 'camera' | 'crop' | 'preview'

const FILTERS: { id: ScanFilter; label: string; desc: string }[] = [
  { id: 'magic',     label: 'Magic Color', desc: 'Tajam & kertas putih' },
  { id: 'original',  label: 'Asli',        desc: 'Warna alami' },
  { id: 'grayscale', label: 'Abu Tajam',   desc: 'Dokumen bersih' },
  { id: 'bw',        label: 'Hitam Putih', desc: 'Seperti fotokopi' },
]

export default function DocumentScannerModal({
  open,
  docLabel,
  docType,
  onClose,
  onComplete,
}: DocumentScannerModalProps) {
  const defaultFilter: ScanFilter = docType === 'pas_foto' ? 'original' : 'magic'

  const [stage, setStage] = useState<Stage>('camera')
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraReady, setCameraReady] = useState(false)

  // Gambar mentah untuk tahap crop
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [quad, setQuad] = useState<QuadPoints>(DEFAULT_QUAD)
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null)
  const [processing, setProcessing] = useState(false)

  // Tahap preview + filter
  const warpedCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [activeFilter, setActiveFilter] = useState<ScanFilter>(defaultFilter)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [filteredCanvas, setFilteredCanvas] = useState<HTMLCanvasElement | null>(null)

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const cropImgRef = useRef<HTMLImageElement>(null)
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null)
  const loadedSourceImgRef = useRef<HTMLImageElement | null>(null)

  // Hentikan kamera
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setCameraReady(false)
  }, [])

  // Mulai kamera saat modal terbuka di stage 'camera'
  const startCamera = useCallback(async () => {
    stopCamera()
    setCameraError(null)

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera langsung. Gunakan tombol Galeri di bawah.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setCameraReady(true)
      }
    } catch {
      setCameraError(
        'Kamera tidak dapat dibuka (izin ditolak atau tidak tersedia). Anda tetap bisa memilih foto dari Galeri untuk di-scan & rapikan.'
      )
    }
  }, [facingMode, stopCamera])

  // Reset saat modal dibuka/ditutup
  useEffect(() => {
    if (!open) {
      stopCamera()
      setStage('camera')
      setSourceUrl(null)
      setPreviewUrl(null)
      setFilteredCanvas(null)
      warpedCanvasRef.current = null
      setQuad(DEFAULT_QUAD)
      setActiveFilter(defaultFilter)
      return
    }
    if (stage === 'camera') {
      startCamera()
    } else {
      stopCamera()
    }
    return () => {
      stopCamera()
    }
  }, [open, stage, startCamera, stopCamera, defaultFilter])

  // Masuk ke tahap crop dengan gambar tertentu
  async function enterCropWithDataUrl(dataUrl: string) {
    setProcessing(true)
    try {
      const img = await loadImage(dataUrl)
      loadedSourceImgRef.current = img
      const detected = detectDocumentQuad(img)
      setSourceUrl(dataUrl)
      setQuad(detected)
      setStage('crop')
    } catch {
      setCameraError('Gagal memproses gambar. Coba lagi.')
    } finally {
      setProcessing(false)
    }
  }

  // Ambil foto dari viewfinder kamera
  function handleCapture() {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(video, 0, 0)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    stopCamera()
    enterCropWithDataUrl(dataUrl)
  }

  // Pilih foto dari galeri untuk di-scan
  function handleGalleryPick(file: File) {
    if (!file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCamera()
        enterCropWithDataUrl(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  // Putar 90 derajat di tahap crop
  async function handleRotate() {
    if (!sourceUrl || processing) return
    setProcessing(true)
    try {
      const rotated = await rotateImage90(sourceUrl)
      await enterCropWithDataUrl(rotated)
    } finally {
      setProcessing(false)
    }
  }

  // Update kaca pembesar (loupe) saat sudut ditarik
  const drawLoupe = useCallback((nx: number, ny: number) => {
    const loupe = loupeCanvasRef.current
    const img = loadedSourceImgRef.current
    if (!loupe || !img) return

    const ctx = loupe.getContext('2d')!
    const size = loupe.width
    ctx.clearRect(0, 0, size, size)

    const zoomRegion = Math.min(img.naturalWidth, img.naturalHeight) * 0.16
    const cx = nx * img.naturalWidth
    const cy = ny * img.naturalHeight

    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(
      img,
      cx - zoomRegion / 2,
      cy - zoomRegion / 2,
      zoomRegion,
      zoomRegion,
      0,
      0,
      size,
      size
    )

    // Crosshair di tengah loupe
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(size / 2, 0)
    ctx.lineTo(size / 2, size)
    ctx.moveTo(0, size / 2)
    ctx.lineTo(size, size / 2)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(size / 2, size / 2, 5, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.stroke()
  }, [])

  // Pointer drag sudut
  function handleCornerMove(e: React.PointerEvent) {
    if (draggingIdx === null || !cropImgRef.current) return
    const rect = cropImgRef.current.getBoundingClientRect()
    if (!rect.width || !rect.height) return

    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))

    setQuad((prev) => {
      const next = [...prev] as QuadPoints
      next[draggingIdx] = { x: nx, y: ny }
      return next
    })
    drawLoupe(nx, ny)
  }

  // Terapkan perspective warp → masuk ke tahap preview & filter
  async function handleApplyCrop() {
    if (!loadedSourceImgRef.current) return
    setProcessing(true)
    // Beri 1 frame agar spinner muncul mulus sebelum komputasi piksel
    await new Promise((r) => setTimeout(r, 30))
    try {
      const warped = warpPerspective(loadedSourceImgRef.current, quad, 1500)
      warpedCanvasRef.current = warped
      const filtered = applyScanFilter(warped, activeFilter)
      setFilteredCanvas(filtered)
      setPreviewUrl(filtered.toDataURL('image/jpeg', 0.9))
      setStage('preview')
    } finally {
      setProcessing(false)
    }
  }

  // Ganti filter di tahap preview
  async function handleSelectFilter(filter: ScanFilter) {
    setActiveFilter(filter)
    if (!warpedCanvasRef.current) return
    setProcessing(true)
    await new Promise((r) => setTimeout(r, 20))
    try {
      const filtered = applyScanFilter(warpedCanvasRef.current, filter)
      setFilteredCanvas(filtered)
      setPreviewUrl(filtered.toDataURL('image/jpeg', 0.9))
    } finally {
      setProcessing(false)
    }
  }

  // Finalisasi & kirim File ke StepDokumen
  async function handleFinish() {
    if (!filteredCanvas) return
    setProcessing(true)
    try {
      const file = await canvasToJpegFile(
        filteredCanvas,
        `scan_${docType}_${Date.now()}.jpg`,
        0.88
      )
      onComplete(file)
      onClose()
    } finally {
      setProcessing(false)
    }
  }

  if (!open) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: '#090d16',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
      }}
    >
      {/* ── Top Bar ── */}
      <div
        style={{
          height: 58,
          padding: '0 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(15, 23, 42, 0.9)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button
            type="button"
            onClick={() => {
              if (stage === 'preview') setStage('crop')
              else if (stage === 'crop') setStage('camera')
              else onClose()
            }}
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'rgba(255,255,255,0.1)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {stage === 'camera' ? <X size={18} /> : <ArrowLeft size={18} />}
          </button>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600 }}>
              {stage === 'camera'
                ? 'Mode Scanner Kamera'
                : stage === 'crop'
                  ? 'Sesuaikan 4 Sudut Dokumen'
                  : 'Pratinjau & Filter Scan'}
            </p>
            <p
              style={{
                fontSize: '0.86rem',
                fontWeight: 700,
                color: '#fff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {docLabel}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {stage === 'camera' && (
            <button
              type="button"
              onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
              title="Ganti kamera"
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(255,255,255,0.1)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <SwitchCamera size={17} />
            </button>
          )}
          {stage !== 'camera' && (
            <button
              type="button"
              onClick={onClose}
              title="Tutup scanner"
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(255,255,255,0.1)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════
          STAGE 1: LIVE CAMERA VIEWFINDER
         ════════════════════════════════════════════════════════ */}
      {stage === 'camera' && (
        <>
          <div
            style={{
              flex: 1,
              position: 'relative',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#000',
            }}
          >
            {cameraError ? (
              <div style={{ padding: 28, textAlign: 'center', maxWidth: 340 }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: 'rgba(239,68,68,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 14px',
                  }}
                >
                  <AlertCircle size={26} color="#f87171" />
                </div>
                <p style={{ fontSize: '0.86rem', color: '#e2e8f0', lineHeight: 1.6, marginBottom: 18 }}>
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  style={{
                    background: '#2563eb',
                    color: '#fff',
                    padding: '12px 20px',
                    borderRadius: 12,
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <ImageIcon size={17} /> Pilih Foto dari Galeri
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />

                {/* Frame Guide Overlay */}
                <div
                  style={{
                    position: 'absolute',
                    inset: '9% 7%',
                    borderRadius: 16,
                    border: '1.5px dashed rgba(255,255,255,0.45)',
                    pointerEvents: 'none',
                    boxShadow: '0 0 0 9999px rgba(0,0,0,0.28)',
                  }}
                >
                  {/* 4 Corner Brackets */}
                  {[
                    { top: -2, left: -2, borderTop: '3px solid #38bdf8', borderLeft: '3px solid #38bdf8', borderTopLeftRadius: 14 },
                    { top: -2, right: -2, borderTop: '3px solid #38bdf8', borderRight: '3px solid #38bdf8', borderTopRightRadius: 14 },
                    { bottom: -2, left: -2, borderBottom: '3px solid #38bdf8', borderLeft: '3px solid #38bdf8', borderBottomLeftRadius: 14 },
                    { bottom: -2, right: -2, borderBottom: '3px solid #38bdf8', borderRight: '3px solid #38bdf8', borderBottomRightRadius: 14 },
                  ].map((cornerStyle, i) => (
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        width: 28,
                        height: 28,
                        ...cornerStyle,
                      }}
                    />
                  ))}
                </div>

                {/* Hint Pill */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 18,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'rgba(15,23,42,0.75)',
                    backdropFilter: 'blur(8px)',
                    padding: '6px 14px',
                    borderRadius: 99,
                    fontSize: '0.73rem',
                    color: '#e2e8f0',
                    whiteSpace: 'nowrap',
                    border: '1px solid rgba(255,255,255,0.12)',
                  }}
                >
                  Posisikan seluruh dokumen di dalam bingkai
                </div>
              </>
            )}
          </div>

          {/* Camera Bottom Controls */}
          <div
            style={{
              height: 112,
              background: '#0f172a',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              padding: '0 24px',
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              flexShrink: 0,
            }}
          >
            {/* Galeri */}
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                background: 'none',
                border: 'none',
                color: '#cbd5e1',
                cursor: 'pointer',
                width: 64,
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ImageIcon size={20} color="#fff" />
              </div>
              <span style={{ fontSize: '0.68rem', fontWeight: 600 }}>Galeri</span>
            </button>

            {/* Shutter Button */}
            <button
              type="button"
              onClick={handleCapture}
              disabled={!cameraReady || processing}
              aria-label="Ambil foto dokumen"
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: 'transparent',
                border: '4px solid #ffffff',
                padding: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: cameraReady ? 'pointer' : 'not-allowed',
                opacity: cameraReady ? 1 : 0.45,
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  background: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Camera size={26} color="#0f172a" />
              </div>
            </button>

            {/* Spacer kanan agar shutter center */}
            <div style={{ width: 64, textAlign: 'center' }}>
              <span style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>Auto Crop</span>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════
          STAGE 2: INTERACTIVE 4-CORNER PERSPECTIVE CROP
         ════════════════════════════════════════════════════════ */}
      {stage === 'crop' && sourceUrl && (
        <>
          <div
            onPointerMove={handleCornerMove}
            onPointerUp={() => setDraggingIdx(null)}
            onPointerCancel={() => setDraggingIdx(null)}
            style={{
              flex: 1,
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px 18px',
              overflow: 'hidden',
              touchAction: 'none',
            }}
          >
            {/* Magnifier Loupe saat sudut ditarik */}
            {draggingIdx !== null && (
              <div
                style={{
                  position: 'absolute',
                  top: 14,
                  right: 14,
                  zIndex: 30,
                  width: 96,
                  height: 96,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2.5px solid #38bdf8',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                  pointerEvents: 'none',
                }}
              >
                <canvas ref={loupeCanvasRef} width={96} height={96} />
              </div>
            )}

            {/* Container gambar + SVG overlay */}
            <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', maxHeight: '100%' }}>
              <img
                ref={cropImgRef}
                src={sourceUrl}
                alt="Crop dokumen"
                draggable={false}
                style={{
                  display: 'block',
                  maxWidth: '100%',
                  maxHeight: 'calc(100dvh - 200px)',
                  borderRadius: 8,
                  pointerEvents: 'none',
                }}
              />

              {/* SVG Polygon Overlay + Mask Gelap di luar area crop */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  pointerEvents: 'none',
                }}
              >
                <defs>
                  <mask id="crop-quad-mask">
                    <rect x="0" y="0" width="100" height="100" fill="white" />
                    <polygon
                      points={quad.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill="black"
                    />
                  </mask>
                </defs>
                <rect
                  x="0"
                  y="0"
                  width="100"
                  height="100"
                  fill="rgba(0,0,0,0.52)"
                  mask="url(#crop-quad-mask)"
                />
                <polygon
                  points={quad.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                  fill="rgba(56, 189, 248, 0.08)"
                  stroke="#38bdf8"
                  strokeWidth="0.7"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              {/* 4 Draggable Corner Handles */}
              {quad.map((pt, idx) => (
                <div
                  key={idx}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    ;(e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId)
                    setDraggingIdx(idx)
                    drawLoupe(pt.x, pt.y)
                  }}
                  style={{
                    position: 'absolute',
                    left: `${pt.x * 100}%`,
                    top: `${pt.y * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    width: 44,
                    height: 44,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'grab',
                    touchAction: 'none',
                    zIndex: 10,
                  }}
                >
                  <div
                    style={{
                      width: draggingIdx === idx ? 26 : 22,
                      height: draggingIdx === idx ? 26 : 22,
                      borderRadius: '50%',
                      background: draggingIdx === idx ? '#38bdf8' : '#ffffff',
                      border: '3px solid #0284c7',
                      boxShadow: '0 2px 10px rgba(0,0,0,0.45)',
                      transition: 'width 0.12s, height 0.12s',
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Crop Toolbar */}
          <div
            style={{
              background: '#0f172a',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              padding: '12px 16px',
              paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, maxWidth: 480, margin: '0 auto' }}>
              <button
                type="button"
                onClick={handleRotate}
                disabled={processing}
                style={{
                  padding: '11px 12px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.09)',
                  color: '#e2e8f0',
                  border: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <RotateCw size={15} /> Putar
              </button>

              <button
                type="button"
                onClick={() => setQuad(FULL_QUAD)}
                disabled={processing}
                style={{
                  padding: '11px 12px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.09)',
                  color: '#e2e8f0',
                  border: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Maximize2 size={15} /> Penuh
              </button>

              <button
                type="button"
                onClick={handleApplyCrop}
                disabled={processing}
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #2563eb, #0ea5e9)',
                  color: '#fff',
                  border: 'none',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  cursor: 'pointer',
                  boxShadow: '0 4px 16px rgba(37,99,235,0.4)',
                }}
              >
                {processing ? (
                  <>
                    <Loader2 size={16} style={{ animation: 'spin 0.8s linear infinite' }} />
                    Memproses...
                  </>
                ) : (
                  <>
                    <Sparkles size={16} /> Lanjut &amp; Rapikan
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════
          STAGE 3: PREVIEW & CAMSCANNER FILTERS
         ════════════════════════════════════════════════════════ */}
      {stage === 'preview' && previewUrl && (
        <>
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 18,
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <img
              src={previewUrl}
              alt="Hasil scan"
              style={{
                maxWidth: '100%',
                maxHeight: 'calc(100dvh - 260px)',
                borderRadius: 10,
                boxShadow: '0 12px 36px rgba(0,0,0,0.55)',
                background: '#fff',
              }}
            />

            {processing && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(9,13,22,0.55)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Loader2 size={32} color="#38bdf8" style={{ animation: 'spin 0.8s linear infinite' }} />
              </div>
            )}
          </div>

          {/* Filter Selector + Final CTA */}
          <div
            style={{
              background: '#0f172a',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              padding: '12px 16px',
              paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
              flexShrink: 0,
            }}
          >
            <div style={{ maxWidth: 480, margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Sliders size={13} color="#38bdf8" />
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Mode Filter Dokumen
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 14 }}>
                {FILTERS.map((f) => {
                  const active = activeFilter === f.id
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFilter(f.id)}
                      disabled={processing}
                      style={{
                        padding: '8px 6px',
                        borderRadius: 10,
                        background: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255,255,255,0.06)',
                        border: active ? '1.5px solid #38bdf8' : '1.5px solid transparent',
                        color: active ? '#38bdf8' : '#cbd5e1',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      {f.label}
                    </button>
                  )
                })}
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setStage('crop')}
                  disabled={processing}
                  style={{
                    flex: 1,
                    padding: '13px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.09)',
                    color: '#e2e8f0',
                    border: 'none',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={15} /> Crop Ulang
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={processing}
                  style={{
                    flex: 2,
                    padding: '13px',
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #16a34a, #22c55e)',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                    cursor: 'pointer',
                    boxShadow: '0 4px 16px rgba(22,163,74,0.38)',
                  }}
                >
                  <Check size={17} /> Gunakan Hasil Scan
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Hidden gallery input untuk scan foto yang sudah ada di HP */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) handleGalleryPick(f)
          e.target.value = ''
        }}
      />

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
