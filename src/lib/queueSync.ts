import { supabase } from '@/lib/supabase'

export const DEFAULT_WEEKDAY_HOURS = '08.00 - 12.00 WITA'
export const DEFAULT_FRIDAY_HOURS = '08.00 - 11.00 WITA'
export const DEFAULT_PERIOD_HOURS = 'Senin–Kamis 08.00 - 12.00 WITA · Jumat 08.00 - 11.00 WITA'

function isStandardDefaultHours(raw?: string | null): boolean {
  const clean = (raw ?? '').trim().toLowerCase()
  if (!clean) return true
  if (clean === '08.00 - 12.00 wita' || clean === '08:00 - 12:00 wita') return true
  if (clean.includes('senin') && clean.includes('jumat')) return true
  return false
}

/**
 * Tentukan jam kedatangan otomatis berdasarkan hari pada tanggal tersebut:
 * - Senin–Kamis (dan Sabtu): 08.00 - 12.00 WITA
 * - Jumat: 08.00 - 11.00 WITA
 * Jika panitia mengetik jam kustom di luar bawaan standar, jam kustom tetap dihormati.
 */
export function resolveServiceHoursForDate(
  dateRaw?: string | null,
  configuredHours?: string | null
): string {
  const trimmed = configuredHours?.trim() || ''
  if (!isStandardDefaultHours(trimmed)) {
    return trimmed
  }
  if (!dateRaw) {
    return DEFAULT_PERIOD_HOURS
  }
  const datePart = dateRaw.slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(dateRaw)

  if (Number.isNaN(d.getTime())) {
    return trimmed || DEFAULT_WEEKDAY_HOURS
  }
  // 5 = Jumat
  return d.getDay() === 5 ? DEFAULT_FRIDAY_HOURS : DEFAULT_WEEKDAY_HOURS
}

export function formatPeriodHoursLabel(configuredHours?: string | null): string {
  const trimmed = configuredHours?.trim() || ''
  if (!isStandardDefaultHours(trimmed)) return trimmed
  return DEFAULT_PERIOD_HOURS
}

/**
 * Format tanggal (YYYY-MM-DD atau ISO string) menjadi "Hari, DD Bulan YYYY" bahasa Indonesia.
 * Aman dari pergeseran zona waktu untuk string YYYY-MM-DD.
 */
export function formatIndonesianFullDate(raw?: string | null): string {
  if (!raw) return 'Belum ditentukan'
  const datePart = raw.slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(raw)

  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function addWorkingDays(startYmd: string, workingDayOffset: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startYmd.slice(0, 10))
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date()

  let remaining = workingDayOffset
  while (remaining > 0) {
    d.setDate(d.getDate() + 1)
    // Lewati hari Minggu (0)
    if (d.getDay() !== 0) {
      remaining--
    }
  }

  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export interface SyncQueueOptions {
  /** Tanggal mulai daftar ulang (YYYY-MM-DD). Jika kosong, memakai hari ini. */
  startDate?: string
  /** Jam kedatangan opsional, mis. "08.00 - 12.00 WITA". */
  jamKedatangan?: string
  /** Jika > 0, otomatis membagi peserta ke hari berikutnya tiap N siswa (lewati Minggu). */
  maxPerDay?: number
}

export interface SyncQueueResult {
  total: number
  created: number
  updated: number
  error: string | null
}

/**
 * Ekstrak kode angka antrian dari nomor pendaftaran:
 * "SPMB-001" -> "001", "SPMB-2027-0005" -> "005", "SPMB-1024" -> "1024".
 */
export function extractQueueNumberFromReg(
  registrationNumber?: string | null,
  fallbackIndex = 0
): string {
  const match = /(\d+)$/.exec((registrationNumber ?? '').trim())
  if (match) {
    const num = Number.parseInt(match[1], 10)
    if (!Number.isNaN(num) && num > 0) {
      return num < 1000 ? String(num).padStart(3, '0') : String(num)
    }
  }
  const fallback = fallbackIndex + 1
  return fallback < 1000 ? String(fallback).padStart(3, '0') : String(fallback)
}

/**
 * Hitung estimasi tanggal kedatangan verifikasi berdasarkan nomor pendaftaran (SPMB-001 -> urutan 1),
 * tanggal mulai verifikasi, dan kuota harian (lewati Minggu).
 */
export function computeDateForRegistrationNumber(
  registrationNumber?: string | null,
  startDate?: string | null,
  maxPerDay = 0
): string | null {
  if (!startDate) return null
  const base = startDate.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(base)) return null
  if (!maxPerDay || maxPerDay <= 0) return base

  const match = /(\d+)$/.exec((registrationNumber ?? '').trim())
  const seq = match ? Number.parseInt(match[1], 10) : 1
  const index = Number.isNaN(seq) || seq < 1 ? 0 : seq - 1
  const dayOffset = Math.floor(index / maxPerDay)
  return addWorkingDays(base, dayOffset)
}

