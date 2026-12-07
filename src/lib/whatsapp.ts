import { supabase } from '@/lib/supabase'
import {
  formatIndonesianFullDate,
  extractQueueNumberFromReg,
  computeDateForRegistrationNumber,
  resolveServiceHoursForDate,
  formatPeriodHoursLabel,
} from '@/lib/queueSync'
import type { JalurPendaftaran, WaLog } from '@/types'

export const MAX_AUTO_WA_PER_STUDENT = 3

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

interface LiveScheduleSettings {
  verification_start: string | null
  verification_end: string | null
  verification_hours: string
  verification_daily_quota: number
  re_registration_start: string | null
  re_registration_end: string | null
  re_registration_hours: string
}

async function fetchLiveScheduleSettings(): Promise<LiveScheduleSettings> {
  const defaults: LiveScheduleSettings = {
    verification_start: null,
    verification_end: null,
    verification_hours: '08.00 - 12.00 WITA',
    verification_daily_quota: 0,
    re_registration_start: null,
    re_registration_end: null,
    re_registration_hours: '08.00 - 12.00 WITA',
  }
  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select(
        'verification_start, verification_end, verification_hours, verification_daily_quota, re_registration_start, re_registration_end, re_registration_hours'
      )
      .limit(1)
      .maybeSingle()
    if (!error && data) {
      return {
        verification_start: (data.verification_start as string | null) ?? null,
        verification_end: (data.verification_end as string | null) ?? null,
        verification_hours:
          typeof data.verification_hours === 'string' && data.verification_hours.trim()
            ? data.verification_hours.trim()
            : defaults.verification_hours,
        verification_daily_quota:
          typeof data.verification_daily_quota === 'number' ? data.verification_daily_quota : 0,
        re_registration_start: (data.re_registration_start as string | null) ?? null,
        re_registration_end: (data.re_registration_end as string | null) ?? null,
        re_registration_hours:
          typeof data.re_registration_hours === 'string' && data.re_registration_hours.trim()
            ? data.re_registration_hours.trim()
            : defaults.re_registration_hours,
      }
    }
  } catch {
    // Fallback ke defaults bila kolom baru belum ditambahkan di Supabase
  }
  return defaults
}

// ─── Slot 1: Pendaftaran Berhasil ─────────────────────────────────────────────

