/**
 * docScanner.ts — Engine CamScanner ringan berbasis Canvas 2D
 * Fitur:
 *  - Perspective transform (Projective Homography 3x3 + Bilinear Interpolation)
 *  - Auto-detect perkiraan tepi dokumen (lightweight edge/contrast heuristic)
 *  - Rotasi 90 derajat
 *  - 4 Filter CamScanner: Asli, Magic Color, Abu Tajam, Hitam Putih (Adaptive)
 */

export interface Point {
  x: number // normalized 0..1
  y: number // normalized 0..1
}

export type QuadPoints = [Point, Point, Point, Point] // [TL, TR, BR, BL]

export type ScanFilter = 'original' | 'magic' | 'grayscale' | 'bw'

export const DEFAULT_QUAD: QuadPoints = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
]

export const FULL_QUAD: QuadPoints = [
  { x: 0.01, y: 0.01 },
  { x: 0.99, y: 0.01 },
  { x: 0.99, y: 0.99 },
  { x: 0.01, y: 0.99 },
]

/**
 * Muat File / Blob / DataURL menjadi HTMLImageElement
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Gagal memuat gambar'))
    img.src = src
  })
}

/**
 * Putar gambar 90 derajat searah jarum jam, kembalikan DataURL baru
 */
export async function rotateImage90(src: string): Promise<string> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalHeight
  canvas.height = img.naturalWidth
  const ctx = canvas.getContext('2d')!
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
  return canvas.toDataURL('image/jpeg', 0.92)
}

/**
 * Deteksi perkiraan batas dokumen (ringan, tanpa WASM).
 * Menganalisis gradien tepi pada canvas kecil untuk menebak margin kertas.
 * Jika latar terlalu seragam / tidak jelas, fallback aman ke DEFAULT_QUAD.
 */
export function detectDocumentQuad(img: HTMLImageElement): QuadPoints {
  try {
    const maxDim = 220
    const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight, 1)
    const w = Math.max(32, Math.round(img.naturalWidth * scale))
    const h = Math.max(32, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return DEFAULT_QUAD

    ctx.drawImage(img, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)

    // Hitung luminance
    const lum = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) {
      const p = i * 4
      lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
    }

    // Proyeksi gradien horizontal & vertikal
    const rowEnergy = new Float32Array(h)
    const colEnergy = new Float32Array(w)
    let totalEnergy = 0

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x
        const gx = Math.abs(lum[idx + 1] - lum[idx - 1])
        const gy = Math.abs(lum[idx + w] - lum[idx - w])
        const mag = gx + gy
        if (mag > 28) {
          rowEnergy[y] += mag
          colEnergy[x] += mag
          totalEnergy += mag
        }
      }
    }

    if (totalEnergy < w * h * 1.5) return DEFAULT_QUAD

    const rowThresh = (totalEnergy / h) * 0.55
    const colThresh = (totalEnergy / w) * 0.55

    let top = 0
    for (let y = 2; y < Math.floor(h * 0.42); y++) {
      if (rowEnergy[y] > rowThresh) { top = y; break }
    }
    let bottom = h - 1
    for (let y = h - 3; y > Math.floor(h * 0.58); y--) {
      if (rowEnergy[y] > rowThresh) { bottom = y; break }
    }
    let left = 0
    for (let x = 2; x < Math.floor(w * 0.42); x++) {
      if (colEnergy[x] > colThresh) { left = x; break }
    }
    let right = w - 1
    for (let x = w - 3; x > Math.floor(w * 0.58); x--) {
      if (colEnergy[x] > colThresh) { right = x; break }
    }

    const nx1 = left / w
    const ny1 = top / h
    const nx2 = right / w
    const ny2 = bottom / h

    // Validasi area masuk akal (minimal 35% luas frame)
    if (nx2 - nx1 < 0.35 || ny2 - ny1 < 0.35) return DEFAULT_QUAD

    // Clamp agar mudah ditarik di tepi layar
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
    const x1 = clamp(nx1, 0.03, 0.35)
    const y1 = clamp(ny1, 0.03, 0.35)
    const x2 = clamp(nx2, 0.65, 0.97)
    const y2 = clamp(ny2, 0.65, 0.97)

    return [
      { x: x1, y: y1 },
      { x: x2, y: y1 },
      { x: x2, y: y2 },
      { x: x1, y: y2 },
    ]
  } catch {
    return DEFAULT_QUAD
  }
}

/**
 * Pecahkan sistem linear Ax = b (Gaussian elimination dengan partial pivoting)
 * untuk menghitung matriks homografi 3x3 (8 parameter).
 */