/**
 * Membuat / menyinkronkan nomor antrian VERIFIKASI BERKAS untuk pendaftar berstatus Menunggu ('submitted').
 * Baris antrian verifikasi yang sudah ada untuk peserta yang baru saja diverifikasi tetap dijaga riwayatnya.
 * Nomor antrian otomatis mengikuti kode angka nomor pendaftaran (SPMB-001 -> 001).
 */
export async function syncVerifikasiQueue(options: SyncQueueOptions = {}): Promise<SyncQueueResult> {
  try {
    const todayYmd = new Date().toISOString().slice(0, 10)
    const baseDate = options.startDate?.slice(0, 10) || todayYmd
    const configuredJam = options.jamKedatangan?.trim() || undefined
    const maxPerDay = options.maxPerDay && options.maxPerDay > 0 ? options.maxPerDay : 0

    // 1. Ambil seluruh pendaftar berstatus Menunggu ('submitted')
    const { data: regs, error: regErr } = await supabase
      .from('registrations')
      .select('id, registration_number, nama_lengkap, data_diri, submitted_at, created_at')
      .eq('status', 'submitted')

    if (regErr) return { total: 0, created: 0, updated: 0, error: regErr.message }

    interface StudentEntry {
      registration_id: string
      registration_number: string | null
      nama: string
      sortNum: number
      sortTime: number
    }

    const students: StudentEntry[] = (regs ?? [])
      .map((reg: Record<string, unknown>) => {
        const dd = reg.data_diri as { nama_lengkap?: string } | null
        const regNumber = (reg.registration_number as string) || null
        const nama = (reg.nama_lengkap as string) || dd?.nama_lengkap || 'Peserta'
        const ts = (reg.submitted_at as string) || (reg.created_at as string) || ''
        const numMatch = /(\d+)$/.exec((regNumber ?? '').trim())
        const sortNum = numMatch ? Number.parseInt(numMatch[1], 10) : Number.MAX_SAFE_INTEGER
        return {
          registration_id: reg.id as string,
          registration_number: regNumber,
          nama,
          sortNum,
          sortTime: ts ? new Date(ts).getTime() : 0,
        }
      })
      .sort((a, b) => (a.sortNum !== b.sortNum ? a.sortNum - b.sortNum : a.sortTime - b.sortTime))

    if (students.length === 0) {
      return { total: 0, created: 0, updated: 0, error: null }
    }

    // 2. Ambil baris antrian verifikasi yang sudah ada agar status dipanggil/hadir/selesai tidak tertimpa
    const regIds = students.map((s) => s.registration_id)
    const { data: existingAntrian, error: exErr } = await supabase
      .from('antrian')
      .select('id, registration_id, status')
      .eq('queue_type', 'verifikasi')
      .in('registration_id', regIds)

    if (exErr) return { total: 0, created: 0, updated: 0, error: exErr.message }

    const antrianMap = new Map<string, { id: string; status: string }>()
    ;(existingAntrian ?? []).forEach((a) =>
      antrianMap.set(a.registration_id as string, { id: a.id as string, status: a.status as string })
    )

    let created = 0
    let updated = 0

    for (let i = 0; i < students.length; i++) {
      const s = students[i]
      const nomor = extractQueueNumberFromReg(s.registration_number, i)
      const dayOffset = maxPerDay > 0 ? Math.floor(i / maxPerDay) : 0
      const jadwalTanggal = addWorkingDays(baseDate, dayOffset)
      const jamForDay = resolveServiceHoursForDate(jadwalTanggal, configuredJam)

      const existingRow = antrianMap.get(s.registration_id)
      if (existingRow) {
        const { error: updErr } = await supabase
          .from('antrian')
          .update({
            nomor_antrian: nomor,
            nama_peserta: s.nama,
            jadwal_tanggal: jadwalTanggal,
            jam_kedatangan: jamForDay,
          })
          .eq('id', existingRow.id)
        if (updErr) return { total: students.length, created, updated, error: updErr.message }
        updated++
      } else {
        const { error: insErr } = await supabase.from('antrian').insert({
          queue_type: 'verifikasi',
          daftar_ulang_id: null,
          registration_id: s.registration_id,
          nomor_antrian: nomor,
          nama_peserta: s.nama,
          jadwal_tanggal: jadwalTanggal,
          jam_kedatangan: jamForDay,
          status: 'menunggu',
        })
        if (insErr) return { total: students.length, created, updated, error: insErr.message }
        created++
      }
    }

    return { total: students.length, created, updated, error: null }
  } catch (e: unknown) {
    return {
      total: 0,
      created: 0,
      updated: 0,
      error: e instanceof Error ? e.message : 'Gagal menyinkronkan antrian verifikasi',
    }
  }
}

