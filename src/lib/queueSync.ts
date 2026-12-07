import { supabase } from '@/lib/supabase'

export const DEFAULT_WEEKDAY_HOURS = '08.00 - 12.00 WITA'
export const DEFAULT_FRIDAY_HOURS = '08.00 - 11.00 WITA'
export const DEFAULT_PERIOD_HOURS = 'Senin–Kamis 08.00 - 12.00 WITA · Jumat 08.00 - 11.00 WITA'

// Default otomatis bila tanggal selesai tidak diisi (160 siswa / 5 hari kerja: 4x34 + 24 = 160)
const FALLBACK_WEEKDAY_CAPACITY = 34
const FALLBACK_FRIDAY_CAPACITY = 24

function isStandardDefaultHours(raw?: string | null): boolean {
  const clean = (raw ?? '').trim().toLowerCase()
  if (!clean) return true
  if (clean === '08.00 - 12.00 wita' || clean === '08:00 - 12:00 wita') return true
  if (clean.includes('senin') && clean.includes('jumat')) return true
  return false
}

function parseYmdToLocalDate(raw?: string | null): Date | null {
  if (!raw) return null
  const datePart = raw.slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function formatLocalDateToYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Apakah hari kerja sekolah (Senin=1 .. Jumat=5). Sabtu (6) & Minggu (0) dilewati.
 */
export function isSchoolWorkingDay(d: Date): boolean {
  const dow = d.getDay()
  return dow >= 1 && dow <= 5
}

/**
 * Jika tanggal jatuh pada Sabtu/Minggu, geser ke hari Senin berikutnya.
 */
export function normalizeToWorkingDay(rawYmd: string): string {
  const d = parseYmdToLocalDate(rawYmd) ?? new Date()
  while (!isSchoolWorkingDay(d)) {
    d.setDate(d.getDate() + 1)
  }
  return formatLocalDateToYmd(d)
}

/**
 * Tentukan jam kedatangan otomatis berdasarkan hari pada tanggal tersebut:
 * - Senin–Kamis: 08.00 - 12.00 WITA (4 jam)
 * - Jumat: 08.00 - 11.00 WITA (3 jam)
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
  const d = parseYmdToLocalDate(dateRaw)
  if (!d) {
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
  const d = parseYmdToLocalDate(raw)
  if (!d) return raw
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function addWorkingDays(startYmd: string, workingDayOffset: number): string {
  const d = parseYmdToLocalDate(normalizeToWorkingDay(startYmd)) ?? new Date()
  let remaining = Math.max(0, workingDayOffset)
  while (remaining > 0) {
    d.setDate(d.getDate() + 1)
    if (isSchoolWorkingDay(d)) {
      remaining--
    }
  }
  return formatLocalDateToYmd(d)
}

/**
 * Kumpulkan seluruh hari kerja (Senin–Jumat) dalam rentang [startYmd, endYmd] inklusif.
 */
export function collectWorkingDays(startYmd: string, endYmd: string): Date[] {
  const start = parseYmdToLocalDate(startYmd)
  const end = parseYmdToLocalDate(endYmd)
  if (!start || !end || end.getTime() < start.getTime()) return []

  const days: Date[] = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  // Batasi maksimal 60 hari kalender agar aman dari input keliru
  let guard = 0
  while (cursor.getTime() <= end.getTime() && guard < 60) {
    if (isSchoolWorkingDay(cursor)) {
      days.push(new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()))
    }
    cursor.setDate(cursor.getDate() + 1)
    guard++
  }
  return days
}

export interface ScheduleFormulaConfig {
  startDate?: string | null
  endDate?: string | null
  /** Total target siswa (default 160 dari kuota sistem). */
  totalQuota?: number
  /** Jika > 0, pakai batas manual per hari (Senin–Kamis); Jumat otomatis 3/4-nya. Jika 0, hitung otomatis dari rentang tanggal. */
  maxPerDay?: number
  /** Jam kedatangan dari pengaturan (default: Senin–Kamis 08.00–12.00, Jumat 08.00–11.00). */
  jamKedatangan?: string | null
}

export interface DailyScheduleBucket {
  date: string
  dayOfWeek: number
  isFriday: boolean
  capacity: number
  hours: string
}