function solveHomography(
  src: [number, number][],
  dst: [number, number][]
): number[] {
  const A: number[][] = []
  const b: number[] = []

  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]
    const [u, v] = dst[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y])
    b.push(u)
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y])
    b.push(v)
  }

  const n = 8
  for (let i = 0; i < n; i++) {
    // Partial pivoting
    let maxRow = i
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k
    }
    ;[A[i], A[maxRow]] = [A[maxRow], A[i]]
    ;[b[i], b[maxRow]] = [b[maxRow], b[i]]

    const pivot = A[i][i] || 1e-12
    for (let k = i + 1; k < n; k++) {
      const factor = A[k][i] / pivot
      for (let j = i; j < n; j++) {
        A[k][j] -= factor * A[i][j]
      }
      b[k] -= factor * b[i]
    }
  }

  const h = new Array<number>(9).fill(1)
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i]
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * h[j]
    }
    h[i] = sum / (A[i][i] || 1e-12)
  }
  return h
}

/**
 * Lakukan perspective warp dari quad 4 sudut menjadi canvas persegi panjang rapi.
 */
export function warpPerspective(
  img: HTMLImageElement,
  quad: QuadPoints,
  maxOutputEdge = 1500
): HTMLCanvasElement {
  const sw = img.naturalWidth
  const sh = img.naturalHeight

  // Konversi titik normalisasi ke koordinat piksel gambar sumber
  const srcPts: [number, number][] = quad.map((p) => [p.x * sw, p.y * sh])
  const [tl, tr, br, bl] = srcPts

  const dist = (a: [number, number], b: [number, number]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1])

  const widthTop = dist(tl, tr)
  const widthBottom = dist(bl, br)
  const heightLeft = dist(tl, bl)
  const heightRight = dist(tr, br)

  let outW = Math.max(100, Math.round(Math.max(widthTop, widthBottom)))
  let outH = Math.max(100, Math.round(Math.max(heightLeft, heightRight)))

  // Batasi ukuran maksimum agar cepat diproses di HP & hemat kuota upload
  if (outW > maxOutputEdge || outH > maxOutputEdge) {
    const ratio = maxOutputEdge / Math.max(outW, outH)
    outW = Math.round(outW * ratio)
    outH = Math.round(outH * ratio)
  }

  // Ambil piksel sumber
  const srcCanvas = document.createElement('canvas')
  srcCanvas.width = sw
  srcCanvas.height = sh
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!
  srcCtx.drawImage(img, 0, 0)
  const srcImgData = srcCtx.getImageData(0, 0, sw, sh).data

  // Siapkan output canvas
  const outCanvas = document.createElement('canvas')
  outCanvas.width = outW
  outCanvas.height = outH
  const outCtx = outCanvas.getContext('2d')!
  const outImgData = outCtx.createImageData(outW, outH)
  const dstData = outImgData.data

  // Homografi inverse: dari titik tujuan (dx, dy) -> titik sumber (sx, sy)
  const dstPts: [number, number][] = [
    [0, 0],
    [outW - 1, 0],
    [outW - 1, outH - 1],
    [0, outH - 1],
  ]
  const H = solveHomography(dstPts, srcPts)
  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = H

  const maxX = sw - 2
  const maxY = sh - 2

  for (let y = 0; y < outH; y++) {
    const rowOut = y * outW * 4
    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + h7 * y + h8
      const sx = (h0 * x + h1 * y + h2) / denom
      const sy = (h3 * x + h4 * y + h5) / denom

      const outIdx = rowOut + x * 4

      if (sx < 0 || sy < 0 || sx > maxX || sy > maxY) {
        dstData[outIdx] = 255
        dstData[outIdx + 1] = 255
        dstData[outIdx + 2] = 255
        dstData[outIdx + 3] = 255
        continue
      }

      // Bilinear interpolation untuk hasil teks super tajam
      const x0 = sx | 0
      const y0 = sy | 0
      const fx = sx - x0
      const fy = sy - y0
      const w00 = (1 - fx) * (1 - fy)
      const w10 = fx * (1 - fy)
      const w01 = (1 - fx) * fy
      const w11 = fx * fy

      const i00 = (y0 * sw + x0) * 4
      const i10 = i00 + 4
      const i01 = i00 + sw * 4
      const i11 = i01 + 4

      dstData[outIdx] =
        srcImgData[i00] * w00 +
        srcImgData[i10] * w10 +
        srcImgData[i01] * w01 +
        srcImgData[i11] * w11
      dstData[outIdx + 1] =
        srcImgData[i00 + 1] * w00 +
        srcImgData[i10 + 1] * w10 +
        srcImgData[i01 + 1] * w01 +
        srcImgData[i11 + 1] * w11
      dstData[outIdx + 2] =
        srcImgData[i00 + 2] * w00 +
        srcImgData[i10 + 2] * w10 +
        srcImgData[i01 + 2] * w01 +
        srcImgData[i11 + 2] * w11
      dstData[outIdx + 3] = 255
    }
  }

  outCtx.putImageData(outImgData, 0, 0)
  return outCanvas
}

