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
    setVerificationSchedule,
    setReRegistrationDates,
    setReRegistrationHours,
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
        setVerificationSchedule(
          (data.verification_start as string | null) ?? null,
          (data.verification_end as string | null) ?? null,
          typeof data.verification_hours === 'string' && data.verification_hours.trim()
            ? data.verification_hours.trim()
            : '08.00 - 12.00 WITA',
          typeof data.verification_daily_quota === 'number' ? data.verification_daily_quota : 0
        )
        setReRegistrationDates(
          (data.re_registration_start as string | null) ?? null,
          (data.re_registration_end as string | null) ?? null
        )
        if (typeof data.re_registration_hours === 'string' && data.re_registration_hours.trim()) {
          setReRegistrationHours(data.re_registration_hours.trim())
        }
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
  }, [
    setState,
    setAcademicYear,
    setQuota,
    setActiveJalur,
    setStudentUploadEnabled,
    setWaAutoEnabled,
    setVerificationSchedule,
    setReRegistrationDates,
    setReRegistrationHours,
  ])

  return <>{children}</>
}