export interface SchedulePlanSummary {
  buckets: DailyScheduleBucket[]
  workingDaysCount: number
  weekdayCapacity: number
  fridayCapacity: number
  mode: 'manual' | 'auto_range' | 'auto_default'
  summaryText: string
}

/**
 * Rumus pembagian kapasitas siswa harian berdasarkan bobot jam layanan:
 * - Senin–Kamis = 4 jam (08.00 - 12.00 WITA)
 * - Jumat       = 3 jam (08.00 - 11.00 WITA)
 * - Sabtu & Minggu dilewati otomatis.
 *
 * Mode:
 * 1) Jika `maxPerDay > 0`: Senin–Kamis = maxPerDay, Jumat = round(maxPerDay * 3/4).
 * 2) Jika `maxPerDay === 0` dan `startDate` + `endDate` tersedia:
 *    Bagi `totalQuota` ke seluruh hari kerja secara proporsional berbobot jam (4 vs 3)
 *    menggunakan Largest Remainder Method agar jumlah pas = totalQuota.
 * 3) Jika `maxPerDay === 0` dan `endDate` kosong:
 *    Pakai standar ideal 5 hari kerja untuk 160 siswa (Senin–Kamis 34, Jumat 24).
 */
export function buildDailySchedulePlan(config: ScheduleFormulaConfig): SchedulePlanSummary {
  const totalQuota = Math.max(1, Math.floor(config.totalQuota || 160))
  const manualMax = config.maxPerDay && config.maxPerDay > 0 ? Math.floor(config.maxPerDay) : 0
  const startYmd = config.startDate ? normalizeToWorkingDay(config.startDate.slice(0, 10)) : null
  const endYmd = config.endDate ? config.endDate.slice(0, 10) : null

  // 1. Mode Manual Override oleh panitia
  if (manualMax > 0) {
    const fridayCap = Math.max(1, Math.round((manualMax * 3) / 4))
    const buckets: DailyScheduleBucket[] = []
    if (startYmd) {
      const workingDays = endYmd ? collectWorkingDays(startYmd, endYmd) : []
      const list = workingDays.length > 0 ? workingDays : [parseYmdToLocalDate(startYmd)!]
      for (const d of list) {
        const ymd = formatLocalDateToYmd(d)
        const isFri = d.getDay() === 5
        buckets.push({
          date: ymd,
          dayOfWeek: d.getDay(),
          isFriday: isFri,
          capacity: isFri ? fridayCap : manualMax,
          hours: resolveServiceHoursForDate(ymd, config.jamKedatangan),
        })
      }
    }
    return {
      buckets,
      workingDaysCount: buckets.length,
      weekdayCapacity: manualMax,
      fridayCapacity: fridayCap,
      mode: 'manual',
      summaryText: `Batas manual: Senin–Kamis ${manualMax} siswa/hari · Jumat ${fridayCap} siswa/hari (Sabtu–Minggu libur)`,
    }
  }

  // 2. Mode Otomatis Dinamis berdasarkan rentang [startDate .. endDate]
  if (startYmd && endYmd) {
    const workingDays = collectWorkingDays(startYmd, endYmd)
    if (workingDays.length > 0) {
      const weights = workingDays.map((d) => (d.getDay() === 5 ? 3 : 4))
      const totalWeight = weights.reduce((acc, w) => acc + w, 0)

      // Hamilton / Largest Remainder apportionment
      const rawShares = weights.map((w) => (totalQuota * w) / totalWeight)
      const capacities = rawShares.map((q) => Math.max(1, Math.floor(q)))
      let remainder = totalQuota - capacities.reduce((acc, c) => acc + c, 0)

      if (remainder > 0) {
        const ranked = rawShares
          .map((q, idx) => ({
            idx,
            frac: q - Math.floor(q),
            isFriday: workingDays[idx].getDay() === 5,
          }))
          .sort((a, b) => {
            if (Math.abs(b.frac - a.frac) > 1e-9) return b.frac - a.frac
            // Jika pecahan sama, prioritaskan Senin–Kamis dulu agar Jumat tetap lebih ringan
            if (a.isFriday !== b.isFriday) return a.isFriday ? 1 : -1
            return a.idx - b.idx
          })

        for (let r = 0; r < remainder; r++) {
          capacities[ranked[r % ranked.length].idx]++
        }
      }

      const buckets: DailyScheduleBucket[] = workingDays.map((d, idx) => {
        const ymd = formatLocalDateToYmd(d)
        return {
          date: ymd,
          dayOfWeek: d.getDay(),
          isFriday: d.getDay() === 5,
          capacity: capacities[idx],
          hours: resolveServiceHoursForDate(ymd, config.jamKedatangan),
        }
      })

      const weekdayCaps = buckets.filter((b) => !b.isFriday).map((b) => b.capacity)
      const fridayCaps = buckets.filter((b) => b.isFriday).map((b) => b.capacity)
      const weekdayCapacity = weekdayCaps.length > 0
        ? Math.max(...weekdayCaps)
        : Math.max(1, Math.ceil((totalQuota * 4) / totalWeight))
      const fridayCapacity = fridayCaps.length > 0
        ? Math.max(...fridayCaps)
        : Math.max(1, Math.round((weekdayCapacity * 3) / 4))

      const hasFriday = fridayCaps.length > 0
      const weekdayLabel =
        weekdayCaps.length > 0 && Math.min(...weekdayCaps) !== Math.max(...weekdayCaps)
          ? `${Math.min(...weekdayCaps)}–${Math.max(...weekdayCaps)}`
          : String(weekdayCapacity)

      const summaryText = hasFriday
        ? `Otomatis (${workingDays.length} hari kerja · kuota ${totalQuota}): Senin–Kamis ${weekdayLabel} siswa/hari · Jumat ${fridayCapacity} siswa`
        : `Otomatis (${workingDays.length} hari kerja · kuota ${totalQuota}): ${weekdayLabel} siswa/hari`

      return {
        buckets,
        workingDaysCount: workingDays.length,
        weekdayCapacity,
        fridayCapacity,
        mode: 'auto_range',
        summaryText,
      }
    }
  }

  // 3. Mode Otomatis Default (jika tanggal selesai belum diisi)
  const weekdayCap = FALLBACK_WEEKDAY_CAPACITY
  const fridayCap = FALLBACK_FRIDAY_CAPACITY
  const buckets: DailyScheduleBucket[] = []
  if (startYmd) {
    const d = parseYmdToLocalDate(startYmd)!
    const isFri = d.getDay() === 5
    buckets.push({
      date: startYmd,
      dayOfWeek: d.getDay(),
      isFriday: isFri,
      capacity: isFri ? fridayCap : weekdayCap,
      hours: resolveServiceHoursForDate(startYmd, config.jamKedatangan),
    })
  }
  return {
    buckets,
    workingDaysCount: buckets.length,
    weekdayCapacity: weekdayCap,
    fridayCapacity: fridayCap,
    mode: 'auto_default',
    summaryText: `Otomatis standar: Senin–Kamis ${weekdayCap} siswa/hari · Jumat ${fridayCap} siswa/hari (Sabtu–Minggu libur)`,
  }
}

