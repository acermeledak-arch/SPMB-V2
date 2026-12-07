import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useSystemStore } from '@/store'
import { formatPeriodHoursLabel } from '@/lib/queueSync'
import type { Announcement, SystemSettings } from '@/types'
import {
  Megaphone, CalendarDays, Info, AlertTriangle,
  CheckCircle2, Bell, Users, ArrowLeft,
} from 'lucide-react'

const STATE_LABEL: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  pendaftaran_dibuka:   { label: 'Pendaftaran dibuka',   color: '#15803d', bg: '#f0fdf4', dot: '#16a34a' },
  pendaftaran_ditutup:  { label: 'Pendaftaran ditutup',  color: '#b45309', bg: '#fffbeb', dot: '#d97706' },
  verifikasi:           { label: 'Tahap verifikasi',     color: '#1a56db', bg: '#eff6ff', dot: '#1a56db' },
  pengumuman_kelulusan: { label: 'Pengumuman kelulusan', color: '#1e40af', bg: '#eff6ff', dot: '#1e40af' },
  daftar_ulang:         { label: 'Daftar ulang',         color: '#0369a1', bg: '#f0f9ff', dot: '#0284c7' },
  spmb_selesai:         { label: 'SPMB selesai',         color: '#475569', bg: '#f1f5f9', dot: '#64748b' },
}

const ANN_STYLE = {
  info:    { bg: '#ffffff', border: '#bfdbfe', accent: '#1a56db', icon: Info },
  warning: { bg: '#fffbeb', border: '#fde68a', accent: '#b45309', icon: AlertTriangle },
  success: { bg: '#f0fdf4', border: '#bbf7d0', accent: '#15803d', icon: CheckCircle2 },
  urgent:  { bg: '#fef2f2', border: '#fecaca', accent: '#dc2626', icon: Bell },
}

export default function InfoPage() {
  const navigate = useNavigate()
  const { state, academicYear, quota, activeJalur } = useSystemStore()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    async function load() {
      const [{ data: ann }, { data: sys }] = await Promise.all([
        supabase.from('announcements').select('*').eq('is_active', true).order('created_at', { ascending: false }),
        supabase.from('system_settings').select('*').limit(1).maybeSingle(),
      ])
      setAnnouncements((ann as Announcement[]) ?? [])
      setSettings((sys as SystemSettings) ?? null)
      setLoading(false)
    }

    load()
  }, [])

  const stateConf = STATE_LABEL[state] ?? STATE_LABEL.pendaftaran_dibuka
  const fmtDate = (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : 'Belum dijadwalkan'

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc', paddingBottom: 32 }}>
      {/* Header Institusional */}
      <header className="spmb-header" style={{ padding: '16px 16px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Kembali ke menu utama"
            style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', flexShrink: 0,
            }}
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </button>
          <div>
            <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '0.75rem', fontWeight: 500 }}>
              SMP Negeri 2 Kusan Hilir · TA {academicYear}
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.125rem', fontWeight: 600, marginTop: 2 }}>
              Informasi dan pengumuman
            </h1>
          </div>
        </div>
      </header>

      <div style={{ padding: '16px 16px 0' }}>
        {/* Status Tahapan & Kuota */}
        <section
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: 20,
            marginBottom: 16,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 8 }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a' }}>
              Status SPMB saat ini
            </h2>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 8,
                fontSize: '0.75rem',
                fontWeight: 500,
                background: stateConf.bg,
                color: stateConf.color,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: stateConf.dot }} />
              {stateConf.label}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#64748b', marginBottom: 4 }}>
                <Users size={15} strokeWidth={1.75} />
                <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>Kuota penerimaan</span>
              </div>
              <p style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                {settings?.registration_quota ?? quota} siswa
              </p>
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#64748b', marginBottom: 4 }}>
                <CalendarDays size={15} strokeWidth={1.75} />
                <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>Tahun ajaran</span>
              </div>
              <p style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                {settings?.academic_year ?? academicYear}
              </p>
            </div>
          </div>

          {/* Status Jalur Masuk */}
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f1f5f9' }}>
            <p style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#334155', marginBottom: 8 }}>
              Status jalur masuk
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {(['domisili', 'prestasi', 'afirmasi', 'mutasi'] as const).map((j) => {
                const open = state === 'pendaftaran_dibuka' && activeJalur.includes(j)
                return (
                  <div
                    key={j}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.8125rem',
                    }}
                  >
                    <span style={{ fontWeight: 500, color: '#0f172a', textTransform: 'capitalize' }}>{j}</span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 500, color: open ? '#15803d' : '#64748b' }}>
                      {open ? 'Dibuka' : 'Ditutup'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {(settings?.registration_start || settings?.verification_start || settings?.re_registration_start) && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f1f5f9', fontSize: '0.8125rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {settings.registration_start && (
                <p>
                  Pendaftaran:{' '}
                  <strong style={{ fontWeight: 600, color: '#0f172a' }}>
                    {fmtDate(settings.registration_start)} – {fmtDate(settings.registration_end)}
                  </strong>
                </p>
              )}
              {settings.verification_start && (
                <p>
                  Verifikasi berkas:{' '}
                  <strong style={{ fontWeight: 600, color: '#0f172a' }}>
                    {fmtDate(settings.verification_start)}
                    {settings.verification_end ? ` – ${fmtDate(settings.verification_end)}` : ''}
                  </strong>
                  {' · '}
                  {formatPeriodHoursLabel(settings.verification_hours)}
                </p>
              )}
              {settings.re_registration_start && (
                <p>
                  Daftar ulang:{' '}
                  <strong style={{ fontWeight: 600, color: '#0f172a' }}>
                    {fmtDate(settings.re_registration_start)}
                    {settings.re_registration_end ? ` – ${fmtDate(settings.re_registration_end)}` : ''}
                  </strong>
                  {' · '}
                  {formatPeriodHoursLabel(settings.re_registration_hours)}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Daftar Pengumuman Resmi */}
        <section>
          <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#0f172a', marginBottom: 12 }}>
            Pengumuman resmi sekolah
          </h2>

          {loading ? (
            <div className="skeleton" style={{ height: 96, borderRadius: 16 }} />
          ) : announcements.length === 0 ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 16,
                padding: '28px 20px',
                textAlign: 'center',
              }}
            >
              <Megaphone size={22} strokeWidth={1.75} color="#94a3b8" style={{ margin: '0 auto 8px' }} />
              <p style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                Belum ada pengumuman terbaru dari panitia.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {announcements.map((a) => {
                const st = ANN_STYLE[a.type] ?? ANN_STYLE.info
                const Icon = st.icon
                return (
                  <article
                    key={a.id}
                    style={{
                      background: st.bg,
                      border: `1px solid ${st.border}`,
                      borderRadius: 16,
                      padding: 16,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <Icon size={16} strokeWidth={1.75} color={st.accent} style={{ flexShrink: 0 }} />
                      <h3 style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>{a.title}</h3>
                    </div>
                    <p style={{ fontSize: '0.8125rem', color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                      {a.content}
                    </p>
                    <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 12 }}>
                      {new Date(a.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}
                    </p>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
