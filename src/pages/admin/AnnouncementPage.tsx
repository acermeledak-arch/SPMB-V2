import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Megaphone, Plus, Trash2, ToggleLeft, ToggleRight,
  CheckCircle, XCircle, AlertCircle, RefreshCw, X,
  Trophy, Users, Info, AlertTriangle, Bell
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Announcement } from '@/types'

// ─── Types ────────────────────────────────────────────────────────────────────

type AnnouncementType = 'info' | 'warning' | 'success' | 'urgent'
type Tab = 'pengumuman' | 'kelulusan'

interface KelulusanRow {
  id: string
  registration_id: string
  status: 'lulus' | 'tidak_lulus' | 'belum_diumumkan'
  nama: string
  jalur: string
  reg_number: string
}

const TYPE_CONFIG: Record<AnnouncementType, { label: string; color: string; bg: string; border: string; icon: typeof Info }> = {
  info:    { label: 'Informasi',  color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd', icon: Info },
  warning: { label: 'Peringatan', color: '#b45309', bg: '#fffbeb', border: '#fde68a', icon: AlertCircle },
  success: { label: 'Selesai',    color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0', icon: CheckCircle },
  urgent:  { label: 'Penting',    color: '#dc2626', bg: '#fef2f2', border: '#fecaca', icon: AlertTriangle },
}

function Toast({ msg, type, onClose }: { msg: string; type: 'success' | 'error'; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        bottom: 84,
        left: '50%',
        transform: 'translateX(-50%)',
        background: type === 'success' ? '#15803d' : '#dc2626',
        color: '#ffffff',
        borderRadius: 10,
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.18)',
        zIndex: 999,
        fontSize: '0.8125rem',
        fontWeight: 500,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
      onClick={onClose}
    >
      {type === 'success' ? <CheckCircle size={15} strokeWidth={1.75} /> : <AlertCircle size={15} strokeWidth={1.75} />}
      {msg}
    </motion.div>
  )
}

// ─── Add Announcement Modal ───────────────────────────────────────────────────

function AddModal({ onClose, onSave }: { onClose: () => void; onSave: () => void }) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [type, setType] = useState<AnnouncementType>('info')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) return
    setSaving(true)
    await supabase.from('announcements').insert({
      title: title.trim(),
      content: content.trim(),
      type,
      is_active: true,
      created_by: 'admin',
    })
    setSaving(false)
    onSave()
    onClose()
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.5)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        style={{
          background: '#ffffff',
          borderRadius: '16px 16px 0 0',
          width: '100%',
          maxWidth: 520,
          padding: '12px 20px 28px',
          maxHeight: '90dvh',
          overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          <div style={{ width: 36, height: 4, background: '#cbd5e1', borderRadius: 999 }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>Buat pengumuman</h2>
          <button
            onClick={onClose}
            aria-label="Tutup modal"
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} strokeWidth={1.75} style={{ color: '#475569' }} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
              Judul pengumuman
            </label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tulis judul pengumuman..." />
          </div>
          <div>
            <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
              Isi pengumuman
            </label>
            <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={4} placeholder="Tulis informasi yang akan ditampilkan..." style={{ resize: 'none' }} />
          </div>
          <div>
            <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 8 }}>
              Kategori
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {(Object.entries(TYPE_CONFIG) as [AnnouncementType, typeof TYPE_CONFIG[AnnouncementType]][]).map(([k, v]) => {
                const selected = type === k
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setType(k)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: `1px solid ${selected ? v.color : '#e2e8f0'}`,
                      background: selected ? v.bg : '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                    }}
                  >
                    <v.icon size={15} strokeWidth={1.75} style={{ color: v.color }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: selected ? v.color : '#475569' }}>
                      {v.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: '12px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.875rem',
                cursor: 'pointer',
              }}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !title.trim() || !content.trim()}
              style={{
                flex: 2,
                padding: '12px',
                borderRadius: 10,
                border: 'none',
                background: '#1a56db',
                fontWeight: 600,
                fontSize: '0.875rem',
                color: '#ffffff',
                cursor: title.trim() && content.trim() ? 'pointer' : 'not-allowed',
                opacity: title.trim() && content.trim() ? 1 : 0.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {saving
                ? <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                : <Bell size={15} strokeWidth={1.75} />}
              Publikasikan
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function AnnouncementPage() {
  const [tab, setTab] = useState<Tab>('pengumuman')
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [kelulusan, setKelulusan] = useState<KelulusanRow[]>([])
  const [loading, setLoading] = useState(true)
  const [savingRegId, setSavingRegId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.from('announcements').select('*').order('created_at', { ascending: false })
    if (error) {
      showToast('Gagal memuat pengumuman: ' + error.message, 'error')
    }
    setAnnouncements((data as Announcement[]) ?? [])
    setLoading(false)
  }, [])

  const fetchKelulusan = useCallback(async () => {
    setLoading(true)
    const { data: regs, error } = await supabase
      .from('registrations')
      .select('id, registration_number, data_diri, jalur_data, kelulusan(*)')
      .eq('status', 'verified')
      .order('created_at', { ascending: true })

    if (error) {
      showToast('Gagal memuat data kelulusan: ' + error.message, 'error')
    }

    const rows: KelulusanRow[] = (regs ?? []).map((r: Record<string, unknown>) => {
      const rawK = r.kelulusan
      const k = (Array.isArray(rawK) ? rawK[0] : rawK) as { id?: string; status?: KelulusanRow['status'] } | null
      const dd = r.data_diri as { nama_lengkap?: string } | null
      const jd = r.jalur_data as { jalur?: string } | null
      return {
        id: k?.id ?? '',
        registration_id: r.id as string,
        status: k?.status ?? 'belum_diumumkan',
        nama: dd?.nama_lengkap ?? '—',
        jalur: jd?.jalur ?? '—',
        reg_number: (r.registration_number as string) ?? '—',
      }
    })
    setKelulusan(rows)
    setLoading(false)
  }, [])

  useEffect(() => { fetchAnnouncements() }, [fetchAnnouncements])
  useEffect(() => { if (tab === 'kelulusan') fetchKelulusan() }, [tab, fetchKelulusan])

  const toggleActive = async (ann: Announcement) => {
    const { error } = await supabase.from('announcements').update({ is_active: !ann.is_active }).eq('id', ann.id)
    if (error) {
      showToast('Gagal mengubah status pengumuman: ' + error.message, 'error')
      return
    }
    fetchAnnouncements()
  }

  const deleteAnn = async (id: string) => {
    const { error } = await supabase.from('announcements').delete().eq('id', id)
    if (error) {
      showToast('Gagal menghapus pengumuman: ' + error.message, 'error')
      return
    }
    showToast('Pengumuman dihapus', 'success')
    fetchAnnouncements()
  }

  const setKelulusanStatus = async (row: KelulusanRow, targetStatus: 'lulus' | 'tidak_lulus') => {
    const nextStatus: KelulusanRow['status'] = row.status === targetStatus ? 'belum_diumumkan' : targetStatus
    setSavingRegId(row.registration_id)

    const { data, error } = await supabase
      .from('kelulusan')
      .upsert(
        { registration_id: row.registration_id, status: nextStatus },
        { onConflict: 'registration_id' }
      )
      .select('id, status')
      .single()

    setSavingRegId(null)

    if (error) {
      showToast('Gagal menyimpan kelulusan: ' + error.message, 'error')
      return
    }

    setKelulusan((prev) =>
      prev.map((item) =>
        item.registration_id === row.registration_id
          ? {
              ...item,
              id: (data?.id as string | undefined) ?? item.id,
              status: (data?.status as KelulusanRow['status'] | undefined) ?? nextStatus,
            }
          : item
      )
    )

    showToast(
      nextStatus === 'lulus'
        ? `${row.nama} ditetapkan Lulus`
        : nextStatus === 'tidak_lulus'
          ? `${row.nama} ditetapkan Tidak lulus`
          : `Status kelulusan ${row.nama} direset`,
      'success'
    )
  }

  const lulusCount = kelulusan.filter((k) => k.status === 'lulus').length
  const tidakLulusCount = kelulusan.filter((k) => k.status === 'tidak_lulus').length

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc' }}>
      {/* Institutional Header */}
      <header className="spmb-header">
        <div
          style={{
            maxWidth: 760,
            margin: '0 auto',
            padding: '24px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 500 }}>
              Panel Panitia
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
              Pengumuman & kelulusan
            </h1>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            style={{
              height: 36,
              padding: '0 14px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.24)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              color: '#ffffff',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Plus size={16} strokeWidth={2} /> Buat
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 96px' }}>
        {/* Tabs */}
        <div style={{ display: 'flex', background: '#e2e8f0', borderRadius: 10, padding: 4, marginBottom: 16 }}>
          {([
            { key: 'pengumuman', label: 'Pengumuman', icon: Megaphone },
            { key: 'kelulusan', label: 'Penetapan kelulusan', icon: Trophy },
          ] as { key: Tab; label: string; icon: typeof Megaphone }[]).map((t) => {
            const active = tab === t.key
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  background: active ? '#ffffff' : 'transparent',
                  color: active ? '#1a56db' : '#475569',
                  boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                  transition: 'background 0.15s ease-out, color 0.15s ease-out',
                }}
              >
                <t.icon size={15} strokeWidth={1.75} />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* ── Tab: Pengumuman ───────────────────────────────────────────────── */}
        {tab === 'pengumuman' && (
          <div>
            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[1, 2, 3].map((i) => (
                  <div key={i} style={{ height: 88, background: '#e2e8f0', borderRadius: 12, opacity: 0.5 }} />
                ))}
              </div>
            ) : announcements.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '48px 20px',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                }}
              >
                <Megaphone size={36} strokeWidth={1.5} style={{ color: '#94a3b8', margin: '0 auto 12px' }} />
                <p style={{ fontWeight: 600, color: '#334155', fontSize: '0.9375rem' }}>Belum ada pengumuman</p>
                <button
                  onClick={() => setShowAdd(true)}
                  style={{
                    marginTop: 16,
                    padding: '10px 18px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#1a56db',
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: '0.875rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Plus size={15} strokeWidth={2} /> Buat pengumuman
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {announcements.map((ann) => {
                  const tc = TYPE_CONFIG[ann.type]
                  return (
                    <div
                      key={ann.id}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 12,
                        padding: 16,
                        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                        opacity: ann.is_active ? 1 : 0.65,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 8,
                              background: tc.bg,
                              border: `1px solid ${tc.border}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <tc.icon size={16} strokeWidth={1.75} style={{ color: tc.color }} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a', marginBottom: 4 }}>
                              {ann.title}
                            </p>
                            <p
                              style={{
                                fontSize: '0.8125rem',
                                color: '#475569',
                                lineHeight: 1.5,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {ann.content}
                            </p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: tc.color,
                                  background: tc.bg,
                                  border: `1px solid ${tc.border}`,
                                  padding: '1px 8px',
                                  borderRadius: 999,
                                }}
                              >
                                {tc.label}
                              </span>
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {ann.is_active ? 'Aktif ditampilkan' : 'Nonaktif'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            onClick={() => toggleActive(ann)}
                            title={ann.is_active ? 'Nonaktifkan pengumuman' : 'Aktifkan pengumuman'}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: ann.is_active ? '#eff6ff' : '#f8fafc',
                              border: `1px solid ${ann.is_active ? '#bfdbfe' : '#e2e8f0'}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            {ann.is_active
                              ? <ToggleRight size={17} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                              : <ToggleLeft size={17} strokeWidth={1.75} style={{ color: '#64748b' }} />}
                          </button>
                          <button
                            onClick={() => deleteAnn(ann.id)}
                            title="Hapus pengumuman"
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: '#fef2f2',
                              border: '1px solid #fecaca',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            <Trash2 size={14} strokeWidth={1.75} style={{ color: '#dc2626' }} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: Kelulusan ────────────────────────────────────────────────── */}
        {tab === 'kelulusan' && (
          <div>
            {kelulusan.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
                {[
                  { label: 'Lulus', value: lulusCount, dot: '#15803d' },
                  { label: 'Tidak lulus', value: tidakLulusCount, dot: '#dc2626' },
                  { label: 'Total terverifikasi', value: kelulusan.length, dot: '#1a56db' },
                ].map((s) => (
                  <div
                    key={s.label}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      padding: '12px 10px',
                      textAlign: 'center',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                    }}
                  >
                    <p style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                      {s.value}
                    </p>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot }} />
                      <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 500 }}>{s.label}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[1, 2, 3].map((i) => (
                  <div key={i} style={{ height: 68, background: '#e2e8f0', borderRadius: 12, opacity: 0.5 }} />
                ))}
              </div>
            ) : kelulusan.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '48px 20px',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                }}
              >
                <Users size={36} strokeWidth={1.5} style={{ color: '#94a3b8', margin: '0 auto 12px' }} />
                <p style={{ fontWeight: 600, color: '#334155', fontSize: '0.9375rem' }}>Belum ada peserta terverifikasi</p>
                <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 4, lineHeight: 1.55 }}>
                  Verifikasi berkas peserta terlebih dahulu di halaman Verifikasi
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {kelulusan.map((row) => {
                  const isLulus = row.status === 'lulus'
                  const isTidakLulus = row.status === 'tidak_lulus'
                  const isBusy = savingRegId === row.registration_id
                  return (
                    <div
                      key={row.registration_id}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 12,
                        padding: '12px 16px',
                        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <p style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>{row.nama}</p>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: isLulus ? '#15803d' : isTidakLulus ? '#dc2626' : '#64748b',
                              background: isLulus ? '#f0fdf4' : isTidakLulus ? '#fef2f2' : '#f8fafc',
                              border: `1px solid ${isLulus ? '#bbf7d0' : isTidakLulus ? '#fecaca' : '#e2e8f0'}`,
                              padding: '1px 8px',
                              borderRadius: 999,
                            }}
                          >
                            {isLulus ? 'Lulus' : isTidakLulus ? 'Tidak lulus' : 'Belum diumumkan'}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 3, fontVariantNumeric: 'tabular-nums', textTransform: 'capitalize' }}>
                          {row.reg_number} · {row.jalur}
                        </p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setKelulusanStatus(row, 'lulus')}
                          title={isLulus ? 'Klik untuk batalkan status Lulus' : 'Tetapkan Lulus'}
                          style={{
                            height: 34,
                            padding: '0 12px',
                            borderRadius: 8,
                            border: `1px solid ${isLulus ? '#15803d' : '#bbf7d0'}`,
                            background: isLulus ? '#15803d' : '#f0fdf4',
                            color: isLulus ? '#ffffff' : '#15803d',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                            opacity: isBusy ? 0.6 : 1,
                          }}
                        >
                          <CheckCircle size={14} strokeWidth={1.75} /> Lulus
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setKelulusanStatus(row, 'tidak_lulus')}
                          title={isTidakLulus ? 'Klik untuk batalkan status Tidak lulus' : 'Tetapkan Tidak lulus'}
                          style={{
                            height: 34,
                            padding: '0 12px',
                            borderRadius: 8,
                            border: `1px solid ${isTidakLulus ? '#dc2626' : '#fecaca'}`,
                            background: isTidakLulus ? '#dc2626' : '#fef2f2',
                            color: isTidakLulus ? '#ffffff' : '#dc2626',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                            opacity: isBusy ? 0.6 : 1,
                          }}
                        >
                          <XCircle size={14} strokeWidth={1.75} /> Tidak
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add Modal */}
      <AnimatePresence>
        {showAdd && <AddModal onClose={() => setShowAdd(false)} onSave={fetchAnnouncements} />}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      </AnimatePresence>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