/**
 * Tentukan 1 tanggal & jam kedatangan PASTI untuk peserta urutan ke-`index` (0-based).
 * Tidak pernah ambigu: setiap urutan selalu dipetakan ke 1 hari kerja spesifik.
 */
export function resolveSlotForIndex(
  index: number,
  config: ScheduleFormulaConfig
): { date: string; hours: string; dayNumber: number } | null {
  const safeIndex = Math.max(0, Math.floor(index))
  if (!config.startDate) return null

  const plan = buildDailySchedulePlan(config)
  let remaining = safeIndex

  // 1. Cek apakah masuk ke dalam bucket hari kerja yang terencana
  for (let i = 0; i < plan.buckets.length; i++) {
    const b = plan.buckets[i]
    if (remaining < b.capacity) {
      return { date: b.date, hours: b.hours, dayNumber: i + 1 }
    }
    remaining -= b.capacity
  }

  // 2. Jika melampaui tanggal selesai (atau mode manual/default), lanjut jalan ke hari kerja berikutnya
  const lastYmd =
    plan.buckets.length > 0
      ? plan.buckets[plan.buckets.length - 1].date
      : normalizeToWorkingDay(config.startDate.slice(0, 10))

  const cursor = parseYmdToLocalDate(lastYmd)!
  let dayNum = plan.buckets.length

  if (plan.buckets.length === 0) {
    // Belum ada bucket sama sekali, mulai dari cursor itu sendiri
    dayNum = 1
    while (true) {
      const cap = cursor.getDay() === 5 ? plan.fridayCapacity : plan.weekdayCapacity
      if (remaining < cap) {
        const ymd = formatLocalDateToYmd(cursor)
        return {
          date: ymd,
          hours: resolveServiceHoursForDate(ymd, config.jamKedatangan),
          dayNumber: dayNum,
        }
      }
      remaining -= cap
      cursor.setDate(cursor.getDate() + 1)
      while (!isSchoolWorkingDay(cursor)) cursor.setDate(cursor.getDate() + 1)
      dayNum++
    }
  }

  // Lanjut hari kerja setelah bucket terakhir
  while (true) {
    cursor.setDate(cursor.getDate() + 1)
    while (!isSchoolWorkingDay(cursor)) cursor.setDate(cursor.getDate() + 1)
    dayNum++
    const cap = cursor.getDay() === 5 ? plan.fridayCapacity : plan.weekdayCapacity
    if (remaining < cap) {
      const ymd = formatLocalDateToYmd(cursor)
      return {
        date: ymd,
        hours: resolveServiceHoursForDate(ymd, config.jamKedatangan),
        dayNumber: dayNum,
      }
    }
    remaining -= cap
  }
}

