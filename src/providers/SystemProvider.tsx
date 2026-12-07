import { useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useSystemStore } from '@/store'
import type { SystemState, JalurPendaftaran } from '@/types'

/**
 * SystemProvider — Sinkronisasi status periode, jalur aktif, & tahun ajaran SPMB
 * dari tabel system_settings Supabase secara realtime.
 */
export default function SystemProvider({ children }: { children: React.ReactNode }) {
  const {
    setState,
    setAcademicYear,
    setQuota,
    setActiveJalur,
    setStudentUploadEnabled,
    setWaAutoEnabled,
    setReRegistrationDates,
  } = useSystemStore()

  useEffect(() => {
    if (!isSupabaseConfigured) return

    async function syncSettings() {
      const { data } = await supabase
        .from('system_settings')
        .select('*')
        .limit(1)
        .maybeSingle()

      if (data) {
        if (data.state) setState(data.state as SystemState)
        if (data.academic_year) setAcademicYear(data.academic_year)
        if (typeof data.registration_quota === 'number') setQuota(data.registration_quota)
        if (Array.isArray(data.active_jalur)) {
          setActiveJalur(data.active_jalur as JalurPendaftaran[])
        }
        if (typeof data.student_upload_enabled === 'boolean') {
          setStudentUploadEnabled(data.student_upload_enabled)
        }
        if (typeof data.wa_auto_enabled === 'boolean') {
          setWaAutoEnabled(data.wa_auto_enabled)
        }
        setReRegistrationDates(
          (data.re_registration_start as string | null) ?? null,
          (data.re_registration_end as string | null) ?? null
        )
      }
    }

    syncSettings()

    const channel = supabase
      .channel('system-settings-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'system_settings' },
        () => {
          syncSettings()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [setState, setAcademicYear, setQuota, setActiveJalur, setStudentUploadEnabled, setWaAutoEnabled, setReRegistrationDates])

  return <>{children}</>
}
