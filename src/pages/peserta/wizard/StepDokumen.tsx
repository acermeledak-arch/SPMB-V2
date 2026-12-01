import { useState, useRef, useMemo } from 'react'
import { useWizardStore, useSystemStore } from '@/store'
import type { DokumenType, UploadedDokumenDraft, DocumentTypeConfig } from '@/types'
import {
  ChevronLeft, ChevronRight, Upload, CheckCircle2,
  AlertCircle, AlertTriangle, X, FileImage, Loader2,
  ExternalLink, CloudUpload, ScanLine,
} from 'lucide-react'
import { compressImage } from '@/lib/utils'
import { uploadToGDrive, deleteFromGDrive } from '@/lib/gas'
import { useDocumentTypes } from '@/hooks/useDocumentTypes'
import DocumentScannerModal from '@/components/DocumentScannerModal'

interface Props { onNext: () => void; onBack: () => void }

type UploadStatus = 'idle' | 'compressing' | 'uploading' | 'done' | 'error'

interface DokumenState {
  type:      DokumenType
  name:      string
  size:      number
  dataUrl:   string
  mimeType:  string
  blob?:     Blob
  status:    UploadStatus
  fileId?:   string
  fileUrl?:  string
  fileName?: string
  errMsg?:   string
}

const GAS_URL = (import.meta.env.VITE_GAS_UPLOAD_URL as string | undefined)?.trim() ?? ''
const GAS_ENABLED = Boolean(GAS_URL) && !GAS_URL.includes('your-new-script-id') && !GAS_URL.includes('your-script-id')
const MAX_PDF_BYTES = 5 * 1024 * 1024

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
  marginBottom: 16,
  paddingBottom: 12,
  borderBottom: '1px solid #f1f5f9',
}

function buildInitialDocs(stored: Partial<Record<DokumenType, UploadedDokumenDraft>>): Record<DokumenType, DokumenState> {
  const result = {} as Record<DokumenType, DokumenState>
  Object.values(stored).forEach((d) => {
    if (!d) return
    result[d.type] = {
      type: d.type,
      name: d.file_name,
      fileName: d.file_name,
      size: d.size,
      mimeType: d.mime_type,
      dataUrl: '',
      status: 'done',
      fileId: d.file_id,
      fileUrl: d.file_url,
    }
  })
  return result
}