export interface SyncQueueOptions {
  /** Tanggal mulai (YYYY-MM-DD). Jika kosong, memakai hari kerja hari ini. */
  startDate?: string
  /** Tanggal selesai (YYYY-MM-DD). Dipakai rumus otomatis pembagian hari kerja. */
  endDate?: string
  /** Total kuota siswa (default 160). */
  totalQuota?: number
  /** Jam kedatangan opsional, mis. "08.00 - 12.00 WITA". */
  jamKedatangan?: string
  /** Jika > 0, batas manual siswa/hari (Senin–Kamis); Jumat otomatis 3/4-nya. Jika 0, rumus otomatis. */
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

export function extractRegistrationIndex(registrationNumber?: string | null): number {
  const match = /(\d+)$/.exec((registrationNumber ?? '').trim())
  const seq = match ? Number.parseInt(match[1], 10) : 1
  return Number.isNaN(seq) || seq < 1 ? 0 : seq - 1
}

/**
 * Hitung 1 tanggal & jam kedatangan PASTI berdasarkan nomor pendaftaran (SPMB-001 -> urutan 1)
 * dengan rumus pembagian harian otomatis (Senin–Kamis 4 jam, Jumat 3 jam, Sabtu–Minggu libur).
 */
export function computeSlotForRegistrationNumber(
  registrationNumber?: string | null,
  config?: ScheduleFormulaConfig
): { date: string; hours: string; dayNumber: number } | null {
  if (!config?.startDate) return null
  const idx = extractRegistrationIndex(registrationNumber)
  return resolveSlotForIndex(idx, config)
}

export function computeDateForRegistrationNumber(
  registrationNumber?: string | null,
  startDate?: string | null,
  maxPerDay = 0,
  endDate?: string | null,
  totalQuota = 160
): string | null {
  const slot = computeSlotForRegistrationNumber(registrationNumber, {
    startDate,
    endDate,
    totalQuota,
    maxPerDay,
  })
  return slot?.date ?? null
}

/**
 * Ambil pengaturan jadwal & kuota terbaru langsung dari system_settings Supabase.
 */
export async function fetchLiveQueueConfig(
  type: 'verifikasi' | 'daftar_ulang'
): Promise<ScheduleFormulaConfig> {
  const fallbackToday = normalizeToWorkingDay(new Date().toISOString().slice(0, 10))
  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select(
        'registration_quota, verification_start, verification_end, verification_hours, verification_daily_quota, re_registration_start, re_registration_end, re_registration_hours, re_registration_daily_quota'
      )
      .limit(1)
      .maybeSingle()

    if (!error && data) {
      const totalQuota = typeof data.registration_quota === 'number' && data.registration_quota > 0
        ? data.registration_quota
        : 160

      if (type === 'verifikasi') {
        return {
          startDate: (data.verification_start as string | null)?.slice(0, 10) || fallbackToday,
          endDate: (data.verification_end as string | null)?.slice(0, 10) || null,
          totalQuota,
          maxPerDay: typeof data.verification_daily_quota === 'number' ? data.verification_daily_quota : 0,
          jamKedatangan: (data.verification_hours as string | null) || null,
        }
      }

      return {
        startDate: (data.re_registration_start as string | null)?.slice(0, 10) || fallbackToday,
        endDate: (data.re_registration_end as string | null)?.slice(0, 10) || null,
        totalQuota,
        maxPerDay: typeof data.re_registration_daily_quota === 'number' ? data.re_registration_daily_quota : 0,
        jamKedatangan: (data.re_registration_hours as string | null) || null,
      }
    }
  } catch {
    // Fallback jika kolom belum lengkap
  }

