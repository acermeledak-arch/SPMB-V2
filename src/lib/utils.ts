import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Format nomor HP: 08xx-xxxx-xxxx */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length <= 4) return digits
  if (digits.length <= 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`
}

/** Format NIK/NISN/KK: tambah spasi setiap 4 digit */
export function formatIdNumber(value: string): string {
  return value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim()
}

/** Generate nomor pendaftaran: SPMB-001 */
export function generateRegistrationNumber(sequence: number): string {
  const num = sequence < 1000 ? String(sequence).padStart(3, '0') : String(sequence)
  return `SPMB-${num}`
}

/** Compress gambar ke target size (default 2MB) */
export async function compressImage(
  file: File,
  maxSizeBytes: number = 2 * 1024 * 1024,
  quality: number = 0.85
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.src = url

    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      let { width, height } = img

      // Scale down jika terlalu besar
      const maxDim = 2048
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width)
          width = maxDim
        } else {
          width = Math.round((width * maxDim) / height)
          height = maxDim
        }
      }

      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, width, height)

      const tryCompress = (q: number) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Gagal kompres gambar'))
            if (blob.size <= maxSizeBytes || q <= 0.3) {
              resolve(blob)
            } else {
              tryCompress(q - 0.1)
            }
          },
          'image/jpeg',
          q
        )
      }

      tryCompress(quality)
    }

    img.onerror = () => reject(new Error('Gagal memuat gambar'))
  })
}
