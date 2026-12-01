import { useState } from 'react'
import {
  FileUp,
  Plus,
  Trash2,
  X,
  RefreshCw,
  MapPin,
  Trophy,
  Heart,
  ArrowLeftRight,
  SlidersHorizontal,
} from 'lucide-react'
import { ALL_JALUR, useDocumentTypes } from '@/hooks/useDocumentTypes'
import type { JalurPendaftaran } from '@/types'

const JALUR_TABS: {
  key: JalurPendaftaran
  label: string
  icon: typeof MapPin
}[] = [
  { key: 'domisili', label: 'Domisili', icon: MapPin },
  { key: 'prestasi', label: 'Prestasi', icon: Trophy },
  { key: 'afirmasi', label: 'Afirmasi', icon: Heart },
  { key: 'mutasi',   label: 'Mutasi',   icon: ArrowLeftRight },
]

export default function DocumentTypesManager({
  onToast,
}: {
  onToast: (msg: string, type: 'success' | 'error') => void
}) {
  const { allTypes, loading, error, addType, updateType, deleteType } = useDocumentTypes()

  const [activeJalur, setActiveJalur] = useState<JalurPendaftaran>('domisili')

  const [showAdd, setShowAdd] = useState(false)
  const [label, setLabel] = useState('')
  const [hint, setHint] = useState('')
  const [isRequired, setIsRequired] = useState(true)
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!label.trim()) {
      onToast('Nama jenis dokumen wajib diisi', 'error')
      return
    }

    setSaving(true)
    const { error: err } = await addType({
      label,
      hint,
      is_required: isRequired,
      jalur_allowed: [...ALL_JALUR],
    })
    setSaving(false)

    if (!err) {
      setLabel('')
      setHint('')
      setIsRequired(true)
      setShowAdd(false)
      onToast('Jenis dokumen ditambahkan dan aktif di semua jalur', 'success')
    } else {
      onToast('Gagal menambah: ' + err, 'error')
    }
  }

  const handleDelete = async (id: string) => {
    setSaving(true)
    const { error: err } = await deleteType(id)
    setSaving(false)
    setConfirmDeleteId(null)
    if (!err) onToast('Jenis dokumen dihapus', 'success')
    else onToast('Gagal menghapus: ' + err, 'error')
  }

  const handleToggleForJalur = async (docId: string, currentAllowed: JalurPendaftaran[], currentlyOn: boolean) => {
    const nextAllowed = currentlyOn
      ? currentAllowed.filter((j) => j !== activeJalur)
      : Array.from(new Set([...currentAllowed, activeJalur]))

    const { error: err } = await updateType(docId, {
      is_active: true,
      jalur_allowed: nextAllowed,
    })
    if (err) onToast('Gagal mengubah status: ' + err, 'error')
  }

  const currentTabMeta = JALUR_TABS.find((t) => t.key === activeJalur)!
  const activeCountInTab = allTypes.filter((d) => d.is_active && d.jalur_allowed.includes(activeJalur)).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Warning jika tabel belum dibuat */}
      {error && (
        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: 10,
            padding: '12px 16px',
            fontSize: '0.8125rem',
            color: '#92400e',
            lineHeight: 1.5,
          }}
        >
          Tabel <code>document_types</code> belum tersedia di Supabase ({error}). Jalankan SQL pembaruan terlebih dahulu agar perubahan tersimpan.
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          BAGIAN 1: KELOLA JENIS DOKUMEN (TAMBAH & HAPUS)
         ════════════════════════════════════════════════════════════════════ */}
      <section
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 20,
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FileUp size={18} strokeWidth={1.75} color="#1a56db" />
            </div>
            <div>
              <h2 style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#0f172a' }}>
                Daftar jenis dokumen
              </h2>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                {allTypes.length} jenis dokumen tersedia · Tambah, ubah sifat, atau hapus
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 8,
              background: showAdd ? '#f1f5f9' : '#1a56db',
              color: showAdd ? '#334155' : '#ffffff',
              fontSize: '0.8125rem',
              fontWeight: 600,
              border: showAdd ? '1px solid #cbd5e1' : 'none',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {showAdd ? <><X size={15} strokeWidth={1.75} /> Batal</> : <><Plus size={15} strokeWidth={1.75} /> Tambah</>}
          </button>
        </div>

        {/* Form Tambah Jenis Dokumen */}
        {showAdd && (
          <form
            onSubmit={handleAdd}
            style={{
              background: '#f8fafc',
              border: '1px solid #bfdbfe',
              borderRadius: 12,
              padding: 16,
              marginBottom: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e40af' }}>
              Tambah jenis dokumen baru
            </p>

            <div>
              <label style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#334155', display: 'block', marginBottom: 6 }}>
                Nama dokumen
              </label>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Contoh: Surat Keterangan Domisili"
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#334155', display: 'block', marginBottom: 6 }}>
                Panduan atau keterangan singkat (opsional)
              </label>
              <input
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Contoh: Scan asli dari RT/Kelurahan"
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 0' }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#0f172a' }}>Sifat dokumen</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {[
                  { val: true, text: 'Wajib' },
                  { val: false, text: 'Opsional' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => setIsRequired(opt.val)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 999,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: isRequired === opt.val ? '#1a56db' : '#ffffff',
                      color: isRequired === opt.val ? '#ffffff' : '#475569',
                      border: `1px solid ${isRequired === opt.val ? '#1a56db' : '#cbd5e1'}`,
                    }}
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              style={{
                marginTop: 4,
                padding: '12px',
                borderRadius: 10,
                border: 'none',
                background: '#1a56db',
                color: '#ffffff',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              {saving ? <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} /> : <Plus size={16} strokeWidth={1.75} />}
              Simpan jenis dokumen
            </button>
          </form>
        )}

        {/* Daftar Master Ringkas */}
        {loading ? (
          <div style={{ height: 80, borderRadius: 10, background: '#f1f5f9' }} />
        ) : allTypes.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: '#64748b', textAlign: 'center', padding: '16px 0' }}>
            Belum ada jenis dokumen. Klik tombol <strong>Tambah</strong> di atas.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {allTypes.map((doc) => {
              const activeJalurCount = doc.is_active ? doc.jalur_allowed.length : 0
              return (
                <div
                  key={doc.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
                        {doc.label}
                      </span>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 500,
                          color: '#475569',
                          background: '#e2e8f0',
                          padding: '1px 8px',
                          borderRadius: 999,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {activeJalurCount}/4 jalur
                      </span>
                    </div>
                    {doc.hint && (
                      <p
                        style={{
                          fontSize: '0.75rem',
                          color: '#64748b',
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {doc.hint}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={async () => {
                        const { error: err } = await updateType(doc.id, { is_required: !doc.is_required })
                        if (err) onToast('Gagal mengubah sifat: ' + err, 'error')
                      }}
                      title="Klik untuk ganti Wajib / Opsional"
                      style={{
                        padding: '5px 10px',
                        borderRadius: 8,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: doc.is_required ? '#fef2f2' : '#ffffff',
                        color: doc.is_required ? '#dc2626' : '#475569',
                        border: `1px solid ${doc.is_required ? '#fecaca' : '#cbd5e1'}`,
                      }}
                    >
                      {doc.is_required ? 'Wajib' : 'Opsional'}
                    </button>

                    {confirmDeleteId === doc.id ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc.id)}
                          disabled={saving}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 8,
                            background: '#dc2626',
                            color: '#ffffff',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            border: 'none',
                            cursor: 'pointer',
                          }}
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: 8,
                            background: '#e2e8f0',
                            color: '#334155',
                            fontSize: '0.75rem',
                            fontWeight: 500,
                            border: 'none',
                            cursor: 'pointer',
                          }}
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        title="Hapus jenis dokumen"
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 8,
                          background: '#ffffff',
                          border: '1px solid #fecaca',
                          color: '#dc2626',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={14} strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          BAGIAN 2: TAB PER JALUR MASUK (SELURUH DOKUMEN + TOGGLE AKTIF)
         ════════════════════════════════════════════════════════════════════ */}
      <section
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 20,
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <SlidersHorizontal size={17} strokeWidth={1.75} color="#1a56db" />
          </div>
          <div>
            <h2 style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#0f172a' }}>
              Aktifkan dokumen per jalur
            </h2>
            <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 2 }}>
              Pilih tab jalur lalu klik baris dokumen untuk mengaktifkan atau menonaktifkan
            </p>
          </div>
        </div>

        {/* 4 Tab Jalur Masuk */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 6,
            padding: 4,
            borderRadius: 12,
            background: '#f1f5f9',
            marginBottom: 16,
          }}
        >
          {JALUR_TABS.map((tab) => {
            const active = activeJalur === tab.key
            const Icon = tab.icon
            const count = allTypes.filter((d) => d.is_active && d.jalur_allowed.includes(tab.key)).length
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveJalur(tab.key)}
                style={{
                  padding: '10px 6px',
                  borderRadius: 8,
                  border: active ? '1px solid #bfdbfe' : '1px solid transparent',
                  background: active ? '#ffffff' : 'transparent',
                  color: active ? '#1a56db' : '#475569',
                  fontWeight: active ? 600 : 500,
                  fontSize: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                  boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.06)' : 'none',
                  transition: 'background 0.15s ease-out, color 0.15s ease-out',
                }}
              >
                <Icon size={16} strokeWidth={1.75} />
                <span>{tab.label}</span>
                <span
                  style={{
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: active ? '#eff6ff' : '#e2e8f0',
                    color: active ? '#1a56db' : '#64748b',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {count}/{allTypes.length}
                </span>
              </button>
            )
          })}
        </div>

        {/* Info singkat jalur aktif */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            borderRadius: 8,
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            marginBottom: 12,
          }}
        >
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e40af' }}>
            Jalur {currentTabMeta.label}
          </span>
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1a56db', fontVariantNumeric: 'tabular-nums' }}>
            {activeCountInTab} dokumen aktif
          </span>
        </div>

        {/* Seluruh Jenis Dokumen dengan Toggle Switch */}
        {loading ? (
          <div style={{ height: 140, borderRadius: 10, background: '#f1f5f9' }} />
        ) : allTypes.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: '#64748b', textAlign: 'center', padding: '16px 0' }}>
            Tambahkan jenis dokumen terlebih dahulu pada bagian di atas.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {allTypes.map((doc) => {
              const isOn = doc.is_active && doc.jalur_allowed.includes(activeJalur)
              return (
                <div
                  key={doc.id}
                  onClick={() => handleToggleForJalur(doc.id, doc.jalur_allowed, isOn)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleToggleForJalur(doc.id, doc.jalur_allowed, isOn)
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: isOn ? '#ffffff' : '#f8fafc',
                    border: `1px solid ${isOn ? '#bfdbfe' : '#e2e8f0'}`,
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease-out, background 0.15s ease-out',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.875rem',
                          fontWeight: 600,
                          color: isOn ? '#0f172a' : '#64748b',
                        }}
                      >
                        {doc.label}
                      </span>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 500,
                          padding: '1px 8px',
                          borderRadius: 999,
                          background: doc.is_required ? (isOn ? '#fef2f2' : '#f1f5f9') : '#f1f5f9',
                          color: doc.is_required ? (isOn ? '#dc2626' : '#64748b') : '#64748b',
                        }}
                      >
                        {doc.is_required ? 'Wajib' : 'Opsional'}
                      </span>
                    </div>
                    {doc.hint && (
                      <p style={{ fontSize: '0.75rem', color: isOn ? '#475569' : '#94a3b8', marginTop: 2 }}>
                        {doc.hint}
                      </p>
                    )}
                  </div>

                  {/* Toggle Switch */}
                  <div
                    style={{
                      width: 44,
                      height: 24,
                      borderRadius: 999,
                      padding: 2,
                      background: isOn ? '#15803d' : '#cbd5e1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isOn ? 'flex-end' : 'flex-start',
                      flexShrink: 0,
                      transition: 'background 0.18s ease-out',
                    }}
                  >
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: '#ffffff',
                        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.2)',
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