  return {
    startDate: fallbackToday,
    endDate: null,
    totalQuota: 160,
    maxPerDay: 0,
    jamKedatangan: null,
  }
}

/**
 * Otomatis memasukkan 1 siswa yang baru selesai mendaftar ke Antrian Verifikasi Berkas
 * tanpa perlu klik tombol Generate di panel Admin.
 */
export async function ensureSingleVerifikasiQueue(params: {
  registrationId: string
  registrationNumber: string
  namaLengkap: string
}): Promise<{
  nomorAntrian: string
  jadwalTanggal: string | null
  jamKedatangan: string | null
  error: string | null
}> {
  const nomor = extractQueueNumberFromReg(params.registrationNumber)
  try {
    const liveCfg = await fetchLiveQueueConfig('verifikasi')
    const slot = computeSlotForRegistrationNumber(params.registrationNumber, liveCfg)
    const jadwalTanggal = slot?.date ?? normalizeToWorkingDay(new Date().toISOString().slice(0, 10))
    const jamKedatangan = slot?.hours ?? resolveServiceHoursForDate(jadwalTanggal, liveCfg.jamKedatangan)

    const { data: existing } = await supabase
      .from('antrian')
      .select('id')
      .eq('queue_type', 'verifikasi')
      .eq('registration_id', params.registrationId)
      .limit(1)
      .maybeSingle()

    if (existing?.id) {
      await supabase
        .from('antrian')
        .update({
          nomor_antrian: nomor,
          nama_peserta: params.namaLengkap,
          jadwal_tanggal: jadwalTanggal,
          jam_kedatangan: jamKedatangan,
        })
        .eq('id', existing.id)
    } else {
      const { error: insErr } = await supabase.from('antrian').insert({
        queue_type: 'verifikasi',
        daftar_ulang_id: null,
        registration_id: params.registrationId,
        nomor_antrian: nomor,
        nama_peserta: params.namaLengkap,
        jadwal_tanggal: jadwalTanggal,
        jam_kedatangan: jamKedatangan,
        status: 'menunggu',
      })
      if (insErr) {
        return { nomorAntrian: nomor, jadwalTanggal, jamKedatangan, error: insErr.message }
      }
    }

    return { nomorAntrian: nomor, jadwalTanggal, jamKedatangan, error: null }
  } catch (e: unknown) {
    return {
      nomorAntrian: nomor,
      jadwalTanggal: null,
      jamKedatangan: null,
      error: e instanceof Error ? e.message : 'Gagal membuat antrian verifikasi otomatis',
    }
  }
}

/**
 * Hapus 1 peserta dari antrian daftar ulang bila status kelulusannya dibatalkan / tidak lulus.
 */
export async function removeSingleDaftarUlangQueue(registrationId: string): Promise<void> {
  try {
    await supabase
      .from('antrian')
      .delete()
      .eq('queue_type', 'daftar_ulang')
      .eq('registration_id', registrationId)
    await supabase.from('daftar_ulang').delete().eq('registration_id', registrationId)
  } catch {
    // Abaikan jika sudah terhapus
  }
}

