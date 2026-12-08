import { supabase } from '@/lib/supabase'
import {
  formatIndonesianFullDate,
  extractQueueNumberFromReg,
  computeSlotForRegistrationNumber,
  fetchLiveQueueConfig,
  resolveServiceHoursForDate,
} from '@/lib/queueSync'
import type { JalurPendaftaran, WaLog } from '@/types'

export const MAX_AUTO_WA_PER_STUDENT = 3

/**
 * Slot 2 (WA Berkas Terverifikasi) sengaja dinonaktifkan tanpa dihapus,
 * sehingga saat ini hanya Slot 1 (Daftar) & Slot 3 (Kelulusan) yang aktif.
 * Ubah ke `true` kapan saja jika ingin mengaktifkan kembali Slot 2.
 */
export const WA_SLOT_VERIFIKASI_ENABLED = false

export type WaSlot = 'daftar' | 'verifikasi' | 'kelulusan'

export interface WaSendResult {
  ok: boolean
  skipped?: boolean
  reason?: string
  waLog?: WaLog
}

const JALUR_NAMES: Record<string, string> = {
  domisili: 'Domisili',
  prestasi: 'Prestasi',
  afirmasi: 'Afirmasi',
  mutasi: 'Mutasi',
}

const GREETINGS = [
  'Assalamu\'alaikum Bapak/Ibu',
  'Yth. Orang Tua/Wali dari ananda',
  'Halo Bapak/Ibu Orang Tua/Wali',
]

function pickGreeting(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return GREETINGS[hash % GREETINGS.length]
}

export function normalizeWaLog(raw?: WaLog | null): Required<WaLog> {
  const daftar = raw?.daftar_sent_at ?? null
  const verifikasi = raw?.verifikasi_sent_at ?? null
  const kelulusan = raw?.kelulusan_sent_at ?? null
  const slotCount = [daftar, verifikasi, kelulusan].filter(Boolean).length
  const storedCount = typeof raw?.count === 'number' && Number.isFinite(raw.count) ? raw.count : 0
  return {
    count: Math.max(storedCount, slotCount),
    daftar_sent_at: daftar,
    verifikasi_sent_at: verifikasi,
    kelulusan_sent_at: kelulusan,
  }
}

export function canSendSlot(rawLog: WaLog | null | undefined, slot: WaSlot): { allowed: boolean; reason?: string } {
  const log = normalizeWaLog(rawLog)
  if (log.count >= MAX_AUTO_WA_PER_STUDENT) {
    return { allowed: false, reason: `Sudah mencapai batas maksimal ${MAX_AUTO_WA_PER_STUDENT} pesan WA otomatis.` }
  }
  if (slot === 'daftar' && log.daftar_sent_at) {
    return { allowed: false, reason: 'Pesan konfirmasi pendaftaran sudah pernah dikirim.' }
  }
  if (slot === 'verifikasi' && log.verifikasi_sent_at) {
    return { allowed: false, reason: 'Pesan hasil verifikasi sudah pernah dikirim.' }
  }
  if (slot === 'kelulusan' && log.kelulusan_sent_at) {
    return { allowed: false, reason: 'Pesan kelulusan & antrian sudah pernah dikirim.' }
  }
  return { allowed: true }
}

async function callSendWaApi(phone: string, message: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/send-wa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, message }),
    })

    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        error: 'Endpoint /api/send-wa hanya aktif di server Vercel (tidak aktif pada Vite dev lokal).',
      }
    }

    const data = (await res.json()) as { ok?: boolean; error?: string }
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `Gagal mengirim WA (HTTP ${res.status}).` }
    }
    return { ok: true }
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal terhubung ke layanan WhatsApp.',
    }
  }
}

/**
 * Cek langsung ke tabel system_settings apakah fitur WA otomatis sedang aktif,
 * agar tidak pernah tertahan cache localStorage di perangkat siswa/admin.
 */
export async function isWaAutoEnabledLive(fallback = false): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select('wa_auto_enabled')
      .limit(1)
      .maybeSingle()
    if (!error && data && typeof data.wa_auto_enabled === 'boolean') {
      return data.wa_auto_enabled
    }
  } catch {
    // Fallback ke store lokal bila gagal query
  }
  return fallback
}

/**
 * Mengirim pesan WA otomatis ke 1 siswa untuk slot tertentu ('daftar' | 'verifikasi' | 'kelulusan')
 * dengan kunci keras maks. 3 pesan per siswa & anti-dobel di kolom registrations.wa_log.
 */