/**
 * Membuat / menyinkronkan nomor antrian daftar ulang untuk seluruh peserta Lulus.
 * Nomor antrian otomatis mengambil kode angka nomor pendaftaran (SPMB-001 -> 001).
 */
export async function syncLulusQueue(options: SyncQueueOptions = {}): Promise<SyncQueueResult> {
  try {
    const todayYmd = new Date().toISOString().slice(0, 10)
    const baseDate = options.startDate?.slice(0, 10) || todayYmd
    const jam = options.jamKedatangan?.trim() || undefined
    const maxPerDay = options.maxPerDay && options.maxPerDay > 0 ? options.maxPerDay : 0

    // 1. Ambil seluruh siswa yang dinyatakan Lulus beserta nomor pendaftaran & waktu daftarnya
    const { data: kelulusanRows, error: kelErr } = await supabase
      .from('kelulusan')
      .select(`
        registration_id,
        registrations:registration_id (
          id,
          registration_number,
          nama_lengkap,
          data_diri,
          submitted_at,
          created_at
        )
      `)
      .eq('status', 'lulus')

    if (kelErr) return { total: 0, created: 0, updated: 0, error: kelErr.message }

    interface StudentEntry {
      registration_id: string
      registration_number: string | null
      nama: string
      sortNum: number
      sortTime: number
    }

    const students: StudentEntry[] = (kelulusanRows ?? [])
      .map((row: Record<string, unknown>) => {
        const rawReg = row.registrations
        const reg = (Array.isArray(rawReg) ? rawReg[0] : rawReg) as Record<string, unknown> | null
        const dd = reg?.data_diri as { nama_lengkap?: string } | null
        const regNumber = (reg?.registration_number as string) || null
        const nama = (reg?.nama_lengkap as string) || dd?.nama_lengkap || 'Peserta'
        const ts = (reg?.submitted_at as string) || (reg?.created_at as string) || ''
        const numMatch = /(\d+)$/.exec((regNumber ?? '').trim())
        const sortNum = numMatch ? Number.parseInt(numMatch[1], 10) : Number.MAX_SAFE_INTEGER
        return {
          registration_id: row.registration_id as string,
          registration_number: regNumber,
          nama,
          sortNum,
          sortTime: ts ? new Date(ts).getTime() : 0,
        }
      })
      .sort((a, b) => (a.sortNum !== b.sortNum ? a.sortNum - b.sortNum : a.sortTime - b.sortTime))

    if (students.length === 0) {
      return { total: 0, created: 0, updated: 0, error: null }
    }

    // 2. Ambil daftar_ulang & antrian daftar_ulang yang sudah ada agar status hadir/selesai tetap aman
    const regIds = students.map((s) => s.registration_id)
    const [{ data: existingDU }, { data: existingAntrian }] = await Promise.all([
      supabase.from('daftar_ulang').select('id, registration_id, status_kehadiran').in('registration_id', regIds),
      supabase
        .from('antrian')
        .select('id, registration_id, daftar_ulang_id, status')
        .eq('queue_type', 'daftar_ulang')
        .in('registration_id', regIds),
    ])

    const duMap = new Map<string, { id: string; status_kehadiran: string }>()
    ;(existingDU ?? []).forEach((d) => duMap.set(d.registration_id as string, { id: d.id as string, status_kehadiran: d.status_kehadiran as string }))

    const antrianMap = new Map<string, { id: string; status: string }>()
    ;(existingAntrian ?? []).forEach((a) => antrianMap.set(a.registration_id as string, { id: a.id as string, status: a.status as string }))

    let created = 0
    let updated = 0

    for (let i = 0; i < students.length; i++) {
      const s = students[i]
      const nomor = extractQueueNumberFromReg(s.registration_number, i)
      const dayOffset = maxPerDay > 0 ? Math.floor(i / maxPerDay) : 0
      const jadwalTanggal = addWorkingDays(baseDate, dayOffset)
      const jamForDay = resolveServiceHoursForDate(jadwalTanggal, jam)

      const existingDuRow = duMap.get(s.registration_id)

      const duPayload: Record<string, unknown> = {
        registration_id: s.registration_id,
        nomor_antrian: nomor,
        jadwal_tanggal: jadwalTanggal,
        jam_kedatangan: jamForDay,
      }
      if (!existingDuRow) duPayload.status_kehadiran = 'belum_hadir'

      const { data: savedDu, error: duErr } = await supabase
        .from('daftar_ulang')
        .upsert(duPayload, { onConflict: 'registration_id' })
        .select('id')
        .single()

      if (duErr || !savedDu) {
        return { total: students.length, created, updated, error: duErr?.message ?? 'Gagal menyimpan daftar ulang' }
      }

      const existingAntrianRow = antrianMap.get(s.registration_id)
      if (existingAntrianRow) {
        const antUpd: Record<string, unknown> = {
          daftar_ulang_id: savedDu.id,
          nomor_antrian: nomor,
          nama_peserta: s.nama,
          jadwal_tanggal: jadwalTanggal,
          jam_kedatangan: jamForDay,
        }
        const { error: antErr } = await supabase
          .from('antrian')
          .update(antUpd)
          .eq('id', existingAntrianRow.id)
        if (antErr) return { total: students.length, created, updated, error: antErr.message }
        updated++
      } else {
        const { error: antErr } = await supabase.from('antrian').insert({
          queue_type: 'daftar_ulang',
          daftar_ulang_id: savedDu.id,
          registration_id: s.registration_id,
          nomor_antrian: nomor,
          nama_peserta: s.nama,
          jadwal_tanggal: jadwalTanggal,
          jam_kedatangan: jamForDay,
          status: 'menunggu',
        })
        if (antErr) return { total: students.length, created, updated, error: antErr.message }
        created++
      }
    }

    return { total: students.length, created, updated, error: null }
  } catch (e: unknown) {
    return {
      total: 0,
      created: 0,
      updated: 0,
      error: e instanceof Error ? e.message : 'Gagal menyinkronkan antrian',
    }
  }
}
