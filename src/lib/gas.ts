/**
 * gas.ts — Helper untuk upload file ke Google Drive via Google Apps Script
 *
 * Struktur folder di Drive:
 *   📁 Siswa Baru/
 *     └── 📁 2027-2028/
 *           └── 📁 [Nama Peserta] - [NISN]/
 *                 └── NamaPeserta_jenis_dokumen.jpg
 */

import type { DokumenType } from '@/types'

export interface GASUploadResult {
  fileId:   string
  fileUrl:  string
  fileName: string
}

export interface GASFolderContext {
  nisn?: string
  academicYear?: string
}

const GAS_URL = import.meta.env.VITE_GAS_UPLOAD_URL as string | undefined

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      resolve(result.split(',')[1])
    }
    reader.onerror = () => reject(new Error('Gagal membaca file'))
    reader.readAsDataURL(blob)
  })
}

function mimeToExt(mimeType: string): string {
  const map: Record<string, string> = {
    'image/jpeg':      'jpg',
    'image/jpg':       'jpg',
    'image/png':       'png',
    'image/webp':      'webp',
    'application/pdf': 'pdf',
  }
  return map[mimeType] ?? 'jpg'
}

/**
 * Upload file ke Google Drive via GAS
 */
export async function uploadToGDrive(
  blob: Blob,
  mimeType: string,
  dokumenType: DokumenType,
  namaLengkap: string,
  ctx?: GASFolderContext
): Promise<GASUploadResult> {
  if (!GAS_URL) {
    throw new Error('VITE_GAS_UPLOAD_URL belum diisi di .env.local')
  }

  const base64 = await toBase64(blob)
  const ext = mimeToExt(mimeType)

  const payload = {
    base64,
    mimeType,
    ext,
    dokumenType,
    namaLengkap,
    nisn: ctx?.nisn ?? '',
    academicYear: ctx?.academicYear ?? '',
  }

  const res = await fetch(GAS_URL, {
    method: 'POST',
    redirect: 'follow',
    body: new Blob([JSON.stringify(payload)], { type: 'text/plain' }),
  })

  if (!res.ok) {
    throw new Error(`Upload gagal: HTTP ${res.status}`)
  }

  const json = (await res.json()) as {
    ok: boolean
    fileId?: string
    fileUrl?: string
    fileName?: string
    error?: string
  }

  if (!json.ok) {
    throw new Error(json.error ?? 'Upload gagal')
  }

  return {
    fileId: json.fileId!,
    fileUrl: json.fileUrl!,
    fileName: json.fileName!,
  }
}

/**
 * Hapus 1 file dari Google Drive via GAS
 */
export async function deleteFromGDrive(fileId: string): Promise<void> {
  if (!GAS_URL) return

  const res = await fetch(GAS_URL, {
    method: 'POST',
    redirect: 'follow',
    body: new Blob([JSON.stringify({ action: 'delete', fileId })], { type: 'text/plain' }),
  })

  if (!res.ok) throw new Error(`Delete GDrive gagal: HTTP ${res.status}`)

  const json = (await res.json()) as { ok: boolean; error?: string }
  if (!json.ok) throw new Error(json.error ?? 'Delete GDrive gagal')
}

/**
 * Hapus seluruh folder siswa dari Google Drive via GAS
 * Menghapus folder `Siswa Baru/[academicYear]/[namaLengkap] - [nisn]/`
 */
export async function deleteStudentFolder(
  namaLengkap: string,
  ctx?: GASFolderContext
): Promise<void> {
  if (!GAS_URL || !namaLengkap) return

  try {
    const res = await fetch(GAS_URL, {
      method: 'POST',
      redirect: 'follow',
      body: new Blob(
        [
          JSON.stringify({
            action: 'deleteFolder',
            namaLengkap,
            nisn: ctx?.nisn ?? '',
            academicYear: ctx?.academicYear ?? '',
          }),
        ],
        { type: 'text/plain' }
      ),
    })
    if (!res.ok) return
    const json = (await res.json()) as { ok: boolean; error?: string }
    if (!json.ok) console.warn('[GAS deleteFolder]', json.error)
  } catch {
    // best-effort — jangan block alur hapus data
  }
}