async function sendLockedStudentWa(params: {
  registrationId: string
  phone: string
  slot: WaSlot
  message: string
  knownWaLog?: WaLog | null
}): Promise<WaSendResult> {
  if (!params.phone.trim()) {
    return { ok: false, skipped: true, reason: 'Nomor HP pendaftar kosong.' }
  }

  // Ambil wa_log terbaru dari DB agar benar-benar anti-dobel lintas tab/perangkat
  let currentLog: WaLog | null | undefined = params.knownWaLog
  try {
    const { data: row, error: selErr } = await supabase
      .from('registrations')
      .select('wa_log')
      .eq('id', params.registrationId)
      .maybeSingle()

    if (!selErr && row && typeof row.wa_log === 'object') {
      currentLog = row.wa_log as WaLog | null
    }
  } catch {
    // Tetap lanjut memakai knownWaLog jika kolom wa_log belum tersedia
  }

  const check = canSendSlot(currentLog, params.slot)
  if (!check.allowed) {
    return { ok: false, skipped: true, reason: check.reason, waLog: normalizeWaLog(currentLog) }
  }

  const sendRes = await callSendWaApi(params.phone, params.message)
  if (!sendRes.ok) {
    console.warn(`[WA ${params.slot}] Gagal mengirim ke ${params.phone}:`, sendRes.error)
    return { ok: false, reason: sendRes.error }
  }

  const nowIso = new Date().toISOString()
  const prev = normalizeWaLog(currentLog)
  const nextLog: Required<WaLog> = {
    ...prev,
    count: prev.count + 1,
    daftar_sent_at: params.slot === 'daftar' ? nowIso : prev.daftar_sent_at,
    verifikasi_sent_at: params.slot === 'verifikasi' ? nowIso : prev.verifikasi_sent_at,
    kelulusan_sent_at: params.slot === 'kelulusan' ? nowIso : prev.kelulusan_sent_at,
  }

  try {
    await supabase
      .from('registrations')
      .update({ wa_log: nextLog })
      .eq('id', params.registrationId)
  } catch {
    // Pesan WA sudah terkirim; abaikan jika update wa_log gagal
  }

  return { ok: true, waLog: nextLog }
}

// ─── Slot 1: Pendaftaran Berhasil ─────────────────────────────────────────────

export async function sendDaftarWa(params: {
  registrationId: string
  registrationNumber: string
  namaLengkap: string
  phone: string
  jalur?: JalurPendaftaran | string
  studentUploadEnabled?: boolean
  jadwalTanggal?: string | null
  jamKedatangan?: string | null
  knownWaLog?: WaLog | null
}): Promise<WaSendResult> {
  const greeting = pickGreeting(params.registrationNumber + params.namaLengkap)
  const jalurLabel = params.jalur ? (JALUR_NAMES[params.jalur] ?? params.jalur) : 'SPMB'
  const queueNo = extractQueueNumberFromReg(params.registrationNumber)

  const liveCfg = await fetchLiveQueueConfig('verifikasi')
  const computedSlot = computeSlotForRegistrationNumber(params.registrationNumber, liveCfg)
  const assignedDate = params.jadwalTanggal || computedSlot?.date || null
  const assignedHours =
    params.jamKedatangan?.trim() ||
    computedSlot?.hours ||
    resolveServiceHoursForDate(assignedDate, liveCfg.jamKedatangan)

  const verifLines: string[] = [`• Nomor Antrian Verifikasi: *${queueNo}*`]
  if (assignedDate) {
    verifLines.push(`• Hari & Tanggal: *${formatIndonesianFullDate(assignedDate)}*`)
  }
  if (assignedHours) {
    verifLines.push(`• Jam Kedatangan: *${assignedHours}*`)
  }
  verifLines.push('• Lokasi: SMP Negeri 2 Kusan Hilir')

  const berkasNote = params.studentUploadEnabled === false
    ? '\n\nMohon hadir tepat sesuai hari dan jam yang telah ditentukan dengan membawa berkas fisik asli untuk diverifikasi panitia.'
    : '\n\nMohon hadir tepat sesuai hari dan jam yang telah ditentukan dengan membawa berkas asli agar tidak terjadi penumpukan.'

  const message =
    `${greeting}, pendaftaran calon peserta didik atas nama *${params.namaLengkap}* di *SMP Negeri 2 Kusan Hilir* telah tercatat.\n\n` +
    `• No. Pendaftaran: *${params.registrationNumber}*\n` +
    `• Jalur: *${jalurLabel}*\n` +
    `• Status: Menunggu Verifikasi Berkas di Sekolah\n\n` +
    `*Jadwal Verifikasi Berkas Anda:*\n` +
    `${verifLines.join('\n')}${berkasNote}\n\n` +
    `Simpan nomor pendaftaran ini untuk memantau hasil di menu Cek Status pada website SPMB SMPN 2 Kusan Hilir.\n\n` +
    `Mohon simpan nomor ini sebagai *Panitia SPMB SMPN 2 Kusan Hilir* dan balas *OK* apabila jadwal sudah diterima.`

  return sendLockedStudentWa({
    registrationId: params.registrationId,
    phone: params.phone,
    slot: 'daftar',
    message,
    knownWaLog: params.knownWaLog,
  })
}