export default function StepDokumen({ onNext, onBack }: Props) {
  const { registration, uploadedDocs, setUploadedDoc, removeUploadedDoc, markStepComplete } = useWizardStore()
  const { academicYear } = useSystemStore()

  const dataDiri = registration.data_diri as Record<string, string> | undefined
  const namaLengkap: string = dataDiri?.nama_lengkap ?? ''
  const nisn: string = dataDiri?.nisn ?? ''
  const selectedJalur = registration.jalur_data?.jalur

  const { types: activeDocTypes, loading: loadingTypes } = useDocumentTypes({
    onlyActive: true,
    jalur: selectedJalur,
  })

  const dokumenWajib = useMemo(() => activeDocTypes.filter((d) => d.is_required), [activeDocTypes])
  const dokumenOpsional = useMemo(() => activeDocTypes.filter((d) => !d.is_required), [activeDocTypes])

  const [docs, setDocs] = useState<Record<DokumenType, DokumenState>>(() => buildInitialDocs(uploadedDocs))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [scannerTarget, setScannerTarget] = useState<DocumentTypeConfig | null>(null)

  function setDoc(type: DokumenType, patch: Partial<DokumenState>) {
    setDocs((prev) => ({ ...prev, [type]: { ...prev[type], ...patch } }))
  }

  function getDoc(type: DokumenType) {
    return docs[type] ?? null
  }

  async function handleFile(type: DokumenType, file: File) {
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      setErrors((e) => ({ ...e, [type]: 'Hanya file gambar atau PDF' }))
      return
    }
    if (file.type === 'application/pdf' && file.size > MAX_PDF_BYTES) {
      setErrors((e) => ({
        ...e,
        [type]: 'Ukuran file PDF maksimal 5 MB. Kompres PDF atau gunakan tombol Scan.',
      }))
      return
    }
    setErrors((e) => {
      const n = { ...e }
      delete n[type]
      delete n._global
      return n
    })

    setDoc(type, {
      type,
      name: file.name,
      size: file.size,
      mimeType: file.type,
      dataUrl: '',
      blob: file,
      status: 'compressing',
    })

    try {
      let blob: Blob = file
      if (file.type.startsWith('image/')) {
        blob = await compressImage(file, 2 * 1024 * 1024)
      }

      const reader = new FileReader()
      reader.onload = async () => {
        const dataUrl = reader.result as string
        setDoc(type, {
          blob,
          dataUrl,
          size: blob.size,
          mimeType: file.type,
          status: GAS_ENABLED ? 'uploading' : 'done',
        })

        if (GAS_ENABLED) {
          try {
            const result = await uploadToGDrive(blob, file.type, type, namaLengkap || 'Peserta', {
              nisn,
              academicYear,
            })
            setDoc(type, {
              status: 'done',
              fileId: result.fileId,
              fileUrl: result.fileUrl,
              fileName: result.fileName,
            })
            setUploadedDoc(type, {
              type,
              file_name: result.fileName,
              file_id: result.fileId,
              file_url: result.fileUrl,
              size: blob.size,
              mime_type: file.type,
            })
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Upload gagal'
            setDoc(type, { status: 'error', errMsg: msg })
          }
        } else {
          setUploadedDoc(type, {
            type,
            file_name: file.name,
            size: blob.size,
            mime_type: file.type,
          })
        }
      }
      reader.readAsDataURL(blob)
    } catch {
      setDoc(type, { status: 'error', errMsg: 'Gagal memproses file' })
    }
  }

  function removeFile(type: DokumenType) {
    const existing = getDoc(type)
    if (existing?.fileId && GAS_ENABLED) {
      deleteFromGDrive(existing.fileId).catch(() => {})
    }
    setDocs((prev) => {
      const n = { ...prev }
      delete n[type]
      return n
    })
    removeUploadedDoc(type)
    setErrors((e) => {
      const n = { ...e }
      delete n[type]
      return n
    })
  }

  async function retryUpload(type: DokumenType) {
    const doc = getDoc(type)
    if (!doc || !doc.blob || !GAS_ENABLED) return
    setDoc(type, { status: 'uploading', errMsg: undefined })
    try {
      const result = await uploadToGDrive(doc.blob, doc.mimeType, type, namaLengkap || 'Peserta', {
        nisn,
        academicYear,
      })
      setDoc(type, {
        status: 'done',
        fileId: result.fileId,
        fileUrl: result.fileUrl,
        fileName: result.fileName,
      })
      setUploadedDoc(type, {
        type,
        file_name: result.fileName,
        file_id: result.fileId,
        file_url: result.fileUrl,
        size: doc.size,
        mime_type: doc.mimeType,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload gagal'
      setDoc(type, { status: 'error', errMsg: msg })
    }
  }

  function handleNext() {
    const missing = dokumenWajib.filter((d) => {
      const state = getDoc(d.code)
      return !state || state.status === 'error'
    })
    if (missing.length > 0) {
      const errs: Record<string, string> = {}
      missing.forEach((m) => {
        const st = getDoc(m.code)
        errs[m.code] = st?.status === 'error'
          ? 'Upload gagal, klik Coba lagi atau pilih ulang file'
          : 'Dokumen ini wajib diunggah'
      })
      setErrors(errs)
      return
    }

    const uploading = Object.values(docs).filter(
      (d) => d.status === 'uploading' || d.status === 'compressing'
    )
    if (uploading.length > 0) {
      setErrors({ _global: 'Tunggu proses unggah selesai sebelum melanjutkan.' })
      return
    }

    const failedOptional = Object.values(docs).filter((d) => d.status === 'error')
    if (failedOptional.length > 0) {
      setErrors({ _global: 'Ada dokumen yang gagal diunggah. Klik Coba lagi atau hapus dokumen tersebut.' })
      return
    }

    markStepComplete('upload_dokumen')
    onNext()
  }

  const uploadedCount = dokumenWajib.filter((d) => getDoc(d.code)?.status === 'done').length
  const totalWajib = dokumenWajib.length
  const allDone = totalWajib === 0 || uploadedCount === totalWajib
  const progressWidth = totalWajib > 0 ? (uploadedCount / totalWajib) * 100 : 100

  return (
    <div>
      {/* Ringkasan Progres Dokumen */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>Kelengkapan berkas</span>
            {selectedJalur && (
              <span style={{ fontSize: '0.75rem', fontWeight: 500, padding: '2px 8px', borderRadius: 6, background: '#eff6ff', color: '#1a56db', textTransform: 'capitalize' }}>
                Jalur {selectedJalur}
              </span>
            )}
          </div>
          <span
            style={{
              fontSize: '0.8125rem',
              color: allDone ? '#15803d' : '#475569',
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {uploadedCount}/{totalWajib} wajib
          </span>
        </div>

        <div style={{ background: '#e2e8f0', borderRadius: 4, height: 6, overflow: 'hidden' }}>
          <div style={{ height: '100%', background: allDone ? '#16a34a' : '#1a56db', borderRadius: 4, width: `${progressWidth}%`, transition: 'width 0.25s ease-out' }} />
        </div>

        <p style={{ fontSize: '0.75rem', color: '#475569', marginTop: 12, lineHeight: 1.5 }}>
          Gunakan <strong style={{ fontWeight: 600, color: '#0f172a' }}>Scan</strong> untuk memindai langsung dengan kamera, atau <strong style={{ fontWeight: 600, color: '#0f172a' }}>File</strong> untuk mengunggah gambar/PDF (maks. 5 MB).
        </p>

        {!GAS_ENABLED && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, padding: '8px 12px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a' }}>
            <AlertTriangle size={15} strokeWidth={1.75} color="#b45309" style={{ flexShrink: 0, marginTop: 1 }} />
            <p style={{ fontSize: '0.75rem', color: '#92400e', lineHeight: 1.45 }}>
              VITE_GAS_UPLOAD_URL belum diisi. File hanya disimpan sementara di browser.
            </p>
          </div>
        )}
      </div>

      {errors._global && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={16} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0 }} />
          <p style={{ fontSize: '0.8125rem', color: '#dc2626', fontWeight: 500 }}>{errors._global}</p>
        </div>
      )}

      {loadingTypes ? (
        <div className="skeleton" style={{ height: 180, borderRadius: 16, marginBottom: 16 }} />
      ) : (
        <>
          {dokumenWajib.length > 0 && (
            <div style={cardStyle}>
              <h2 style={sectionTitleStyle}>Dokumen wajib</h2>
              {dokumenWajib.map((doc, idx) => (
                <DokumenSlot
                  key={doc.code}
                  doc={doc}
                  state={getDoc(doc.code)}
                  isLast={idx === dokumenWajib.length - 1}
                  onFile={handleFile}
                  onScan={() => setScannerTarget(doc)}
                  onRemove={removeFile}
                  onRetry={retryUpload}
                  error={errors[doc.code]}
                />
              ))}
            </div>
          )}

          {dokumenOpsional.length > 0 && (
            <div style={cardStyle}>
              <h2 style={sectionTitleStyle}>Dokumen pendukung (opsional)</h2>
              {dokumenOpsional.map((doc, idx) => (
                <DokumenSlot
                  key={doc.code}
                  doc={doc}
                  state={getDoc(doc.code)}
                  isLast={idx === dokumenOpsional.length - 1}
                  onFile={handleFile}
                  onScan={() => setScannerTarget(doc)}
                  onRemove={removeFile}
                  onRetry={retryUpload}
                  error={errors[doc.code]}
                />
              ))}
            </div>
          )}

          {dokumenWajib.length === 0 && dokumenOpsional.length === 0 && (
            <div style={{ ...cardStyle, textAlign: 'center', padding: 24 }}>
              <p style={{ fontSize: '0.875rem', color: '#475569' }}>
                Tidak ada dokumen yang perlu diunggah untuk jalur ini. Anda dapat langsung melanjutkan.
              </p>
            </div>
          )}
        </>
      )}

      <DocumentScannerModal
        open={Boolean(scannerTarget)}
        docLabel={scannerTarget?.label ?? 'Dokumen'}
        docType={scannerTarget?.code ?? 'dokumen'}
        onClose={() => setScannerTarget(null)}
        onComplete={(scannedFile) => {
          if (scannerTarget) {
            handleFile(scannerTarget.code, scannedFile)
          }
        }}
      />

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
          style={{
            flex: 2,
            height: 48,
            background: '#1a56db',
            color: '#ffffff',
            borderRadius: 12,
            fontWeight: 600,
            fontSize: '0.9375rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
          }}
        >
          Lanjut
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