export async function sendDaftarWa(params: {
  registrationId: string
  registrationNumber: string
  namaLengkap: string
  phone: string
  jalur?: JalurPendaftaran | string
  studentUploadEnabled?: boolean
  knownWaLog?: WaLog | null
}): Promise<WaSendResult> {
  const greeting = pickGreeting(params.registrationNumber + params.namaLengkap)
  const jalurLabel = params.jalur ? (JALUR_NAMES[params.jalur] ?? params.jalur) : 'SPMB'
  const queueNo = extractQueueNumberFromReg(params.registrationNumber)
  const sched = await fetchLiveScheduleSettings()

  const assignedDate = computeDateForRegistrationNumber(
    params.registrationNumber,
    sched.verification_start,
    sched.verification_daily_quota
  )

  const verifLines: string[] = []
  verifLines.push(`• Nomor Antrian Verifikasi: *${queueNo}*`)
  const isMultiDayUnassigned =
    Boolean(sched.verification_start) &&
    Boolean(sched.verification_end) &&
    sched.verification_start!.slice(0, 10) !== sched.verification_end!.slice(0, 10) &&
    sched.verification_daily_quota <= 0

  if (assignedDate && !isMultiDayUnassigned) {
    verifLines.push(`• Hari & Tanggal Verifikasi: *${formatIndonesianFullDate(assignedDate)}*`)
  }
  if (sched.verification_start) {
    const startLabel = formatIndonesianFullDate(sched.verification_start)
    const endLabel = sched.verification_end ? formatIndonesianFullDate(sched.verification_end) : null
    const periodLabel = endLabel && endLabel !== startLabel ? `${startLabel} s.d. ${endLabel}` : startLabel
    verifLines.push(`• Periode Verifikasi: ${periodLabel}`)
  }
  const effectiveVerifHours = isMultiDayUnassigned
    ? formatPeriodHoursLabel(sched.verification_hours)
    : resolveServiceHoursForDate(assignedDate, sched.verification_hours)
  verifLines.push(`• Jam Kedatangan: *${effectiveVerifHours}*`)
  verifLines.push('• Lokasi: SMP Negeri 2 Kusan Hilir')

  const berkasNote = params.studentUploadEnabled === false
    ? '\n\nMohon hadir sesuai jadwal dengan membawa berkas fisik asli untuk diverifikasi panitia.'
    : '\n\nMohon hadir sesuai jadwal verifikasi berkas dengan membawa berkas asli.'

  const message =
    `${greeting}, pendaftaran calon peserta didik atas nama *${params.namaLengkap}* di *SMP Negeri 2 Kusan Hilir* telah tercatat.\n\n` +
    `• No. Pendaftaran: *${params.registrationNumber}*\n` +
    `• Jalur: *${jalurLabel}*\n` +
    `• Status: Menunggu verifikasi panitia\n\n` +
    `*Jadwal Verifikasi Berkas:*\n` +
    `${verifLines.join('\n')}${berkasNote}\n\n` +
    `Simpan nomor pendaftaran ini untuk memantau hasil di menu Cek Status pada website SPMB SMPN 2 Kusan Hilir.`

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
  const sched = await fetchLiveScheduleSettings()

  const effectiveDate = params.jadwalTanggal || sched.re_registration_start
  const effectiveHours = resolveServiceHoursForDate(
    effectiveDate,
    params.jamKedatangan?.trim() || sched.re_registration_hours
  )

  const jadwalLine = effectiveDate
    ? `• Hari & Tanggal: *${formatIndonesianFullDate(effectiveDate)}*\n`
    : ''
  const jamLine = effectiveHours
    ? `• Jam Kedatangan: *${effectiveHours}*\n`
    : ''

  const message =
    `${greeting}, selamat! *${params.namaLengkap}* (*${params.registrationNumber}*) dinyatakan *LULUS* seleksi SPMB SMP Negeri 2 Kusan Hilir Tahun Ajaran ${params.academicYear}.\n\n` +
    `*Jadwal Daftar Ulang:*\n` +
    `• Nomor Antrian Daftar Ulang: *${queueNo}*\n` +
    `${jadwalLine}` +
    `${jamLine}` +
    `• Lokasi: SMP Negeri 2 Kusan Hilir\n\n` +
    `Mohon hadir sesuai jadwal dengan membawa berkas asli. Informasi lengkap dapat dilihat di menu Cek Status pada website SPMB SMPN 2 Kusan Hilir.`

  return sendLockedStudentWa({
    registrationId: params.registrationId,
    phone: params.phone,
    slot: 'kelulusan',
    message,
    knownWaLog: params.knownWaLog,
  })
}

// ─── Diagnosa Konfigurasi WA (dari Admin -> Sistem) ───────────────────────────

export interface WaDiagnosis {
  settingColumnOk: boolean
  logColumnOk: boolean
  enabled: boolean | null
  apiOk: boolean
  messages: string[]
}

export async function diagnoseWaSetup(): Promise<WaDiagnosis> {
  const messages: string[] = []
  let settingColumnOk = false
  let logColumnOk = false
  let enabled: boolean | null = null
  let apiOk = false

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
    const res = await fetch('/api/send-wa', { method: 'GET' })
    const type = res.headers.get('content-type') || ''
    // GET harus dijawab 405 JSON oleh fungsi; selain itu endpoint tidak terpasang
    apiOk = type.includes('application/json')
    if (!apiOk) messages.push('Endpoint /api/send-wa tidak ditemukan (belum ter-deploy di Vercel).')
  } catch {
    messages.push('Endpoint /api/send-wa tidak dapat dijangkau.')
  }

  return { settingColumnOk, logColumnOk, enabled, apiOk, messages }
}

// ─── Uji Koneksi Fonnte (dari Admin -> Sistem) ────────────────────────────────

export async function sendTestWa(phone: string): Promise<{ ok: boolean; error?: string }> {
  const timestamp = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })
  const message =
    `Halo Panitia! Ini adalah pesan uji coba otomatis dari sistem *SPMB Online SMP Negeri 2 Kusan Hilir*.\n\n` +
    `Koneksi Fonnte aktif dan siap digunakan.\nWaktu uji: ${timestamp} WITA`
  return callSendWaApi(phone, message)
}