// ─── Slot 2: Berkas Terverifikasi (Hanya Verified; Ditolak dihubungi pribadi) ─

export async function sendVerifikasiWa(params: {
  registrationId: string
  registrationNumber: string
  namaLengkap: string
  phone: string
  knownWaLog?: WaLog | null
}): Promise<WaSendResult> {
  if (!WA_SLOT_VERIFIKASI_ENABLED) {
    return { ok: false, skipped: true, reason: 'Slot WA verifikasi sedang dinonaktifkan.' }
  }
  const greeting = pickGreeting(params.namaLengkap + params.registrationNumber)
  const message =
    `${greeting}, berkas pendaftaran atas nama *${params.namaLengkap}* (*${params.registrationNumber}*) telah *diverifikasi dan disetujui* oleh panitia SPMB SMP Negeri 2 Kusan Hilir.\n\n` +
    `Silakan pantau pengumuman kelulusan secara berkala di menu Cek Status pada website SPMB SMPN 2 Kusan Hilir.`

  return sendLockedStudentWa({
    registrationId: params.registrationId,
    phone: params.phone,
    slot: 'verifikasi',
    message,
    knownWaLog: params.knownWaLog,
  })
}

// ─── Slot 3: Kelulusan & Jadwal Daftar Ulang (Khusus Siswa Lulus) ─────────────

export async function sendKelulusanWa(params: {
  registrationId: string
  registrationNumber: string
  namaLengkap: string
  phone: string
  academicYear: string
  nomorAntrian?: string | null
  jadwalTanggal?: string | null
  jamKedatangan?: string | null
  knownWaLog?: WaLog | null
}): Promise<WaSendResult> {
  const greeting = pickGreeting(params.registrationId + params.namaLengkap)
  const queueNo = params.nomorAntrian || extractQueueNumberFromReg(params.registrationNumber)
  const liveCfg = await fetchLiveQueueConfig('daftar_ulang')
  const computedSlot = computeSlotForRegistrationNumber(params.registrationNumber, liveCfg)

  const effectiveDate = params.jadwalTanggal || computedSlot?.date || liveCfg.startDate || null
  const effectiveHours = resolveServiceHoursForDate(
    effectiveDate,
    params.jamKedatangan?.trim() || computedSlot?.hours || liveCfg.jamKedatangan
  )

  const jadwalLine = effectiveDate
    ? `• Hari & Tanggal: *${formatIndonesianFullDate(effectiveDate)}*\n`
    : ''
  const jamLine = effectiveHours
    ? `• Jam Kedatangan: *${effectiveHours}*\n`
    : ''

  const message =
    `${greeting}, selamat! *${params.namaLengkap}* (*${params.registrationNumber}*) dinyatakan *LULUS* seleksi SPMB SMP Negeri 2 Kusan Hilir Tahun Ajaran ${params.academicYear}.\n\n` +
    `*Jadwal Daftar Ulang Anda:*\n` +
    `• Nomor Antrian Daftar Ulang: *${queueNo}*\n` +
    `${jadwalLine}` +
    `${jamLine}` +
    `• Lokasi: SMP Negeri 2 Kusan Hilir\n\n` +
    `Mohon hadir tepat sesuai hari dan jam yang telah ditentukan dengan membawa berkas asli agar tidak terjadi penumpukan. Informasi lengkap dapat dilihat di menu Cek Status pada website SPMB SMPN 2 Kusan Hilir.`

  return sendLockedStudentWa({
    registrationId: params.registrationId,
    phone: params.phone,
    slot: 'kelulusan',
    message,
    knownWaLog: params.knownWaLog,
  })
}