/**
 * Terapkan filter CamScanner pada canvas hasil warp (non-destruktif, return canvas baru)
 */
export function applyScanFilter(
  sourceCanvas: HTMLCanvasElement,
  filter: ScanFilter
): HTMLCanvasElement {
  const w = sourceCanvas.width
  const h = sourceCanvas.height
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(sourceCanvas, 0, 0)

  if (filter === 'original') return out

  const imgData = ctx.getImageData(0, 0, w, h)
  const d = imgData.data
  const total = w * h

  // Estimasi persentil putih kertas (p92) untuk auto white-balance / paper whitening
  const hist = new Uint32Array(256)
  for (let i = 0; i < d.length; i += 4) {
    const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])
    hist[l]++
  }

  let acc = 0
  let pWhite = 230
  let pBlack = 20
  for (let v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc < total * 0.03) pBlack = v
    if (acc <= total * 0.90) pWhite = v
  }
  pWhite = Math.max(pBlack + 40, pWhite)

  if (filter === 'magic') {
    // CamScanner "Magic Color": putihkan latar kertas, pertajam kontras, jaga warna stempel/foto
    const range = pWhite - pBlack
    for (let i = 0; i < d.length; i += 4) {
      let r = ((d[i] - pBlack) / range) * 255
      let g = ((d[i + 1] - pBlack) / range) * 255
      let b = ((d[i + 2] - pBlack) / range) * 255

      // Slight S-curve contrast + saturation boost
      const avg = (r + g + b) / 3
      const sat = 1.18
      r = avg + (r - avg) * sat
      g = avg + (g - avg) * sat
      b = avg + (b - avg) * sat

      // Bersihkan area terang (kertas) mendekati putih murni
      const l = 0.299 * r + 0.587 * g + 0.114 * b
      if (l > 218) {
        const push = (l - 218) / 37
        r = r + (255 - r) * push * 0.8
        g = g + (255 - g) * push * 0.8
        b = b + (255 - b) * push * 0.8
      }

      d[i] = Math.max(0, Math.min(255, r))
      d[i + 1] = Math.max(0, Math.min(255, g))
      d[i + 2] = Math.max(0, Math.min(255, b))
    }
  } else if (filter === 'grayscale') {
    // Dokumen Abu Tajam: kontras tinggi + kertas putih bersih
    const range = pWhite - pBlack
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
      let v = ((l - pBlack) / range) * 255
      // Dorong area terang jadi putih, area gelap jadi lebih tajam
      if (v > 210) v = 255
      else v = v * 0.94
      v = Math.max(0, Math.min(255, v))
      d[i] = v
      d[i + 1] = v
      d[i + 2] = v
    }
  } else if (filter === 'bw') {
    // Hitam Putih (Adaptive Threshold memakai integral image — super cepat O(N)!)
    const gray = new Uint8Array(total)
    for (let i = 0; i < total; i++) {
      const p = i * 4
      gray[i] = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2])
    }

    // Integral image (Float64 agar aman dari overflow)
    const integral = new Float64Array((w + 1) * (h + 1))
    const stride = w + 1
    for (let y = 1; y <= h; y++) {
      let rowSum = 0
      const srcRow = (y - 1) * w
      const intRow = y * stride
      const prevRow = (y - 1) * stride
      for (let x = 1; x <= w; x++) {
        rowSum += gray[srcRow + (x - 1)]
        integral[intRow + x] = integral[prevRow + x] + rowSum
      }
    }

    const radius = Math.max(12, Math.round(Math.min(w, h) * 0.025))
    const offset = 14 // toleransi bayangan kertas

    for (let y = 0; y < h; y++) {
      const y1 = Math.max(0, y - radius)
      const y2 = Math.min(h - 1, y + radius)
      for (let x = 0; x < w; x++) {
        const x1 = Math.max(0, x - radius)
        const x2 = Math.min(w - 1, x + radius)

        const count = (x2 - x1 + 1) * (y2 - y1 + 1)
        const sum =
          integral[(y2 + 1) * stride + (x2 + 1)] -
          integral[y1 * stride + (x2 + 1)] -
          integral[(y2 + 1) * stride + x1] +
          integral[y1 * stride + x1]

        const localMean = sum / count
        const px = gray[y * w + x]
        const val = px < localMean - offset ? 18 : 255
        const p = (y * w + x) * 4
        d[p] = val
        d[p + 1] = val
        d[p + 2] = val
      }
    }
  }

  ctx.putImageData(imgData, 0, 0)
  return out
}

/**
 * Konversi canvas hasil akhir menjadi File JPEG siap upload
 */
export function canvasToJpegFile(
  canvas: HTMLCanvasElement,
  fileName: string,
  quality = 0.88
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal membuat file hasil scan'))
          return
        }
        resolve(new File([blob], fileName, { type: 'image/jpeg' }))
      },
      'image/jpeg',
      quality
    )
  })
}
