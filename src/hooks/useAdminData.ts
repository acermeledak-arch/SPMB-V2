import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Registration, SystemSettings, DokumenItem } from '@/types'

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

  useEffect(() => { fetch() }, [fetch])

  return {
    registrations,
    loading,
    error,
    refresh: fetch,
    verifyRegistration,
    rejectRegistration,
    deleteRegistration,
    deleteDocument,
    upsertDocument,
  }
}