// ─── Cek Status Koneksi Perangkat WA Business di Fonnte ──────────────────────

export interface FonnteDeviceStatus {
  ok: boolean
  connected: boolean
  deviceStatus: string
  device: string
  name: string
  quota: string
  packageName: string
  expired: string
  error?: string
  unavailableLocal?: boolean
}

export async function checkFonnteDeviceStatus(): Promise<FonnteDeviceStatus> {
  const empty: FonnteDeviceStatus = {
    ok: false,
    connected: false,
    deviceStatus: 'unknown',
    device: '',
    name: '',
    quota: '',
    packageName: '',
    expired: '',
  }
  try {
    const res = await fetch('/api/send-wa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'device' }),
    })
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return {
        ...empty,
        unavailableLocal: true,
        error: 'Deteksi perangkat Fonnte hanya aktif saat aplikasi berjalan di Vercel.',
      }
    }
    const data = (await res.json()) as Partial<FonnteDeviceStatus> & { error?: string }
    return {
      ok: Boolean(data.ok),
      connected: Boolean(data.connected),
      deviceStatus: data.deviceStatus || 'unknown',
      device: data.device || '',
      name: data.name || '',
      quota: data.quota || '',
      packageName: data.packageName || '',
      expired: data.expired || '',
      error: data.error,
    }
  } catch (err: unknown) {
    return {
      ...empty,
      error: err instanceof Error ? err.message : 'Gagal menghubungi endpoint pengecekan Fonnte.',
    }
  }
}

// ─── Diagnosa Konfigurasi WA (dari Admin -> Sistem) ───────────────────────────

export interface WaDiagnosis {
  settingColumnOk: boolean
  logColumnOk: boolean
  enabled: boolean | null
  apiOk: boolean
  deviceConnected: boolean | null
  deviceInfo: FonnteDeviceStatus | null
  messages: string[]
}

export async function diagnoseWaSetup(): Promise<WaDiagnosis> {
  const messages: string[] = []
  let settingColumnOk = false
  let logColumnOk = false
  let enabled: boolean | null = null
  let apiOk = false
  let deviceConnected: boolean | null = null
  let deviceInfo: FonnteDeviceStatus | null = null

  const s = await supabase.from('system_settings').select('wa_auto_enabled').limit(1).maybeSingle()
  if (s.error) {
    messages.push(`Kolom system_settings.wa_auto_enabled belum ada: ${s.error.message}`)
  } else {
    settingColumnOk = true
    enabled = typeof s.data?.wa_auto_enabled === 'boolean' ? s.data.wa_auto_enabled : null
  }

  const r = await supabase.from('registrations').select('wa_log').limit(1)
  if (r.error) {
    messages.push(`Kolom registrations.wa_log belum ada: ${r.error.message}`)
  } else {
    logColumnOk = true
  }

  try {
    const dev = await checkFonnteDeviceStatus()
    if (dev.unavailableLocal) {
      apiOk = false
      messages.push('Endpoint /api/send-wa tidak ditemukan (belum ter-deploy di Vercel).')
    } else {
      apiOk = true
      deviceInfo = dev
      if (dev.ok) {
        deviceConnected = dev.connected
        if (!dev.connected) {
          messages.push('Perangkat WA Business di Fonnte sedang terputus/logout. Silakan scan ulang QR di dashboard Fonnte.')
        }
      } else {
        deviceConnected = false
        if (dev.error) messages.push(dev.error)
      }
    }
  } catch {
    messages.push('Endpoint /api/send-wa tidak dapat dijangkau.')
  }

  return { settingColumnOk, logColumnOk, enabled, apiOk, deviceConnected, deviceInfo, messages }
}

// ─── Uji Koneksi Fonnte (dari Admin -> Sistem) ────────────────────────────────

export async function sendTestWa(phone: string): Promise<{ ok: boolean; error?: string }> {
  const timestamp = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })
  const message =
    `Halo Panitia! Ini adalah pesan uji coba otomatis dari sistem *SPMB Online SMP Negeri 2 Kusan Hilir*.\n\n` +
    `Koneksi Fonnte aktif dan siap digunakan.\nWaktu uji: ${timestamp} WITA`
  return callSendWaApi(phone, message)
}
