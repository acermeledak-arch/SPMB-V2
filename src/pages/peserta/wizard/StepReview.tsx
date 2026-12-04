import { useWizardStore, useSystemStore } from '@/store'
import { WIZARD_STEPS } from '@/types'
import { useDocumentTypes, getDocLabel } from '@/hooks/useDocumentTypes'
import { ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, FileCheck2, Info } from 'lucide-react'

interface Props { onNext: () => void; onBack: () => void }

const cardStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 16,
  padding: 20,
  marginBottom: 16,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
}

const sectionTitleStyle: React.CSSProperties = {
  fontSize: '0.9375rem',
  fontWeight: 600,
  color: '#0f172a',
  marginBottom: 12,
  paddingBottom: 12,
  borderBottom: '1px solid #f1f5f9',
}

const REVIEW_LABELS: Record<string, string> = {
  nisn: 'NISN',
  nik: 'NIK',
  rt: 'RT',
  rw: 'RW',
  no_hp: 'No. HP / WA',
  nilai_rata_skhu: 'Nilai rata-rata SKHU',
  nilai_tka_mtk: 'Nilai TKA Matematika',
  nilai_tka_bindo: 'Nilai TKA B. Indonesia',
  no_pkh: 'No. KIP / PKH / SKTM',
}

function ReviewSection({ data }: { data: Record<string, unknown> | undefined }) {
  if (!data) {
    return (
      <p style={{ padding: '8px 0', color: '#64748b', fontSize: '0.8125rem' }}>
        Belum diisi
      </p>
    )
  }
  const entries = Object.entries(data).filter(
    ([, val]) => val !== undefined && val !== null && val !== '' && !(typeof val === 'object' && !Array.isArray(val))
  )

  return (
    <div>
      {entries.map(([key, val], idx) => {
        const label = REVIEW_LABELS[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        return (
          <div
            key={key}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 16,
              padding: '8px 0',
              borderBottom: idx === entries.length - 1 ? 'none' : '1px solid #f1f5f9',
              fontSize: '0.8125rem',
            }}
          >
            <span style={{ color: '#64748b', flexShrink: 0 }}>{label}</span>
            <span style={{ color: '#0f172a', fontWeight: 500, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {typeof val === 'boolean' ? (val ? 'Ya' : 'Tidak') : String(val)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export default function StepReview({ onNext, onBack }: Props) {
  const { studentUploadEnabled } = useSystemStore()
  const { registration, uploadedDocs, completedSteps, markStepComplete } = useWizardStore()
  const selectedJalur = registration.jalur_data?.jalur
  const { types: activeTypes, allTypes } = useDocumentTypes({ onlyActive: true, jalur: selectedJalur })
  const activeCodes = new Set(activeTypes.map((t) => t.code))

  const incompleteSections = WIZARD_STEPS
    .filter((s) => s.key !== 'review' && s.key !== 'submit')
    .filter((s) => studentUploadEnabled || s.key !== 'upload_dokumen')
    .filter((s) => !completedSteps.includes(s.key))

  const docsList = Object.values(uploadedDocs).filter(
    (d): d is NonNullable<typeof d> => d != null && (activeCodes.size === 0 || activeCodes.has(d.type))
  )

  function handleNext() {
    markStepComplete('review')
    onNext()
  }

  return (
    <div>
      {incompleteSections.length > 0 ? (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '12px 16px', display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 16 }}>
          <AlertCircle size={18} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#dc2626', marginBottom: 4 }}>
              Beberapa langkah belum selesai
            </p>
            {incompleteSections.map((s) => (
              <p key={s.key} style={{ fontSize: '0.75rem', color: '#b91c1c', lineHeight: 1.5 }}>
                · {s.label}
              </p>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '12px 16px', display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16 }}>
          <CheckCircle2 size={18} strokeWidth={1.75} color="#16a34a" style={{ flexShrink: 0 }} />
          <p style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#15803d', lineHeight: 1.45 }}>
            Semua data sudah terisi. Periksa kembali sebelum mengirim pendaftaran.
          </p>
        </div>
      )}

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Data diri</h2>
        <ReviewSection data={registration.data_diri as unknown as Record<string, unknown>} />
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Kondisi keluarga</h2>
        <ReviewSection data={registration.kondisi_keluarga as unknown as Record<string, unknown>} />
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Jalur pendaftaran</h2>
        <ReviewSection data={registration.jalur_data as unknown as Record<string, unknown>} />
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Data orang tua</h2>
        {registration.data_orang_tua?.ayah && (
          <div style={{ marginBottom: 12 }}>
            <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>Ayah</p>
            <ReviewSection data={registration.data_orang_tua.ayah as unknown as Record<string, unknown>} />
          </div>
        )}
        {registration.data_orang_tua?.ibu && (
          <div style={{ marginBottom: registration.data_orang_tua?.wali ? 12 : 0 }}>
            <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>Ibu</p>
            <ReviewSection data={registration.data_orang_tua.ibu as unknown as Record<string, unknown>} />
          </div>
        )}
        {registration.data_orang_tua?.wali && (
          <div>
            <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>Wali</p>
            <ReviewSection data={registration.data_orang_tua.wali as unknown as Record<string, unknown>} />
          </div>
        )}
        {!registration.data_orang_tua?.ayah && !registration.data_orang_tua?.ibu && !registration.data_orang_tua?.wali && (
          <p style={{ fontSize: '0.8125rem', color: '#64748b' }}>Tidak ada data orang tua yang diisi</p>
        )}
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>
          {studentUploadEnabled ? `Dokumen terunggah (${docsList.length})` : 'Penyerahan dokumen'}
        </h2>
        {!studentUploadEnabled ? (
          <div
            style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: 12,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <Info size={16} strokeWidth={1.75} color="#1a56db" style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: '0.8125rem', color: '#1e3a8a', lineHeight: 1.55 }}>
              Unggah dokumen tidak diperlukan saat pendaftaran online. Bawa berkas fisik asli saat jadwal verifikasi atau daftar ulang di sekolah untuk dipindai oleh panitia.
            </p>
          </div>
        ) : docsList.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: '#64748b' }}>Belum ada dokumen diunggah</p>
        ) : (
          <div>
            {docsList.map((doc, idx) => (
              <div
                key={doc.type}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '8px 0',
                  borderBottom: idx === docsList.length - 1 ? 'none' : '1px solid #f1f5f9',
                  fontSize: '0.8125rem',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0f172a', fontWeight: 500 }}>
                  <FileCheck2 size={16} strokeWidth={1.75} color="#16a34a" />
                  {getDocLabel(doc.type, allTypes)}
                </span>
                <span style={{ fontSize: '0.75rem', color: doc.file_id ? '#15803d' : '#b45309', fontWeight: 500 }}>
                  {doc.file_id ? 'Tersimpan di Drive' : 'Lokal'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        <button
          type="button"
          onClick={onBack}
          style={{
            flex: 1,
            height: 48,
            borderRadius: 12,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            fontWeight: 600,
            fontSize: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
          Kembali
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={incompleteSections.length > 0}
          style={{
            flex: 2,
            height: 48,
            background: incompleteSections.length > 0 ? '#e2e8f0' : '#1a56db',
            color: incompleteSections.length > 0 ? '#64748b' : '#ffffff',
            borderRadius: 12,
            fontWeight: 600,
            fontSize: '0.9375rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            border: 'none',
            cursor: incompleteSections.length > 0 ? 'not-allowed' : 'pointer',
            boxShadow: incompleteSections.length > 0 ? 'none' : '0 1px 2px rgba(15, 23, 42, 0.08)',
          }}
        >
          Lanjut ke pengiriman
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}
