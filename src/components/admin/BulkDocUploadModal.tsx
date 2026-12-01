import { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  FolderUp,
  Plus,
  FileText,
  CheckCircle,
  AlertCircle,
  Loader2,
  Eye,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import type { DocumentTypeConfig, DokumenItem } from '@/types'

const MAX_PDF_BYTES = 5 * 1024 * 1024

type QueueItemStatus = 'ready' | 'invalid' | 'uploading' | 'done' | 'error'

interface BulkQueueItem {
  id: string
  file: File
  previewUrl: string
  isPdf: boolean
  docType: string
  status: QueueItemStatus
  errorMsg?: string
}

export interface BulkDocUploadModalProps {
  open: boolean
  studentName: string
  jalurLabel?: string
  jalurDocTypes: DocumentTypeConfig[]
  allDocTypes: DocumentTypeConfig[]
  existingDocs: DokumenItem[]
  onUploadSingle: (
    docType: string,
    file: File,
    oldFileId?: string
  ) => Promise<{ ok: boolean; error?: string }>
  onBatchFinished: (successCount: number, failCount: number) => void
  onClose: () => void
}

const KEYWORD_RULES: { code: string; patterns: RegExp[] }[] = [
  { code: 'pas_foto', patterns: [/\bpas[\s_-]?foto\b/i, /\bfoto\b/i, /\bphoto\b/i, /\b3x4\b/i] },
  { code: 'kk', patterns: [/\bkk\b/i, /kartu[\s_-]?keluarga/i, /\bkeluarga\b/i] },
  { code: 'akta_kelahiran', patterns: [/\bakta\b/i, /\bakte\b/i, /kelahiran/i] },
  { code: 'skl_ijazah', patterns: [/\bijazah\b/i, /\bskl\b/i, /kelulusan/i] },
  { code: 'rapor', patterns: [/\brapor\b/i, /\braport\b/i, /\bnilai\b/i] },
  { code: 'sertifikat_prestasi', patterns: [/sertifikat/i, /\bpiagam\b/i, /prestasi/i, /juara/i] },
  { code: 'dokumen_jalur', patterns: [/\bkip\b/i, /\bpkh\b/i, /\bsktm\b/i, /\bmutasi\b/i, /afirmasi/i, /pindah/i, /surat[\s_-]?tugas/i] },
  { code: 'ktp_ayah', patterns: [/ktp[\s_-]?ayah/i, /ayah/i] },
  { code: 'ktp_ibu', patterns: [/ktp[\s_-]?ibu/i, /\bibu\b/i] },
]

function guessDocType(
  fileName: string,
  orderedTypes: DocumentTypeConfig[],
  takenCodes: Set<string>
): string {
  const cleanName = fileName.replace(/\.[^.]+$/, '').toLowerCase()
  const availableCodes = new Set(orderedTypes.map((d) => d.code))

  // 1. Cek aturan kata kunci bawaan
  for (const rule of KEYWORD_RULES) {
    if (availableCodes.has(rule.code) && !takenCodes.has(rule.code)) {
      if (rule.patterns.some((rx) => rx.test(cleanName))) {
        return rule.code
      }
    }
  }

  // 2. Cek kecocokan langsung dengan kode / label dokumen dinamis
  const normalizedName = cleanName.replace(/[^a-z0-9]+/g, ' ').trim()
  for (const dt of orderedTypes) {
    if (takenCodes.has(dt.code)) continue
    const codeWords = dt.code.replace(/_/g, ' ').toLowerCase()
    const labelClean = dt.label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    if (
      (codeWords.length >= 3 && normalizedName.includes(codeWords)) ||
      (labelClean.length >= 4 && normalizedName.includes(labelClean))
    ) {
      return dt.code
    }
  }

  return ''
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function BulkDocUploadModal({
  open,
  studentName,
  jalurLabel,
  jalurDocTypes,
  allDocTypes,
  existingDocs,
  onUploadSingle,
  onBatchFinished,
  onClose,
}: BulkDocUploadModalProps) {
  const [items, setItems] = useState<BulkQueueItem[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [progress, setProgress] = useState({ current: 0, total: 0 })
  const [lightboxItem, setLightboxItem] = useState<BulkQueueItem | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const objectUrlsRef = useRef<string[]>([])

  // Daftar tipe terurut: jalur siswa dulu, lalu lainnya
  const orderedTypes = useMemo(() => {
    const jalurCodes = new Set(jalurDocTypes.map((d) => d.code))
    const others = allDocTypes.filter((d) => !jalurCodes.has(d.code))
    return [...jalurDocTypes, ...others]
  }, [jalurDocTypes, allDocTypes])

  const otherDocTypes = useMemo(() => {
    const jalurCodes = new Set(jalurDocTypes.map((d) => d.code))
    return allDocTypes.filter((d) => !jalurCodes.has(d.code))
  }, [jalurDocTypes, allDocTypes])

  const existingByType = useMemo(() => {
    const map = new Map<string, DokumenItem>()
    existingDocs.forEach((d) => map.set(d.type, d))
    return map
  }, [existingDocs])

  // Bersihkan semua ObjectURL saat modal ditutup/unmount
  useEffect(() => {
    if (!open) {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
      objectUrlsRef.current = []
      setItems([])
      setIsDragging(false)
      setIsUploading(false)
      setProgress({ current: 0, total: 0 })
      setLightboxItem(null)
    }
  }, [open])

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
      objectUrlsRef.current = []
    }
  }, [])

  const addFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return

    setItems((prev) => {
      const takenCodes = new Set(prev.map((it) => it.docType).filter(Boolean))
      const nextItems: BulkQueueItem[] = incoming.map((file, idx) => {
        const isImg = file.type.startsWith('image/')
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

        let status: QueueItemStatus = 'ready'
        let errorMsg: string | undefined

        if (!isImg && !isPdf) {
          status = 'invalid'
          errorMsg = 'Format harus gambar (JPG/PNG/WEBP) atau PDF'
        } else if (isPdf && file.size > MAX_PDF_BYTES) {
          status = 'invalid'
          errorMsg = 'Ukuran PDF melebihi batas 5 MB'
        }

        const previewUrl = isImg || isPdf ? URL.createObjectURL(file) : ''
        if (previewUrl) objectUrlsRef.current.push(previewUrl)

        const guessed = status === 'ready' ? guessDocType(file.name, orderedTypes, takenCodes) : ''
        if (guessed) takenCodes.add(guessed)

        return {
          id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl,
          isPdf,
          docType: guessed,
          status,
          errorMsg,
        }
      })

      return [...prev, ...nextItems]
    })
  }

  const removeItem = (id: string) => {
    if (isUploading) return
    setItems((prev) => {
      const target = prev.find((it) => it.id === id)
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl)
        objectUrlsRef.current = objectUrlsRef.current.filter((u) => u !== target.previewUrl)
      }
      return prev.filter((it) => it.id !== id)
    })
  }

  const updateItemDocType = (id: string, nextDocType: string) => {
    if (isUploading) return
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? { ...it, docType: nextDocType, status: it.status === 'error' ? 'ready' : it.status, errorMsg: undefined }
          : it
      )
    )
  }

  // Hitung kode yang sedang dipilih & deteksi duplikat
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>()
    items.forEach((it) => {
      if (it.status !== 'invalid' && it.docType) {
        counts.set(it.docType, (counts.get(it.docType) ?? 0) + 1)
      }
    })
    return counts
  }, [items])

  const duplicateCodes = useMemo(() => {
    const dups = new Set<string>()
    typeCounts.forEach((c, code) => {
      if (c > 1) dups.add(code)
    })
    return dups
  }, [typeCounts])

  const readyToUpload = items.filter((it) => (it.status === 'ready' || it.status === 'error') && Boolean(it.docType))
  const unmappedValidCount = items.filter((it) => (it.status === 'ready' || it.status === 'error') && !it.docType).length
  const failedCount = items.filter((it) => it.status === 'error').length
  const doneCount = items.filter((it) => it.status === 'done').length
  const canStartUpload =
    !isUploading &&
    readyToUpload.length > 0 &&
    unmappedValidCount === 0 &&
    duplicateCodes.size === 0

  const runBatchUpload = async (onlyFailed = false) => {
    const targets = items.filter((it) => {
      if (!it.docType) return false
      if (onlyFailed) return it.status === 'error'
      return it.status === 'ready' || it.status === 'error'
    })
    if (targets.length === 0) return

    setIsUploading(true)
    setProgress({ current: 0, total: targets.length })

    let okCount = 0
    let errCount = 0

    for (let i = 0; i < targets.length; i++) {
      const item = targets[i]
      setProgress({ current: i + 1, total: targets.length })
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: 'uploading', errorMsg: undefined } : it))
      )

      const oldFileId = existingByType.get(item.docType)?.file_id
      const res = await onUploadSingle(item.docType, item.file, oldFileId)

      if (res.ok) {
        okCount++
        setItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, status: 'done', errorMsg: undefined } : it))
        )
      } else {
        errCount++
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, status: 'error', errorMsg: res.error ?? 'Gagal mengunggah' }
              : it
          )
        )
      }
    }

    setIsUploading(false)
    onBatchFinished(okCount, errCount)
  }

  if (!open) return null

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 400,
          background: 'rgba(15, 23, 42, 0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
        onClick={() => { if (!isUploading) onClose() }}
      >
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 20, opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={{
            width: '100%',
            maxWidth: 640,
            maxHeight: '90dvh',
            background: '#ffffff',
            borderRadius: 16,
            border: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <FolderUp size={18} strokeWidth={1.75} style={{ color: '#1a56db' }} />
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.25 }}>
                  Upload & mapping dokumen sekaligus
                </h2>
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
                  {studentName}{jalurLabel ? ` · Jalur ${jalurLabel}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isUploading}
              onClick={onClose}
              aria-label="Tutup modal upload massal"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: isUploading ? 'not-allowed' : 'pointer',
                opacity: isUploading ? 0.5 : 1,
                flexShrink: 0,
              }}
            >
              <X size={16} strokeWidth={1.75} style={{ color: '#475569' }} />
            </button>
          </div>

          {/* Body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files)
                e.target.value = ''
              }}
            />

            {/* Dropzone */}
            <div
              onDragOver={(e) => { e.preventDefault(); if (!isUploading) setIsDragging(true) }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                if (!isUploading && e.dataTransfer.files) addFiles(e.dataTransfer.files)
              }}
              onClick={() => { if (!isUploading) fileInputRef.current?.click() }}
              style={{
                border: `1.5px dashed ${isDragging ? '#1a56db' : '#cbd5e1'}`,
                background: isDragging ? '#eff6ff' : '#f8fafc',
                borderRadius: 12,
                padding: items.length === 0 ? '28px 20px' : '14px 16px',
                textAlign: 'center',
                cursor: isUploading ? 'not-allowed' : 'pointer',
                opacity: isUploading ? 0.6 : 1,
                transition: 'border-color 0.15s ease-out, background 0.15s ease-out',
                marginBottom: 16,
              }}
            >
              {items.length === 0 ? (
                <>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 12px',
                    }}
                  >
                    <FolderUp size={20} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                  </div>
                  <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
                    Pilih banyak file atau tarik ke sini
                  </p>
                  <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, lineHeight: 1.5 }}>
                    Bisa pilih 2–10 berkas sekaligus (JPG, PNG, WEBP, atau PDF maks. 5 MB). Setelah dipilih, petakan setiap file ke jenis dokumennya.
                  </p>
                </>
              ) : (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#1a56db', fontSize: '0.8125rem', fontWeight: 600 }}>
                  <Plus size={15} strokeWidth={2} /> Tambah file lainnya ke daftar
                </div>
              )}
            </div>

            {/* Progress bar saat uploading */}
            {isUploading && progress.total > 0 && (
              <div
                style={{
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.8125rem', fontWeight: 600, color: '#1e40af' }}>
                    <Loader2 size={15} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} />
                    Mengunggah berkas ke Google Drive...
                  </span>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#1a56db', fontVariantNumeric: 'tabular-nums' }}>
                    {progress.current}/{progress.total}
                  </span>
                </div>
                <div style={{ height: 6, background: '#dbeafe', borderRadius: 999, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.round((progress.current / progress.total) * 100)}%`,
                      height: '100%',
                      background: '#1a56db',
                      borderRadius: 999,
                      transition: 'width 0.25s ease-out',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Warning jika ada duplikat atau belum dipetakan */}
            {items.length > 0 && !isUploading && (duplicateCodes.size > 0 || unmappedValidCount > 0) && (
              <div
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: 10,
                  padding: '10px 12px',
                  marginBottom: 12,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                }}
              >
                <AlertCircle size={15} strokeWidth={1.75} style={{ color: '#b45309', flexShrink: 0, marginTop: 1 }} />
                <p style={{ fontSize: '0.75rem', color: '#92400e', lineHeight: 1.5 }}>
                  {duplicateCodes.size > 0
                    ? 'Ada jenis dokumen yang dipilih lebih dari satu kali. Pastikan setiap file dipetakan ke jenis dokumen yang berbeda.'
                    : `Masih ada ${unmappedValidCount} file yang belum dipilih jenis dokumennya.`}
                </p>
              </div>
            )}

            {/* Daftar File + Mapping */}
            {items.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                    Daftar berkas ({items.length})
                  </span>
                  {doneCount > 0 && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#15803d', fontVariantNumeric: 'tabular-nums' }}>
                      {doneCount} tersimpan
                    </span>
                  )}
                </div>

                {items.map((item) => {
                  const isDup = Boolean(item.docType) && duplicateCodes.has(item.docType)
                  const willReplace = Boolean(item.docType) && existingByType.has(item.docType) && item.status !== 'done'
                  return (
                    <div
                      key={item.id}
                      style={{
                        borderRadius: 10,
                        border: `1px solid ${
                          item.status === 'done'
                            ? '#bbf7d0'
                            : item.status === 'error' || item.status === 'invalid' || isDup
                              ? '#fecaca'
                              : item.status === 'uploading'
                                ? '#93c5fd'
                                : '#e2e8f0'
                        }`,
                        background:
                          item.status === 'done'
                            ? '#f0fdf4'
                            : item.status === 'uploading'
                              ? '#eff6ff'
                              : '#ffffff',
                        padding: 12,
                        display: 'flex',
                        gap: 12,
                        alignItems: 'flex-start',
                      }}
                    >
                      {/* Thumbnail (klik untuk perbesar) */}
                      <button
                        type="button"
                        disabled={!item.previewUrl}
                        onClick={() => item.previewUrl && setLightboxItem(item)}
                        title={item.previewUrl ? 'Klik untuk melihat pratinjau berkas' : undefined}
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: 8,
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          position: 'relative',
                          cursor: item.previewUrl ? 'pointer' : 'default',
                          padding: 0,
                        }}
                      >
                        {!item.isPdf && item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <FileText size={22} strokeWidth={1.75} style={{ color: item.isPdf ? '#1a56db' : '#94a3b8' }} />
                        )}
                        {item.previewUrl && (
                          <span
                            style={{
                              position: 'absolute',
                              right: 3,
                              bottom: 3,
                              width: 18,
                              height: 18,
                              borderRadius: 4,
                              background: 'rgba(15, 23, 42, 0.72)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#ffffff',
                            }}
                          >
                            <Eye size={10} strokeWidth={2} />
                          </span>
                        )}
                      </button>

                      {/* Info + Dropdown Mapping */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <p
                            style={{
                              fontSize: '0.8125rem',
                              fontWeight: 600,
                              color: '#0f172a',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.file.name}
                          </p>
                          <span style={{ fontSize: '0.75rem', color: '#64748b', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                            {formatFileSize(item.file.size)}
                          </span>
                        </div>

                        {item.status === 'invalid' ? (
                          <p style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: 6, fontWeight: 500 }}>
                            {item.errorMsg}
                          </p>
                        ) : (
                          <div style={{ marginTop: 8 }}>
                            <select
                              value={item.docType}
                              disabled={isUploading || item.status === 'done'}
                              onChange={(e) => updateItemDocType(item.id, e.target.value)}
                              style={{
                                fontSize: '0.8125rem',
                                padding: '8px 34px 8px 10px',
                                borderRadius: 8,
                                borderColor: isDup ? '#dc2626' : !item.docType ? '#f59e0b' : '#cbd5e1',
                                background: item.status === 'done' ? '#f8fafc' : '#ffffff',
                              }}
                            >
                              <option value="">-- Pilih jenis dokumen --</option>
                              {jalurDocTypes.length > 0 && (
                                <optgroup label={`Dokumen jalur ${jalurLabel ?? 'siswa'}`}>
                                  {jalurDocTypes.map((dt) => {
                                    const usedElsewhere =
                                      item.docType !== dt.code && (typeCounts.get(dt.code) ?? 0) > 0
                                    const alreadyInDb = existingByType.has(dt.code)
                                    return (
                                      <option key={dt.code} value={dt.code} disabled={usedElsewhere}>
                                        {dt.label}
                                        {alreadyInDb ? ' (Ganti lama)' : ''}
                                        {usedElsewhere ? ' (Sudah dipilih)' : ''}
                                      </option>
                                    )
                                  })}
                                </optgroup>
                              )}
                              {otherDocTypes.length > 0 && (
                                <optgroup label="Dokumen lainnya">
                                  {otherDocTypes.map((dt) => {
                                    const usedElsewhere =
                                      item.docType !== dt.code && (typeCounts.get(dt.code) ?? 0) > 0
                                    const alreadyInDb = existingByType.has(dt.code)
                                    return (
                                      <option key={dt.code} value={dt.code} disabled={usedElsewhere}>
                                        {dt.label}
                                        {alreadyInDb ? ' (Ganti lama)' : ''}
                                        {usedElsewhere ? ' (Sudah dipilih)' : ''}
                                      </option>
                                    )
                                  })}
                                </optgroup>
                              )}
                            </select>

                            {/* Status & Info tags di bawah dropdown */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                              {willReplace && (
                                <span
                                  style={{
                                    fontSize: '0.6875rem',
                                    fontWeight: 600,
                                    color: '#b45309',
                                    background: '#fffbeb',
                                    border: '1px solid #fde68a',
                                    borderRadius: 999,
                                    padding: '1px 8px',
                                  }}
                                >
                                  Mengganti berkas lama
                                </span>
                              )}
                              {item.status === 'uploading' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', fontWeight: 600, color: '#1a56db' }}>
                                  <Loader2 size={13} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} />
                                  Mengunggah...
                                </span>
                              )}
                              {item.status === 'done' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', fontWeight: 600, color: '#15803d' }}>
                                  <CheckCircle size={13} strokeWidth={2} />
                                  Berhasil tersimpan
                                </span>
                              )}
                              {item.status === 'error' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', fontWeight: 600, color: '#dc2626' }}>
                                  <AlertCircle size={13} strokeWidth={2} />
                                  {item.errorMsg ?? 'Gagal mengunggah'}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Remove item button */}
                      {!isUploading && item.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          title="Hapus dari daftar"
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            color: '#64748b',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Trash2 size={13} strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div
            style={{
              padding: '14px 20px',
              borderTop: '1px solid #e2e8f0',
              background: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              disabled={isUploading}
              onClick={onClose}
              style={{
                padding: '10px 16px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: isUploading ? 'not-allowed' : 'pointer',
                opacity: isUploading ? 0.5 : 1,
              }}
            >
              {doneCount > 0 && readyToUpload.length === 0 ? 'Selesai & tutup' : 'Batal'}
            </button>

            <div style={{ display: 'flex', gap: 8 }}>
              {failedCount > 0 && !isUploading && (
                <button
                  type="button"
                  onClick={() => runBatchUpload(true)}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid #fecaca',
                    background: '#fef2f2',
                    color: '#dc2626',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <RotateCcw size={14} strokeWidth={1.75} /> Ulangi gagal ({failedCount})
                </button>
              )}

              {readyToUpload.length > 0 && (
                <button
                  type="button"
                  disabled={!canStartUpload}
                  onClick={() => runBatchUpload(false)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#1a56db',
                    color: '#ffffff',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: canStartUpload ? 'pointer' : 'not-allowed',
                    opacity: canStartUpload ? 1 : 0.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {isUploading ? (
                    <>
                      <Loader2 size={15} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} />
                      Mengunggah...
                    </>
                  ) : (
                    <>
                      <FolderUp size={15} strokeWidth={1.75} />
                      Unggah semua ({readyToUpload.length})
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Lightbox Pratinjau Lokal (untuk membantu identifikasi file sebelum mapping) */}
      <AnimatePresence>
        {lightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 500,
              background: 'rgba(15, 23, 42, 0.9)',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={() => setLightboxItem(null)}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                background: 'rgba(15, 23, 42, 0.75)',
                borderBottom: '1px solid rgba(255,255,255,0.1)',
                flexShrink: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <p
                style={{
                  color: '#ffffff',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: '80%',
                }}
              >
                {lightboxItem.file.name}
              </p>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Tutup pratinjau"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                overflow: 'hidden',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {lightboxItem.isPdf ? (
                <iframe
                  src={lightboxItem.previewUrl}
                  title={lightboxItem.file.name}
                  style={{ width: '100%', height: '100%', border: 'none', borderRadius: 10, background: '#ffffff' }}
                />
              ) : (
                <img
                  src={lightboxItem.previewUrl}
                  alt={lightboxItem.file.name}
                  style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 10 }}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
