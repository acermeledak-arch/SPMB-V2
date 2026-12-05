import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type {
  Registration, SystemSettings, DokumenItem,
  DataDiri, KondisiKeluarga, DataOrangTua, JalurData,
} from '@/types'

function normalizeLocalPhone(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (digits.startsWith('62')) return '0' + digits.slice(2)
  if (digits.startsWith('8')) return '0' + digits
  return digits
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AdminStats {
  totalPendaftar: number
  sudahSubmit: number
  terverifikasi: number
  belumVerifikasi: number
  ditolak: number
  jalurBreakdown: {
    domisili: number
    prestasi: number
    afirmasi: number
    mutasi: number
  }
  kuotaTerisi: number
  kuotaTotal: number
}

// ─── useAdminStats ────────────────────────────────────────────────────────────

export function useAdminStats(refreshInterval = 30000) {
  const [stats, setStats] = useState<AdminStats>({
    totalPendaftar: 0,
    sudahSubmit: 0,
    terverifikasi: 0,
    belumVerifikasi: 0,
    ditolak: 0,
    jalurBreakdown: { domisili: 0, prestasi: 0, afirmasi: 0, mutasi: 0 },
    kuotaTerisi: 0,
    kuotaTotal: 160,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    try {
      const { data: regs, error: regsErr } = await supabase
        .from('registrations')
        .select('id, status, jalur_data')

      if (regsErr) throw regsErr

      const { data: sys } = await supabase
        .from('system_settings')
        .select('registration_quota')
        .limit(1)
        .maybeSingle()

      const rows = regs ?? []

      const sudahSubmit = rows.filter((r) =>
        ['submitted', 'verified', 'rejected'].includes(r.status)
      ).length
      const terverifikasi = rows.filter((r) => r.status === 'verified').length
      const ditolak = rows.filter((r) => r.status === 'rejected').length
      const belumVerifikasi = rows.filter((r) => r.status === 'submitted').length

      const jalurBreakdown = { domisili: 0, prestasi: 0, afirmasi: 0, mutasi: 0 }
      rows.forEach((r) => {
        const jalur = r.jalur_data?.jalur as keyof typeof jalurBreakdown
        if (jalur && jalur in jalurBreakdown) jalurBreakdown[jalur]++
      })

      setStats({
        totalPendaftar: rows.length,
        sudahSubmit,
        terverifikasi,
        belumVerifikasi,
        ditolak,
        jalurBreakdown,
        kuotaTerisi: sudahSubmit,
        kuotaTotal: sys?.registration_quota ?? 160,
      })
      setError(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetch()
    const timer = setInterval(fetch, refreshInterval)
    return () => clearInterval(timer)
  }, [fetch, refreshInterval])

  return { stats, loading, error, refresh: fetch }
}

// ─── useSystemSettings ────────────────────────────────────────────────────────

export function useSystemSettings() {
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from('system_settings')
        .select('*')
        .limit(1)
        .maybeSingle()
      if (err) throw err
      setSettings(data)
      setError(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat pengaturan')
    } finally {
      setLoading(false)
    }
  }, [])

  const updateSettings = useCallback(
    async (updates: Partial<SystemSettings>) => {
      if (!settings) return { error: 'Tidak ada data settings' }
      const { error: err } = await supabase
        .from('system_settings')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', settings.id)
      if (!err) await fetch()
      return { error: err?.message ?? null }
    },
    [settings, fetch]
  )

  useEffect(() => { fetch() }, [fetch])

  return { settings, loading, error, refresh: fetch, updateSettings }
}

// ─── useRegistrations ─────────────────────────────────────────────────────────

export function useRegistrations() {
  const [registrations, setRegistrations] = useState<Registration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from('registrations')
        .select(`
          *,
          dokumen (*)
        `)
        .order('created_at', { ascending: false })
      if (err) throw err
      setRegistrations((data as Registration[]) ?? [])
      setError(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data pendaftar')
    } finally {
      setLoading(false)
    }
  }, [])

  const verifyRegistration = useCallback(
    async (id: string) => {
      const { error: err } = await supabase
        .from('registrations')
        .update({
          status: 'verified',
          verified_at: new Date().toISOString(),
          verified_by: 'admin',
          rejection_reason: null,
        })
        .eq('id', id)
      if (!err) await fetch()
      return { error: err?.message ?? null }
    },
    [fetch]
  )

  const resetStatusToSubmitted = useCallback(
    async (id: string) => {
      const { error: err } = await supabase
        .from('registrations')
        .update({
          status: 'submitted',
          verified_at: null,
          verified_by: null,
          rejection_reason: null,
        })
        .eq('id', id)
      if (!err) await fetch()
      return { error: err?.message ?? null }
    },
    [fetch]
  )

  const rejectRegistration = useCallback(
    async (id: string, reason: string) => {
      const { error: err } = await supabase
        .from('registrations')
        .update({ status: 'rejected', rejection_reason: reason })
        .eq('id', id)
      if (!err) await fetch()
      return { error: err?.message ?? null }
    },
    [fetch]
  )

  const deleteRegistration = useCallback(
    async (registrationId: string) => {
      const { error: err } = await supabase
        .from('registrations')
        .delete()
        .eq('id', registrationId)
      if (!err) await fetch()
      return { error: err?.message ?? null }
    },
    [fetch]
  )

  const deleteDocument = useCallback(
    async (docId: string, fileId?: string) => {
      const { error: dbErr } = await supabase
        .from('dokumen')
        .delete()
        .eq('id', docId)

      if (dbErr) return { error: dbErr.message }

      if (fileId) {
        try {
          const { deleteFromGDrive } = await import('@/lib/gas')
          await deleteFromGDrive(fileId)
        } catch {
          // Best-effort
        }
      }

      await fetch()
      return { error: null }
    },
    [fetch]
  )

  const upsertDocument = useCallback(
    async (
      registrationId: string,
      payload: {
        type: string
        file_name: string
        file_id: string
        file_url: string
      },
      oldFileId?: string,
      options?: { skipRefresh?: boolean }
    ) => {
      const { data, error: dbErr } = await supabase
        .from('dokumen')
        .upsert(
          {
            registration_id: registrationId,
            type: payload.type,
            file_name: payload.file_name,
            file_id: payload.file_id,
            file_url: payload.file_url,
            status: 'approved',
          },
          { onConflict: 'registration_id,type' }
        )
        .select('*')
        .single()

      if (dbErr) return { data: null, error: dbErr.message }

      if (oldFileId && oldFileId !== payload.file_id) {
        try {
          const { deleteFromGDrive } = await import('@/lib/gas')
          await deleteFromGDrive(oldFileId)
        } catch {
          // Best-effort (GAS sudah mengganti file dengan prefix sama)
        }
      }

      if (!options?.skipRefresh) {
        await fetch()
      }
      return { data: data as DokumenItem, error: null }
    },
    [fetch]
  )

  const updateRegistrationData = useCallback(
    async (
      registrationId: string,
      academicYear: string,
      payload: {
        data_diri: DataDiri
        kondisi_keluarga?: KondisiKeluarga
        data_orang_tua?: DataOrangTua
        jalur_data?: JalurData
      }
    ): Promise<{ data: Registration | null; error: string | null }> => {
      const cleanNama = payload.data_diri.nama_lengkap.trim()
      const cleanNisn = payload.data_diri.nisn.replace(/\D/g, '')
      const cleanPhone = normalizeLocalPhone(payload.data_diri.no_hp)

      if (!cleanNama || !cleanNisn || !cleanPhone) {
        return { data: null, error: 'Nama lengkap, NISN, dan No. HP wajib diisi.' }
      }

      // Cek apakah NISN sudah dipakai pendaftar lain di tahun ajaran yang sama
      const { data: dupRow, error: dupErr } = await supabase
        .from('registrations')
        .select('id, registration_number')
        .eq('nisn', cleanNisn)
        .eq('academic_year', academicYear)
        .neq('id', registrationId)
        .limit(1)
        .maybeSingle()

      if (dupErr) return { data: null, error: dupErr.message }
      if (dupRow) {
        return {
          data: null,
          error: `NISN ${cleanNisn} sudah digunakan oleh pendaftar ${dupRow.registration_number ?? 'lain'}.`,
        }
      }

      const normalizedDataDiri: DataDiri = {
        ...payload.data_diri,
        nama_lengkap: cleanNama,
        nisn: cleanNisn,
        no_hp: cleanPhone,
      }

      const { data: updated, error: updErr } = await supabase
        .from('registrations')
        .update({
          nama_lengkap: cleanNama,
          nisn: cleanNisn,
          no_hp: cleanPhone,
          data_diri: normalizedDataDiri,
          kondisi_keluarga: payload.kondisi_keluarga ?? null,
          data_orang_tua: payload.data_orang_tua ?? null,
          jalur_data: payload.jalur_data ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', registrationId)
        .select('*, dokumen (*)')
        .single()

      if (updErr) return { data: null, error: updErr.message }

      // Sinkronkan nama peserta di tabel antrian jika sudah pernah digenerate (best-effort)
      try {
        await supabase
          .from('antrian')
          .update({ nama_peserta: cleanNama })
          .eq('registration_id', registrationId)
      } catch {
        // Abaikan jika belum ada di tabel antrian
      }

      await fetch()
      return { data: updated as Registration, error: null }
    },
    [fetch]
  )

  const createManualRegistration = useCallback(
    async (payload: {
      academic_year: string
      data_diri: DataDiri
      kondisi_keluarga?: KondisiKeluarga
      data_orang_tua?: DataOrangTua
      jalur_data?: JalurData
      initial_status: 'submitted' | 'verified'
    }): Promise<{ data: Registration | null; registration_number?: string; error: string | null }> => {
      const normalizedDataDiri: DataDiri = {
        ...payload.data_diri,
        nama_lengkap: payload.data_diri.nama_lengkap.trim(),
        nisn: payload.data_diri.nisn.replace(/\D/g, ''),
        no_hp: normalizeLocalPhone(payload.data_diri.no_hp),
      }

      // 1. Panggil RPC admin_create_registration (menggunakan registration_seq atomik, aman meski pendaftaran ditutup)
      let regId: string | undefined
      let regNumber: string | undefined

      const { data: rpcData, error: rpcErr } = await supabase.rpc('admin_create_registration', {
        p_academic_year: payload.academic_year,
        p_data_diri: normalizedDataDiri,
        p_kondisi_keluarga: payload.kondisi_keluarga ?? null,
        p_data_orang_tua: payload.data_orang_tua ?? null,
        p_jalur_data: payload.jalur_data ?? null,
        p_status: payload.initial_status,
      })

      if (rpcErr) {
        // Fallback ke submit_registration jika RPC admin_create_registration belum dipasang di SQL Editor
        if (rpcErr.message.includes('admin_create_registration')) {
          const { data: fbData, error: fbErr } = await supabase.rpc('submit_registration', {
            p_academic_year: payload.academic_year,
            p_data_diri: normalizedDataDiri,
            p_kondisi_keluarga: payload.kondisi_keluarga ?? null,
            p_data_orang_tua: payload.data_orang_tua ?? null,
            p_jalur_data: payload.jalur_data ?? null,
            p_dokumen: [],
          })
          if (fbErr) return { data: null, error: fbErr.message }
          const fbRes = fbData as { success?: boolean; id?: string; registration_number?: string; error?: string } | null
          if (!fbRes?.success || !fbRes.id) {
            return {
              data: null,
              error: fbRes?.error
                ? `${fbRes.error} (Pasang fungsi SQL admin_create_registration agar input manual tetap bisa saat pendaftaran ditutup.)`
                : 'Gagal menyimpan data pendaftar manual.',
            }
          }
          regId = fbRes.id
          regNumber = fbRes.registration_number

          if (payload.initial_status === 'verified') {
            await supabase
              .from('registrations')
              .update({ status: 'verified', verified_at: new Date().toISOString(), verified_by: 'admin' })
              .eq('id', regId)
          }
        } else {
          return { data: null, error: rpcErr.message }
        }
      } else {
        const res = rpcData as { success?: boolean; id?: string; registration_number?: string; error?: string } | null
        if (!res?.success || !res.id) {
          return { data: null, error: res?.error ?? 'Gagal menyimpan data pendaftar manual.' }
        }
        regId = res.id
        regNumber = res.registration_number
      }

      const { data: fullRow } = await supabase
        .from('registrations')
        .select('*, dokumen (*)')
        .eq('id', regId)
        .maybeSingle()

      await fetch()
      return {
        data: (fullRow as Registration | null) ?? null,
        registration_number: regNumber,
        error: null,
      }
    },
    [fetch]
  )

  useEffect(() => { fetch() }, [fetch])

  return {
    registrations,
    loading,
    error,
    refresh: fetch,
    verifyRegistration,
    rejectRegistration,
    resetStatusToSubmitted,
    deleteRegistration,
    deleteDocument,
    upsertDocument,
    updateRegistrationData,
    createManualRegistration,
  }
}