/**
 * Menyinkronkan nomor antrian VERIFIKASI BERKAS untuk seluruh pendaftar berstatus Menunggu ('submitted').
 * Setiap peserta otomatis mendapat 1 hari kerja & jam pasti mengikuti rumus pembagian harian.
 */
export async function syncVerifikasiQueue(options: SyncQueueOptions = {}): Promise<SyncQueueResult> {
  try {
    const liveCfg = await fetchLiveQueueConfig('verifikasi')
    const baseDate = normalizeToWorkingDay(
      options.startDate?.slice(0, 10) || liveCfg.startDate || new Date().toISOString().slice(0, 10)
    )
    const endDate = options.endDate !== undefined ? (options.endDate?.slice(0, 10) || null) : (liveCfg.endDate ?? null)
    const configuredJam = options.jamKedatangan !== undefined ? options.jamKedatangan : liveCfg.jamKedatangan
    const maxPerDay = options.maxPerDay !== undefined ? Math.max(0, options.maxPerDay) : (liveCfg.maxPerDay ?? 0)
    const totalQuota = options.totalQuota ?? liveCfg.totalQuota ?? 160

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

    const formulaCfg: ScheduleFormulaConfig = {
      startDate: baseDate,
      endDate,
      totalQuota: Math.max(totalQuota, students.length),
      maxPerDay,
      jamKedatangan: configuredJam,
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
      // Gunakan urutan nomor pendaftaran agar 100% konsisten dengan WA & Cek Status
      const regIdx = extractRegistrationIndex(s.registration_number)
      const slot = resolveSlotForIndex(regIdx, formulaCfg)
      const jadwalTanggal = slot?.date ?? baseDate
      const jamForDay = slot?.hours ?? resolveServiceHoursForDate(jadwalTanggal, configuredJam)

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
 * Menyinkronkan nomor antrian DAFTAR ULANG untuk seluruh peserta Lulus.
 * Nomor antrian mengambil kode angka nomor pendaftaran (SPMB-001 -> 001),
 * sedangkan hari & jam kedatangan dibagi otomatis memakai rumus bobot jam (Senin–Kamis vs Jumat).
 */
export async function syncLulusQueue(options: SyncQueueOptions = {}): Promise<SyncQueueResult> {
  try {
    const liveCfg = await fetchLiveQueueConfig('daftar_ulang')
    const baseDate = normalizeToWorkingDay(
      options.startDate?.slice(0, 10) || liveCfg.startDate || new Date().toISOString().slice(0, 10)
    )
    const endDate = options.endDate !== undefined ? (options.endDate?.slice(0, 10) || null) : (liveCfg.endDate ?? null)
    const configuredJam = options.jamKedatangan !== undefined ? options.jamKedatangan : liveCfg.jamKedatangan
    const maxPerDay = options.maxPerDay !== undefined ? Math.max(0, options.maxPerDay) : (liveCfg.maxPerDay ?? 0)
    const totalQuota = options.totalQuota ?? liveCfg.totalQuota ?? 160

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

    const formulaCfg: ScheduleFormulaConfig = {
      startDate: baseDate,
      endDate,
      totalQuota: Math.max(totalQuota, students.length),
      maxPerDay,
      jamKedatangan: configuredJam,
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
    ;(existingDU ?? []).forEach((d) =>
      duMap.set(d.registration_id as string, { id: d.id as string, status_kehadiran: d.status_kehadiran as string })
    )

    const antrianMap = new Map<string, { id: string; status: string }>()
    ;(existingAntrian ?? []).forEach((a) =>
      antrianMap.set(a.registration_id as string, { id: a.id as string, status: a.status as string })
    )

    let created = 0
    let updated = 0

    for (let i = 0; i < students.length; i++) {
      const s = students[i]
      const nomor = extractQueueNumberFromReg(s.registration_number, i)
      const slot = resolveSlotForIndex(i, formulaCfg)
      const jadwalTanggal = slot?.date ?? baseDate
      const jamForDay = slot?.hours ?? resolveServiceHoursForDate(jadwalTanggal, configuredJam)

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