function DokumenSlot({ doc, state, isLast, onFile, onScan, onRemove, onRetry, error }: {
  doc:      DocumentTypeConfig
  state:    DokumenState | null
  isLast:   boolean
  onFile:   (type: DokumenType, file: File) => void
  onScan:   () => void
  onRemove: (type: DokumenType) => void
  onRetry:  (type: DokumenType) => void
  error?:   string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isLoading = state?.status === 'compressing' || state?.status === 'uploading'

  const STATUS_LABEL: Record<UploadStatus, string> = {
    idle:        '',
    compressing: 'Mengompres berkas...',
    uploading:   'Mengunggah ke Drive...',
    done:        state?.fileId ? 'Tersimpan di Drive' : 'Siap dikirim',
    error:       state?.errMsg ?? 'Upload gagal',
  }

  return (
    <div
      style={{
        marginBottom: isLast ? 0 : 16,
        paddingBottom: isLast ? 0 : 16,
        borderBottom: isLast ? 'none' : '1px solid #f1f5f9',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: '0.875rem', fontWeight: 500, color: '#0f172a', lineHeight: 1.4 }}>
            {doc.label}
            {doc.is_required && <span style={{ color: '#dc2626', marginLeft: 4 }}>*</span>}
          </p>
          {doc.hint && (
            <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2, lineHeight: 1.4 }}>{doc.hint}</p>
          )}
        </div>

        {!state && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={onScan}
              title="Scan dokumen dengan kamera"
              style={{
                height: 32,
                padding: '0 12px',
                borderRadius: 8,
                background: '#1a56db',
                color: '#ffffff',
                border: '1px solid #1a56db',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <ScanLine size={14} strokeWidth={1.75} />
              Scan
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              title="Unggah file gambar atau PDF"
              style={{
                height: 32,
                padding: '0 12px',
                borderRadius: 8,
                background: '#ffffff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Upload size={14} strokeWidth={1.75} />
              File
            </button>
          </div>
        )}

        {state && isLoading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, color: '#1a56db', height: 32 }}>
            <Loader2 size={16} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>
              {state.status === 'compressing' ? 'Proses' : 'Unggah'}
            </span>
          </div>
        )}

        {state && state.status === 'done' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, height: 32 }}>
            {state.fileUrl && (
              <a
                href={state.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Lihat file di Drive"
                style={{ display: 'flex', alignItems: 'center', color: '#475569', padding: 4 }}
              >
                <ExternalLink size={16} strokeWidth={1.75} />
              </a>
            )}
            <CheckCircle2 size={18} strokeWidth={1.75} color="#16a34a" />
            <button
              type="button"
              onClick={() => onRemove(doc.code)}
              title="Hapus file"
              style={{ background: 'none', color: '#64748b', padding: 4, display: 'flex', border: 'none', cursor: 'pointer' }}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        )}

        {state && state.status === 'error' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {state.blob ? (
              <button
                type="button"
                onClick={() => onRetry(doc.code)}
                style={{ height: 32, padding: '0 10px', borderRadius: 8, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Coba lagi
              </button>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                style={{ height: 32, padding: '0 10px', borderRadius: 8, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Pilih ulang
              </button>
            )}
            <button
              type="button"
              onClick={() => onRemove(doc.code)}
              style={{ background: 'none', color: '#64748b', padding: 4, display: 'flex', border: 'none', cursor: 'pointer' }}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>

      {/* Preview / Info file */}
      {state && (state.dataUrl || state.status === 'done') && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginTop: 8,
            padding: '8px 12px',
            background: state.status === 'error' ? '#fef2f2' : state.status === 'done' && state.fileId ? '#f0fdf4' : '#f8fafc',
            borderRadius: 10,
            border: `1px solid ${state.status === 'error' ? '#fecaca' : state.status === 'done' && state.fileId ? '#bbf7d0' : '#e2e8f0'}`,
          }}
        >
          {state.dataUrl.startsWith('data:image') ? (
            <img src={state.dataUrl} alt="" style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
          ) : (
            <FileImage size={20} strokeWidth={1.75} color={state.status === 'done' ? '#16a34a' : '#475569'} style={{ flexShrink: 0 }} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p
              style={{
                fontSize: '0.75rem',
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color: state.status === 'error' ? '#dc2626' : '#0f172a',
              }}
            >
              {state.fileName ?? state.name}
            </p>
            <p
              style={{
                fontSize: '0.6875rem',
                color: state.status === 'error' ? '#dc2626' : '#64748b',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 2,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {state.status === 'done' && state.fileId ? (
                <>
                  <CloudUpload size={12} strokeWidth={1.75} color="#16a34a" />
                  <span style={{ color: '#15803d', fontWeight: 500 }}>{STATUS_LABEL.done}</span>
                </>
              ) : (
                <span>{STATUS_LABEL[state.status]}</span>
              )}
              {state.status !== 'uploading' && state.status !== 'compressing' && state.size > 0 && (
                <span>· {(state.size / 1024).toFixed(0)} KB</span>
              )}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <AlertCircle size={14} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0 }} />
          <p style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 500 }}>{error}</p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(doc.code, f)
          e.target.value = ''
        }}
      />
    </div>
  )
}
