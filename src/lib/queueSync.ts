import { supabase } from '@/lib/supabase'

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

function addWorkingDays(startYmd: string, workingDayOffset: number): string {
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

    // 2. Ambil daftar_ulang & antrian yang sudah ada agar status hadir/selesai tetap aman
    const regIds = students.map((s) => s.registration_id)
    const [{ data: existingDU }, { data: existingAntrian }] = await Promise.all([
      supabase.from('daftar_ulang').select('id, registration_id, status_kehadiran').in('registration_id', regIds),
      supabase.from('antrian').select('id, registration_id, daftar_ulang_id, status').in('registration_id', regIds),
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

      const existingDuRow = duMap.get(s.registration_id)

      const duPayload: Record<string, unknown> = {
        registration_id: s.registration_id,
        nomor_antrian: nomor,
        jadwal_tanggal: jadwalTanggal,
      }
      if (jam !== undefined) duPayload.jam_kedatangan = jam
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
        const { error: antErr } = await supabase
          .from('antrian')
          .update({
            daftar_ulang_id: savedDu.id,
            nomor_antrian: nomor,
            nama_peserta: s.nama,
          })
          .eq('id', existingAntrianRow.id)
        if (antErr) return { total: students.length, created, updated, error: antErr.message }
        updated++
      } else {
        const { error: antErr } = await supabase.from('antrian').insert({
          daftar_ulang_id: savedDu.id,
          registration_id: s.registration_id,
          nomor_antrian: nomor,
          nama_peserta: s.nama,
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
