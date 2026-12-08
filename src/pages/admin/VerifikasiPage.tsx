import { useState, useMemo, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldCheck, Search, X, CheckCircle, XCircle,
  FileText, User, ChevronRight, ExternalLink, RefreshCw,
  AlertCircle, Clock, CheckCheck, MapPin, Trophy, Heart, ArrowLeftRight,
  SlidersHorizontal, Trash2, ScanLine, Upload, Loader2, FolderUp,
  Pencil, UserPlus, Printer, RotateCcw, ArrowUpDown,
  MessageSquare, Send, Pause, Play, WifiOff
} from 'lucide-react'
import { useSystemStore } from '@/store'
import { useRegistrations } from '@/hooks/useAdminData'
import { useDocumentTypes, getDocLabel } from '@/hooks/useDocumentTypes'
import { compressImage } from '@/lib/utils'
import { uploadToGDrive } from '@/lib/gas'
import { printBuktiPendaftaran } from '@/lib/printBuktiPendaftaran'
import { ensureSingleVerifikasiQueue } from '@/lib/queueSync'
import {
  isWaAutoEnabledLive,
  sendDaftarWa,
  sendVerifikasiWa,
  canSendSlot,
  checkFonnteDeviceStatus,
  WA_SLOT_VERIFIKASI_ENABLED,
  type FonnteDeviceStatus,
} from '@/lib/whatsapp'
import DocumentScannerModal from '@/components/DocumentScannerModal'
import BulkDocUploadModal from '@/components/admin/BulkDocUploadModal'
import AdminRegistrationFormModal, { type AdminRegistrationSubmitPayload } from '@/components/admin/AdminRegistrationFormModal'
import type { Registration, RegistrationStatus, JalurPendaftaran } from '@/types'

const GAS_URL = (import.meta.env.VITE_GAS_UPLOAD_URL as string | undefined)?.trim() ?? ''
const GAS_ENABLED = Boolean(GAS_URL) && !GAS_URL.includes('your-new-script-id') && !GAS_URL.includes('your-script-id')
const MAX_PDF_BYTES = 5 * 1024 * 1024

// ─── Config ───────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<RegistrationStatus, { label: string; color: string; bg: string; border: string; icon: typeof CheckCircle }> = {
  draft:     { label: 'Draft',         color: '#475569', bg: '#f8fafc', border: '#e2e8f0', icon: FileText   },
  submitted: { label: 'Menunggu',      color: '#b45309', bg: '#fffbeb', border: '#fde68a', icon: Clock      },
  verified:  { label: 'Terverifikasi', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0', icon: CheckCheck },
  rejected:  { label: 'Ditolak',       color: '#dc2626', bg: '#fef2f2', border: '#fecaca', icon: XCircle    },
}

const JALUR_CONFIG = {
  domisili: { label: 'Domisili', icon: MapPin },
  prestasi: { label: 'Prestasi', icon: Trophy },
  afirmasi: { label: 'Afirmasi', icon: Heart },
  mutasi:   { label: 'Mutasi',   icon: ArrowLeftRight },
}

type FilterStatus = 'all' | RegistrationStatus
type FilterJalur  = 'all' | 'domisili' | 'prestasi' | 'afirmasi' | 'mutasi'
type SortOption   = 'newest' | 'reg_asc' | 'jarak_asc' | 'skhu_desc' | 'tka_desc'

const SORT_LABELS: Record<SortOption, string> = {
  newest: 'Terbaru',
  reg_asc: 'No. Pendaftaran (SPMB-001)',
  jarak_asc: 'Jarak Terdekat',
  skhu_desc: 'Nilai SKHU Tertinggi',
  tka_desc: 'Nilai TKA Tertinggi',
}

function parseRegNumberSeq(regNo?: string): number {
  const m = /(\d+)$/.exec((regNo ?? '').trim())
  return m ? Number.parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER
}

function parseDistanceMeters(reg: Registration): number | null {
  const jd = reg.jalur_data
  if (!jd) return null
  if (typeof jd.jarak_meter === 'number' && Number.isFinite(jd.jarak_meter)) return jd.jarak_meter
  const raw = (jd.jarak_rumah_ke_sekolah ?? '').trim().toLowerCase().replace(',', '.')
  if (!raw) return null
  const numMatch = /(\d+(\.\d+)?)/.exec(raw)
  if (!numMatch) return null
  const val = Number.parseFloat(numMatch[1])
  if (!Number.isFinite(val)) return null
  if (raw.includes('km')) return Math.round(val * 1000)
  return Math.round(val)
}

function parseScoreNum(raw?: string): number | null {
  if (!raw) return null
  const n = Number.parseFloat(raw.trim().replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

function getTkaAverage(reg: Registration): number | null {
  const mtk = parseScoreNum(reg.data_diri?.nilai_tka_mtk)
  const bindo = parseScoreNum(reg.data_diri?.nilai_tka_bindo)
  if (mtk !== null && bindo !== null) return (mtk + bindo) / 2
  return mtk ?? bindo
}

// ─── Toast ────────────────────────────────────────────────────────────────────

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

// ─── Helpers URL GDrive ──────────────────────────────────────────────────────

function gDriveImageUrl(fileId: string) {
  return `https://drive.google.com/uc?export=view&id=${fileId}`
}
function gDrivePdfUrl(fileId: string) {
  return `https://drive.google.com/file/d/${fileId}/preview`
}
function gDriveViewUrl(fileId: string) {
  return `https://drive.google.com/file/d/${fileId}/view`
}

// ─── Inline Document Preview Modal ───────────────────────────────────────────

function DocPreviewModal({ fileId, name, isPdf, onClose }: {
  fileId: string
  name: string
  isPdf: boolean
  onClose: () => void
}) {
  const embedUrl = isPdf ? gDrivePdfUrl(fileId) : gDriveImageUrl(fileId)
  const viewUrl  = gDriveViewUrl(fileId)

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 300,
        background: 'rgba(15, 23, 42, 0.88)',
        display: 'flex',
        flexDirection: 'column',
      }}
      onClick={onClose}
    >
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          background: 'rgba(15, 23, 42, 0.72)',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          flexShrink: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <p
          style={{
            color: '#ffffff',
            fontWeight: 500,
            fontSize: '0.8125rem',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '70%',
          }}
        >
          {name}
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <a
            href={viewUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: '#93c5fd',
              fontSize: '0.8125rem',
              fontWeight: 500,
              textDecoration: 'none',
            }}
          >
            <ExternalLink size={14} strokeWidth={1.75} /> Buka di Drive
          </a>
          <button
            onClick={onClose}
            aria-label="Tutup pratinjau"
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: 'rgba(255,255,255,0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div
        style={{
          flex: 1,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {isPdf ? (
          <iframe
            src={embedUrl}
            title={name}
            style={{ width: '100%', height: '100%', border: 'none', borderRadius: 10 }}
          />
        ) : (
          <img
            src={embedUrl}
            alt={name}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              borderRadius: 10,
              objectFit: 'contain',
            }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
        )}
      </div>
    </motion.div>
  )
}

// ─── Section Label & Info Row ─────────────────────────────────────────────────

function SectionLabel({ label }: { label: string }) {
  return (
    <p
      style={{
        fontSize: '0.8125rem',
        fontWeight: 600,
        color: '#334155',
        marginBottom: 8,
        marginTop: 16,
      }}
    >
      {label}
    </p>
  )
}

function InfoRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        padding: '8px 0',
        borderBottom: '1px solid #e2e8f0',
      }}
    >
      <span style={{ fontSize: '0.8125rem', color: '#64748b', width: 112, flexShrink: 0, fontWeight: 500 }}>
        {label}
      </span>
      <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#0f172a', lineHeight: 1.45, fontVariantNumeric: 'tabular-nums' }}>
        {value || '—'}
      </span>
    </div>
  )
}

// ─── Detail Bottom Sheet ──────────────────────────────────────────────────────

type DetailTab = 'data' | 'keluarga' | 'jalur' | 'dokumen'

function DetailModal({ reg, initialTab = 'data', onClose, onEdit, onPrint, onVerify, onReject, onRevertStatus, onDelete, onDeleteDoc, onUploadDoc, onUploadBatchItem, onBatchFinished, uploadingDocType, saving }: {
  reg: Registration
  initialTab?: DetailTab
  onClose: () => void
  onEdit: () => void
  onPrint: () => void
  onVerify: () => void
  onReject: (reason: string) => void
  onRevertStatus: () => void
  onDelete: () => void
  onDeleteDoc: (docId: string, fileId?: string) => void
  onUploadDoc: (docType: string, file: File, oldFileId?: string) => Promise<void>
  onUploadBatchItem: (docType: string, file: File, oldFileId?: string) => Promise<{ ok: boolean; error?: string }>
  onBatchFinished: (successCount: number, failCount: number) => void
  uploadingDocType: string | null
  saving: boolean
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab)
  const [rejectMode, setRejectMode] = useState(false)
  const [reason, setReason] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<{ fileId: string; name: string; isPdf: boolean } | null>(null)
  const [scannerTarget, setScannerTarget] = useState<{ docType: string; docLabel: string; oldFileId?: string } | null>(null)
  const [showBulkModal, setShowBulkModal] = useState(false)
  const [extraDocCode, setExtraDocCode] = useState('')

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const uploadTargetRef = useRef<{ docType: string; oldFileId?: string } | null>(null)

  const dd   = reg.data_diri
  const kk   = reg.kondisi_keluarga
  const ortu = reg.data_orang_tua
  const jalur = reg.jalur_data
  const jalurKey = jalur?.jalur as JalurPendaftaran | undefined
  const jalurInfo = jalurKey && jalurKey in JALUR_CONFIG ? JALUR_CONFIG[jalurKey] : null
  const statusInfo = STATUS_CONFIG[reg.status]
  const dokCount = reg.dokumen?.length ?? 0

  const { allTypes, types: jalurDocTypes } = useDocumentTypes({
    onlyActive: true,
    jalur: jalurKey,
  })

  const uploadedTypeSet = useMemo(
    () => new Set((reg.dokumen ?? []).map((d) => d.type)),
    [reg.dokumen]
  )

  const missingDocs = useMemo(
    () => jalurDocTypes.filter((dt) => !uploadedTypeSet.has(dt.code)),
    [jalurDocTypes, uploadedTypeSet]
  )

  const extraDocOptions = useMemo(() => {
    const jalurCodes = new Set(jalurDocTypes.map((d) => d.code))
    return allTypes.filter((dt) => !uploadedTypeSet.has(dt.code) && !jalurCodes.has(dt.code))
  }, [allTypes, jalurDocTypes, uploadedTypeSet])

  const triggerFileUpload = (docType: string, oldFileId?: string) => {
    uploadTargetRef.current = { docType, oldFileId }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
      fileInputRef.current.click()
    }
  }

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const target = uploadTargetRef.current
    if (!file || !target) return
    setExtraDocCode('')
    await onUploadDoc(target.docType, file, target.oldFileId)
  }

  const tabs: { key: DetailTab; label: string; count?: number }[] = [
    { key: 'data',     label: 'Data diri' },
    { key: 'keluarga', label: 'Keluarga' },
    { key: 'jalur',    label: 'Jalur' },
    { key: 'dokumen',  label: 'Dokumen', count: dokCount },
  ]

  const statusOrtu = (s?: string) =>
    s === 'hidup' ? 'Hidup' : s === 'meninggal' ? 'Meninggal' : s === 'tidak_diketahui' ? 'Tidak diketahui' : '—'
  const tinggalLabel = (s?: string) => ({
    ayah_ibu: 'Bersama Ayah & Ibu', ayah: 'Bersama Ayah', ibu: 'Bersama Ibu',
    wali: 'Wali / Keluarga Lain', keluarga_lain: 'Wali / Keluarga Lain',
  }[s ?? ''] ?? '—')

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
            maxWidth: 580,
            maxHeight: '92dvh',
            display: 'flex',
            flexDirection: 'column',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Handle */}
          <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 6px', flexShrink: 0 }}>
            <div style={{ width: 36, height: 4, background: '#cbd5e1', borderRadius: 999 }} />
          </div>

          {/* Header */}
          <div style={{ padding: '0 20px', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
                <h2 style={{ fontWeight: 700, fontSize: '1.0625rem', color: '#0f172a', lineHeight: 1.3 }}>
                  {dd?.nama_lengkap ?? '—'}
                </h2>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {reg.registration_number ?? 'Nomor registrasi belum tersedia'} · {dd?.asal_sekolah ?? '—'}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={onPrint}
                  title="Cetak bukti pendaftaran"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    borderRadius: 8,
                    background: '#f8fafc',
                    color: '#334155',
                    border: '1px solid #cbd5e1',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Printer size={13} strokeWidth={1.75} />
                  Cetak
                </button>
                <button
                  type="button"
                  onClick={onEdit}
                  title="Edit data peserta"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    borderRadius: 8,
                    background: '#eff6ff',
                    color: '#1a56db',
                    border: '1px solid #bfdbfe',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Pencil size={13} strokeWidth={1.75} />
                  Edit
                </button>
                <button
                  onClick={onClose}
                  aria-label="Tutup detail"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    border: '1px solid #e2e8f0',
                    flexShrink: 0,
                  }}
                >
                  <X size={16} strokeWidth={1.75} style={{ color: '#475569' }} />
                </button>
              </div>
            </div>

            {/* Badges */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: statusInfo.color,
                  background: statusInfo.bg,
                  border: `1px solid ${statusInfo.border}`,
                  padding: '2px 10px',
                  borderRadius: 999,
                }}
              >
                <statusInfo.icon size={12} strokeWidth={1.75} />
                {statusInfo.label}
              </span>
              {jalurInfo && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#1a56db',
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    padding: '2px 10px',
                    borderRadius: 999,
                  }}
                >
                  <jalurInfo.icon size={12} strokeWidth={1.75} />
                  {jalurInfo.label}
                </span>
              )}
              {reg.submitted_at && (
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                  Dikirim {new Date(reg.submitted_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              )}
            </div>

            {/* Tab Navigation */}
            <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #e2e8f0' }}>
              {tabs.map((t) => {
                const active = activeTab === t.key
                return (
                  <button
                    key={t.key}
                    onClick={() => setActiveTab(t.key)}
                    style={{
                      flex: 1,
                      padding: '10px 4px',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.8125rem',
                      fontWeight: active ? 600 : 500,
                      color: active ? '#1a56db' : '#64748b',
                      borderBottom: active ? '2px solid #1a56db' : '2px solid transparent',
                      marginBottom: -1,
                      transition: 'color 0.15s ease-out',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {t.label}
                    {t.count !== undefined && t.count > 0 && (
                      <span
                        style={{
                          background: active ? '#1a56db' : '#e2e8f0',
                          color: active ? '#ffffff' : '#475569',
                          borderRadius: 999,
                          padding: '1px 6px',
                          fontSize: '0.6875rem',
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Tab Content — scrollable */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '4px 20px 20px' }}>
            {/* ── TAB: Data Diri ── */}
            {activeTab === 'data' && (
              <div>
                <SectionLabel label="Identitas siswa" />
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                  <InfoRow label="Nama lengkap" value={dd?.nama_lengkap} />
                  <InfoRow label="NISN" value={dd?.nisn} />
                  <InfoRow label="NIK" value={dd?.nik} />
                  {dd?.no_kk && <InfoRow label="No. KK" value={dd.no_kk} />}
                  <InfoRow label="Tempat lahir" value={dd?.tempat_lahir} />
                  <InfoRow label="Tanggal lahir" value={dd?.tanggal_lahir ? new Date(dd.tanggal_lahir).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : undefined} />
                  <InfoRow label="Jenis kelamin" value={dd?.jenis_kelamin === 'L' ? 'Laki-laki' : dd?.jenis_kelamin === 'P' ? 'Perempuan' : undefined} />
                  <InfoRow label="Agama" value={dd?.agama} />
                </div>

                <SectionLabel label="Alamat tempat tinggal" />
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                  <InfoRow label="Alamat" value={dd?.alamat} />
                  <InfoRow label="RT / RW" value={dd?.rt || dd?.rw ? `${dd?.rt || '-'} / ${dd?.rw || '-'}` : undefined} />
                  <InfoRow label="Desa / kelurahan" value={dd?.desa} />
                  <InfoRow label="Kecamatan" value={dd?.kecamatan} />
                  {dd?.kabupaten && <InfoRow label="Kabupaten" value={dd.kabupaten} />}
                  {dd?.provinsi && <InfoRow label="Provinsi" value={dd.provinsi} />}
                </div>

                <SectionLabel label="Sekolah asal, nilai & kontak" />
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                  <InfoRow label="Asal sekolah" value={dd?.asal_sekolah} />
                  {dd?.nilai_rata_skhu && <InfoRow label="Rata-rata SKHU" value={dd.nilai_rata_skhu} />}
                  {dd?.nilai_tka_mtk && <InfoRow label="TKA Matematika" value={dd.nilai_tka_mtk} />}
                  {dd?.nilai_tka_bindo && <InfoRow label="TKA B. Indonesia" value={dd.nilai_tka_bindo} />}
                  <InfoRow label="No. HP / WA" value={dd?.no_hp} />
                </div>
              </div>
            )}

            {/* ── TAB: Keluarga ── */}
            {activeTab === 'keluarga' && (
              <div>
                <SectionLabel label="Kondisi keluarga" />
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                  <InfoRow label="Status ayah" value={statusOrtu(kk?.status_ayah)} />
                  <InfoRow label="Status ibu" value={statusOrtu(kk?.status_ibu)} />
                  <InfoRow label="Tinggal bersama" value={tinggalLabel(kk?.tinggal_bersama)} />
                  <InfoRow label="Memiliki wali" value={kk?.memiliki_wali ? 'Ya' : 'Tidak'} />
                </div>

                {ortu?.ayah && (
                  <>
                    <SectionLabel label="Data ayah" />
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                      <InfoRow label="Nama" value={ortu.ayah.nama} />
                      {ortu.ayah.nik && <InfoRow label="NIK" value={ortu.ayah.nik} />}
                      {ortu.ayah.pendidikan && <InfoRow label="Pendidikan" value={ortu.ayah.pendidikan} />}
                      <InfoRow label="Pekerjaan" value={ortu.ayah.pekerjaan} />
                      {ortu.ayah.penghasilan && <InfoRow label="Penghasilan" value={ortu.ayah.penghasilan} />}
                      <InfoRow label="No. HP / WA" value={ortu.ayah.no_hp} />
                    </div>
                  </>
                )}

                {ortu?.ibu && (
                  <>
                    <SectionLabel label="Data ibu" />
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                      <InfoRow label="Nama" value={ortu.ibu.nama} />
                      {ortu.ibu.nik && <InfoRow label="NIK" value={ortu.ibu.nik} />}
                      {ortu.ibu.pendidikan && <InfoRow label="Pendidikan" value={ortu.ibu.pendidikan} />}
                      <InfoRow label="Pekerjaan" value={ortu.ibu.pekerjaan} />
                      {ortu.ibu.penghasilan && <InfoRow label="Penghasilan" value={ortu.ibu.penghasilan} />}
                      <InfoRow label="No. HP / WA" value={ortu.ibu.no_hp} />
                    </div>
                  </>
                )}

                {ortu?.wali && (
                  <>
                    <SectionLabel label="Data wali" />
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                      <InfoRow label="Nama" value={ortu.wali.nama} />
                      <InfoRow label="Hubungan" value={ortu.wali.hubungan} />
                      {ortu.wali.nik && <InfoRow label="NIK" value={ortu.wali.nik} />}
                      <InfoRow label="No. HP / WA" value={ortu.wali.no_hp} />
                    </div>
                  </>
                )}

                {!kk && !ortu && (
                  <p style={{ textAlign: 'center', color: '#64748b', fontSize: '0.8125rem', padding: '24px 0' }}>
                    Data keluarga belum diisi
                  </p>
                )}
              </div>
            )}

            {/* ── TAB: Jalur ── */}
            {activeTab === 'jalur' && (
              <div>
                <SectionLabel label="Jalur pendaftaran" />
                {jalur ? (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '4px 12px' }}>
                    <InfoRow label="Jalur" value={jalurInfo?.label ?? jalur.jalur} />
                    {jalur.jalur === 'domisili' && (
                      <InfoRow label="Jarak rumah" value={jalur.jarak_rumah_ke_sekolah} />
                    )}
                    {jalur.jalur === 'prestasi' && (
                      <>
                        <InfoRow label="Jenis prestasi" value={jalur.jenis_prestasi} />
                        {jalur.peringkat_prestasi && <InfoRow label="Peringkat" value={jalur.peringkat_prestasi} />}
                        <InfoRow label="Tingkat" value={jalur.tingkat_prestasi} />
                      </>
                    )}
                    {jalur.jalur === 'afirmasi' && (
                      <>
                        <InfoRow label="Jenis afirmasi" value={jalur.jenis_afirmasi} />
                        <InfoRow label="No. PKH/KPS" value={jalur.no_pkh} />
                      </>
                    )}
                    {jalur.jalur === 'mutasi' && (
                      <>
                        <InfoRow label="Alasan mutasi" value={jalur.alasan_mutasi} />
                        <InfoRow label="Asal daerah" value={jalur.asal_daerah} />
                      </>
                    )}
                  </div>
                ) : (
                  <p style={{ textAlign: 'center', color: '#64748b', fontSize: '0.8125rem', padding: '24px 0' }}>
                    Data jalur belum diisi
                  </p>
                )}

                {reg.status === 'rejected' && reg.rejection_reason && (
                  <>
                    <SectionLabel label="Alasan penolakan" />
                    <div
                      style={{
                        padding: '12px',
                        background: '#fef2f2',
                        borderRadius: 10,
                        border: '1px solid #fecaca',
                      }}
                    >
                      <p style={{ fontSize: '0.8125rem', color: '#dc2626', lineHeight: 1.5 }}>
                        {reg.rejection_reason}
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── TAB: Dokumen ── */}
            {activeTab === 'dokumen' && (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  style={{ display: 'none' }}
                  onChange={handleFileInputChange}
                />

                {!GAS_ENABLED && (
                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: 10,
                      padding: '10px 12px',
                      marginTop: 12,
                      fontSize: '0.75rem',
                      color: '#92400e',
                      lineHeight: 1.5,
                    }}
                  >
                    Layanan Google Drive (<code>VITE_GAS_UPLOAD_URL</code>) belum dikonfigurasi. Fitur scan dan unggah berkas oleh panitia memerlukan URL Google Apps Script aktif.
                  </div>
                )}

                {/* Banner Aksi Bulk Upload + Mapping */}
                <div
                  style={{
                    marginTop: 12,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e40af' }}>
                      Upload banyak berkas sekaligus
                    </p>
                    <p style={{ fontSize: '0.75rem', color: '#475569', marginTop: 2, lineHeight: 1.4 }}>
                      Pilih beberapa file sekaligus lalu petakan ke jenis dokumennya.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(uploadingDocType) || saving || !GAS_ENABLED}
                    onClick={() => setShowBulkModal(true)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#1a56db',
                      color: '#ffffff',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: Boolean(uploadingDocType) || saving || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                      opacity: Boolean(uploadingDocType) || saving || !GAS_ENABLED ? 0.55 : 1,
                      flexShrink: 0,
                    }}
                  >
                    <FolderUp size={14} strokeWidth={1.75} /> Bulk upload
                  </button>
                </div>

                <SectionLabel label={`Dokumen terunggah (${dokCount})`} />
                {dokCount === 0 ? (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '24px 16px',
                      color: '#64748b',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                    }}
                  >
                    <FileText size={28} strokeWidth={1.5} style={{ opacity: 0.45, margin: '0 auto 8px' }} />
                    <p style={{ fontSize: '0.8125rem' }}>Siswa belum mengunggah dokumen. Panitia dapat memindai atau mengunggah berkas di bawah.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {reg.dokumen!.map((d) => {
                      const isImg = /\.(jpg|jpeg|png|webp)$/i.test(d.file_name)
                      const isPdf = d.file_name.toLowerCase().endsWith('.pdf')
                      const canPreview = (isImg || isPdf) && !!d.file_id
                      const docLabel = getDocLabel(d.type, allTypes)
                      const isUploadingThis = uploadingDocType === d.type
                      const isBusy = Boolean(uploadingDocType) || saving
                      return (
                        <div
                          key={d.id}
                          style={{
                            borderRadius: 10,
                            border: '1px solid #e2e8f0',
                            overflow: 'hidden',
                            background: '#ffffff',
                          }}
                        >
                          {isImg && d.file_id && (
                            <div
                              onClick={() => setPreviewDoc({ fileId: d.file_id!, name: d.file_name, isPdf: false })}
                              style={{
                                cursor: 'pointer',
                                height: 140,
                                background: '#f8fafc',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden',
                                position: 'relative',
                                borderBottom: '1px solid #e2e8f0',
                              }}
                            >
                              <img
                                src={gDriveImageUrl(d.file_id)}
                                alt={d.file_name}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                loading="lazy"
                                onError={(e) => {
                                  const el = e.target as HTMLImageElement
                                  el.style.display = 'none'
                                }}
                              />
                              <div
                                style={{
                                  position: 'absolute',
                                  bottom: 8,
                                  right: 8,
                                  background: 'rgba(15, 23, 42, 0.72)',
                                  borderRadius: 6,
                                  padding: '4px 8px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <ExternalLink size={11} strokeWidth={1.75} style={{ color: '#ffffff' }} />
                                <span style={{ fontSize: '0.6875rem', color: '#ffffff', fontWeight: 500 }}>Perbesar</span>
                              </div>
                            </div>
                          )}

                          {isPdf && d.file_id && (
                            <div
                              onClick={() => setPreviewDoc({ fileId: d.file_id!, name: d.file_name, isPdf: true })}
                              style={{
                                cursor: 'pointer',
                                height: 72,
                                background: '#f8fafc',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                              }}
                            >
                              <FileText size={22} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1a56db' }}>
                                Buka dokumen PDF
                              </span>
                            </div>
                          )}

                          {/* Footer row */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 12px',
                              gap: 8,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                              <FileText size={15} strokeWidth={1.75} style={{ color: '#1a56db', flexShrink: 0 }} />
                              <div style={{ minWidth: 0 }}>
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
                                  {docLabel}
                                </p>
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
                                  {d.file_name}
                                </p>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                              {canPreview && d.file_id && (
                                <button
                                  onClick={() => setPreviewDoc({ fileId: d.file_id!, name: d.file_name, isPdf })}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '6px 10px',
                                    borderRadius: 8,
                                    background: '#eff6ff',
                                    border: '1px solid #bfdbfe',
                                    cursor: 'pointer',
                                    color: '#1a56db',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                  }}
                                >
                                  <ExternalLink size={12} strokeWidth={1.75} /> Lihat
                                </button>
                              )}
                              {d.file_id && !canPreview && (
                                <a
                                  href={gDriveViewUrl(d.file_id)}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ display: 'flex', alignItems: 'center', color: '#1a56db', padding: 6 }}
                                >
                                  <ExternalLink size={14} strokeWidth={1.75} />
                                </a>
                              )}
                              {deletingDocId === d.id ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <button
                                    onClick={() => { onDeleteDoc(d.id, d.file_id); setDeletingDocId(null) }}
                                    disabled={isBusy}
                                    style={{
                                      fontSize: '0.75rem',
                                      fontWeight: 600,
                                      color: '#ffffff',
                                      background: '#dc2626',
                                      border: 'none',
                                      borderRadius: 6,
                                      padding: '5px 8px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    onClick={() => setDeletingDocId(null)}
                                    style={{
                                      fontSize: '0.75rem',
                                      fontWeight: 500,
                                      color: '#475569',
                                      background: '#f1f5f9',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: 6,
                                      padding: '5px 8px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setDeletingDocId(d.id)}
                                  disabled={isBusy}
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 8,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#dc2626',
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    cursor: isBusy ? 'not-allowed' : 'pointer',
                                    opacity: isBusy ? 0.5 : 1,
                                  }}
                                  title="Hapus dokumen"
                                >
                                  <Trash2 size={14} strokeWidth={1.75} />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Panitia Replace Bar: Scan ulang / Ganti file */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '8px 12px',
                              borderTop: '1px solid #f1f5f9',
                              background: '#f8fafc',
                            }}
                          >
                            {isUploadingThis ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  color: '#1a56db',
                                }}
                              >
                                <Loader2 size={14} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} />
                                Mengunggah berkas pengganti ke Drive...
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy || !GAS_ENABLED}
                                  onClick={() => setScannerTarget({ docType: d.type, docLabel, oldFileId: d.file_id })}
                                  style={{
                                    flex: 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    padding: '7px 10px',
                                    borderRadius: 8,
                                    background: '#eff6ff',
                                    border: '1px solid #bfdbfe',
                                    color: '#1a56db',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: isBusy || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                                    opacity: isBusy || !GAS_ENABLED ? 0.55 : 1,
                                  }}
                                >
                                  <ScanLine size={14} strokeWidth={1.75} /> Scan ulang
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy || !GAS_ENABLED}
                                  onClick={() => triggerFileUpload(d.type, d.file_id)}
                                  style={{
                                    flex: 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    padding: '7px 10px',
                                    borderRadius: 8,
                                    background: '#ffffff',
                                    border: '1px solid #cbd5e1',
                                    color: '#334155',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: isBusy || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                                    opacity: isBusy || !GAS_ENABLED ? 0.55 : 1,
                                  }}
                                >
                                  <Upload size={14} strokeWidth={1.75} /> Ganti file
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* ── Dokumen Jalur yang Belum Diunggah (bisa dibantu panitia) ── */}
                {missingDocs.length > 0 && (
                  <>
                    <SectionLabel label={`Belum diunggah (${missingDocs.length})`} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {missingDocs.map((dt) => {
                        const isUploadingThis = uploadingDocType === dt.code
                        const isBusy = Boolean(uploadingDocType) || saving
                        return (
                          <div
                            key={dt.id}
                            style={{
                              borderRadius: 10,
                              border: '1px dashed #cbd5e1',
                              background: '#f8fafc',
                              padding: '10px 12px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <div style={{ minWidth: 0 }}>
                                <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a' }}>
                                  {dt.label}
                                </p>
                                {dt.hint && (
                                  <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                                    {dt.hint}
                                  </p>
                                )}
                              </div>
                              <span
                                style={{
                                  fontSize: '0.6875rem',
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: dt.is_required ? '#fef2f2' : '#e2e8f0',
                                  color: dt.is_required ? '#dc2626' : '#475569',
                                  flexShrink: 0,
                                }}
                              >
                                {dt.is_required ? 'Wajib' : 'Opsional'}
                              </span>
                            </div>

                            {isUploadingThis ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  color: '#1a56db',
                                }}
                              >
                                <Loader2 size={14} strokeWidth={2} style={{ animation: 'spin 0.8s linear infinite' }} />
                                Mengunggah berkas ke Drive...
                              </span>
                            ) : (
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                  type="button"
                                  disabled={isBusy || !GAS_ENABLED}
                                  onClick={() => setScannerTarget({ docType: dt.code, docLabel: dt.label })}
                                  style={{
                                    flex: 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    padding: '7px 10px',
                                    borderRadius: 8,
                                    background: '#1a56db',
                                    border: 'none',
                                    color: '#ffffff',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: isBusy || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                                    opacity: isBusy || !GAS_ENABLED ? 0.55 : 1,
                                  }}
                                >
                                  <ScanLine size={14} strokeWidth={1.75} /> Scan
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy || !GAS_ENABLED}
                                  onClick={() => triggerFileUpload(dt.code)}
                                  style={{
                                    flex: 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    padding: '7px 10px',
                                    borderRadius: 8,
                                    background: '#ffffff',
                                    border: '1px solid #cbd5e1',
                                    color: '#334155',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: isBusy || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                                    opacity: isBusy || !GAS_ENABLED ? 0.55 : 1,
                                  }}
                                >
                                  <Upload size={14} strokeWidth={1.75} /> Upload file
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </>
                )}

                {/* ── Unggah Jenis Dokumen Tambahan (di luar jalur standar) ── */}
                {extraDocOptions.length > 0 && (
                  <>
                    <SectionLabel label="Tambah dokumen lainnya" />
                    <div
                      style={{
                        borderRadius: 10,
                        border: '1px solid #e2e8f0',
                        background: '#f8fafc',
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <select
                        value={extraDocCode}
                        onChange={(e) => setExtraDocCode(e.target.value)}
                        style={{ fontSize: '0.8125rem', padding: '9px 36px 9px 12px', borderRadius: 8 }}
                      >
                        <option value="">Pilih jenis dokumen tambahan...</option>
                        {extraDocOptions.map((dt) => (
                          <option key={dt.id} value={dt.code}>
                            {dt.label}
                          </option>
                        ))}
                      </select>
                      {extraDocCode && (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            disabled={Boolean(uploadingDocType) || saving || !GAS_ENABLED}
                            onClick={() => {
                              const found = extraDocOptions.find((d) => d.code === extraDocCode)
                              if (found) setScannerTarget({ docType: found.code, docLabel: found.label })
                            }}
                            style={{
                              flex: 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: '#1a56db',
                              border: 'none',
                              color: '#ffffff',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: Boolean(uploadingDocType) || saving || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                              opacity: Boolean(uploadingDocType) || saving || !GAS_ENABLED ? 0.55 : 1,
                            }}
                          >
                            <ScanLine size={14} strokeWidth={1.75} /> Scan
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(uploadingDocType) || saving || !GAS_ENABLED}
                            onClick={() => triggerFileUpload(extraDocCode)}
                            style={{
                              flex: 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              color: '#334155',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: Boolean(uploadingDocType) || saving || !GAS_ENABLED ? 'not-allowed' : 'pointer',
                              opacity: Boolean(uploadingDocType) || saving || !GAS_ENABLED ? 0.55 : 1,
                            }}
                          >
                            <Upload size={14} strokeWidth={1.75} /> Upload file
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            <div style={{ height: 20 }} />

            {/* Actions — Verifikasi/Tolak (hanya untuk submitted) */}
            {reg.status === 'submitted' && (
              <div style={{ marginBottom: 12 }}>
                {!rejectMode ? (
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      onClick={() => setRejectMode(true)}
                      disabled={saving}
                      style={{
                        flex: 1,
                        padding: '12px',
                        borderRadius: 10,
                        border: '1px solid #fecaca',
                        background: '#fef2f2',
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        color: '#dc2626',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      <XCircle size={16} strokeWidth={1.75} /> Tolak
                    </button>
                    <button
                      onClick={onVerify}
                      disabled={saving}
                      style={{
                        flex: 2,
                        padding: '12px',
                        borderRadius: 10,
                        border: 'none',
                        background: '#15803d',
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        color: '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      {saving
                        ? <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                        : <CheckCircle size={16} strokeWidth={1.75} />}
                      Verifikasi berkas
                    </button>
                  </div>
                ) : (
                  <div>
                    <label
                      style={{
                        fontSize: '0.8125rem',
                        fontWeight: 600,
                        color: '#334155',
                        display: 'block',
                        marginBottom: 8,
                      }}
                    >
                      Alasan penolakan
                    </label>
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={3}
                      placeholder="Tulis alasan penolakan secara jelas..."
                      style={{ resize: 'none', marginBottom: 10, fontSize: '0.875rem' }}
                    />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => setRejectMode(false)}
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
                        onClick={() => reason.trim() && onReject(reason)}
                        disabled={saving || !reason.trim()}
                        style={{
                          flex: 2,
                          padding: '12px',
                          borderRadius: 10,
                          border: 'none',
                          background: '#dc2626',
                          fontWeight: 600,
                          fontSize: '0.875rem',
                          color: '#ffffff',
                          cursor: reason.trim() ? 'pointer' : 'not-allowed',
                          opacity: reason.trim() ? 1 : 0.5,
                        }}
                      >
                        Konfirmasi tolak
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Actions — Kembalikan Status / Verifikasi Ulang (untuk verified atau rejected) */}
            {(reg.status === 'verified' || reg.status === 'rejected') && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={onRevertStatus}
                  disabled={saving}
                  style={{
                    flex: 1,
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid #fde68a',
                    background: '#fffbeb',
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    color: '#b45309',
                    cursor: saving ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  {reg.status === 'verified' ? 'Batalkan verifikasi' : 'Kembalikan ke Menunggu'}
                </button>
                {reg.status === 'rejected' && (
                  <button
                    type="button"
                    onClick={onVerify}
                    disabled={saving}
                    style={{
                      flex: 1,
                      padding: '11px 12px',
                      borderRadius: 10,
                      border: 'none',
                      background: '#15803d',
                      fontWeight: 600,
                      fontSize: '0.8125rem',
                      color: '#ffffff',
                      cursor: saving ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <CheckCircle size={15} strokeWidth={1.75} />
                    Verifikasi sekarang
                  </button>
                )}
              </div>
            )}

            {/* Hapus Data Pendaftar */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
              {!deleteConfirm ? (
                <button
                  onClick={() => setDeleteConfirm(true)}
                  disabled={saving}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid #fecaca',
                    background: '#ffffff',
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    color: '#dc2626',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <Trash2 size={14} strokeWidth={1.75} /> Hapus data pendaftar
                </button>
              ) : (
                <div style={{ background: '#fef2f2', borderRadius: 10, padding: 14, border: '1px solid #fecaca' }}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'flex-start' }}>
                    <AlertCircle size={16} strokeWidth={1.75} style={{ color: '#dc2626', flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <p style={{ fontWeight: 600, fontSize: '0.875rem', color: '#dc2626' }}>Konfirmasi hapus data</p>
                      <p style={{ fontSize: '0.8125rem', color: '#991b1b', marginTop: 4, lineHeight: 1.5 }}>
                        Data pendaftaran <strong>{reg.data_diri?.nama_lengkap ?? 'peserta ini'}</strong> beserta seluruh dokumennya akan dihapus permanen.
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => setDeleteConfirm(false)}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: 8,
                        border: '1px solid #fecaca',
                        background: '#ffffff',
                        fontWeight: 600,
                        fontSize: '0.8125rem',
                        color: '#dc2626',
                        cursor: 'pointer',
                      }}
                    >
                      Batal
                    </button>
                    <button
                      onClick={onDelete}
                      disabled={saving}
                      style={{
                        flex: 2,
                        padding: '10px',
                        borderRadius: 8,
                        border: 'none',
                        background: '#dc2626',
                        fontWeight: 600,
                        fontSize: '0.8125rem',
                        color: '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      {saving
                        ? <RefreshCw size={14} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
                        : <Trash2 size={14} strokeWidth={1.75} />}
                      Ya, hapus permanen
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Document Preview Overlay */}
      <AnimatePresence>
        {previewDoc && (
          <DocPreviewModal
            fileId={previewDoc.fileId}
            name={previewDoc.name}
            isPdf={previewDoc.isPdf}
            onClose={() => setPreviewDoc(null)}
          />
        )}
      </AnimatePresence>

      {/* CamScanner Modal untuk Panitia */}
      <DocumentScannerModal
        open={Boolean(scannerTarget)}
        docLabel={scannerTarget?.docLabel ?? 'Dokumen'}
        docType={scannerTarget?.docType ?? 'dokumen'}
        onClose={() => setScannerTarget(null)}
        onComplete={(file) => {
          if (!scannerTarget) return
          const target = scannerTarget
          setScannerTarget(null)
          setExtraDocCode('')
          void onUploadDoc(target.docType, file, target.oldFileId)
        }}
      />

      {/* Bulk Upload & Mapping Modal untuk Panitia */}
      <BulkDocUploadModal
        open={showBulkModal}
        studentName={dd?.nama_lengkap ?? reg.nama_lengkap ?? 'Peserta'}
        jalurLabel={jalurInfo?.label}
        jalurDocTypes={jalurDocTypes}
        allDocTypes={allTypes}
        existingDocs={reg.dokumen ?? []}
        onUploadSingle={onUploadBatchItem}
        onBatchFinished={onBatchFinished}
        onClose={() => setShowBulkModal(false)}
      />
    </>
  )
}

// ─── Filter Sheet ─────────────────────────────────────────────────────────────

function FilterSheet({ filterStatus, filterJalur, onStatus, onJalur, onClose }: {
  filterStatus: FilterStatus
  filterJalur: FilterJalur
  onStatus: (s: FilterStatus) => void
  onJalur: (j: FilterJalur) => void
  onClose: () => void
}) {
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
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          <div style={{ width: 36, height: 4, background: '#cbd5e1', borderRadius: 999 }} />
        </div>
        <h3 style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a', marginBottom: 16 }}>
          Filter pendaftar
        </h3>

        <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', marginBottom: 8 }}>Status</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {(['all', 'submitted', 'verified', 'rejected', 'draft'] as FilterStatus[]).map((s) => {
            const active = filterStatus === s
            return (
              <button
                key={s}
                onClick={() => onStatus(s)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  fontSize: '0.8125rem',
                  fontWeight: active ? 600 : 500,
                  border: `1px solid ${active ? '#1a56db' : '#e2e8f0'}`,
                  background: active ? '#1a56db' : '#ffffff',
                  color: active ? '#ffffff' : '#475569',
                }}
              >
                {s === 'all' ? 'Semua' : STATUS_CONFIG[s as RegistrationStatus].label}
              </button>
            )
          })}
        </div>

        <p style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', marginBottom: 8 }}>Jalur</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(['all', 'domisili', 'prestasi', 'afirmasi', 'mutasi'] as FilterJalur[]).map((j) => {
            const active = filterJalur === j
            return (
              <button
                key={j}
                onClick={() => onJalur(j)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  fontSize: '0.8125rem',
                  fontWeight: active ? 600 : 500,
                  border: `1px solid ${active ? '#1a56db' : '#e2e8f0'}`,
                  background: active ? '#eff6ff' : '#ffffff',
                  color: active ? '#1a56db' : '#475569',
                }}
              >
                {j === 'all' ? 'Semua jalur' : JALUR_CONFIG[j].label}
              </button>
            )
          })}
        </div>

        <button
          onClick={onClose}
          style={{
            width: '100%',
            marginTop: 20,
            padding: '12px',
            borderRadius: 10,
            border: 'none',
            background: '#1a56db',
            fontWeight: 600,
            fontSize: '0.9375rem',
            color: '#ffffff',
            cursor: 'pointer',
          }}
        >
          Terapkan filter
        </button>
      </motion.div>
    </motion.div>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function VerifikasiPage() {
  const { academicYear, studentUploadEnabled, waAutoEnabled } = useSystemStore()
  const {
    registrations, loading, error, refresh,
    verifyRegistration, rejectRegistration, resetStatusToSubmitted, deleteRegistration,
    deleteDocument, upsertDocument,
    updateRegistrationData, createManualRegistration,
  } = useRegistrations()
  const { allTypes: allDocTypes } = useDocumentTypes()

  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all')
  const [filterJalur, setFilterJalur] = useState<FilterJalur>('all')
  const [sortBy, setSortBy] = useState<SortOption>('newest')
  const [selected, setSelected] = useState<Registration | null>(null)
  const [detailInitialTab, setDetailInitialTab] = useState<DetailTab>('data')
  const [formModalMode, setFormModalMode] = useState<'create' | 'edit' | null>(null)
  const [showFilter, setShowFilter] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)

  // State Deteksi & Bulk Kirim Ulang WA Tertunda (anti-blokir jeda aman)
  const [waDevice, setWaDevice] = useState<FonnteDeviceStatus | null>(null)
  const [checkingWaDevice, setCheckingWaDevice] = useState(false)
  const [showPendingWaList, setShowPendingWaList] = useState(false)
  const [waBulkRunning, setWaBulkRunning] = useState(false)
  const [waBulkPaused, setWaBulkPaused] = useState(false)
  const [waBulkPhase, setWaBulkPhase] = useState('')
  const [waBulkTarget, setWaBulkTarget] = useState('')
  const [waBulkCountdown, setWaBulkCountdown] = useState(0)
  const [waBulkStats, setWaBulkStats] = useState({ total: 0, done: 0, sent: 0, failed: 0 })
  const [waBulkLastError, setWaBulkLastError] = useState<string | null>(null)
  const waBulkAbortRef = useRef(false)
  const waBulkPauseRef = useRef(false)

  const refreshWaDevice = async () => {
    setCheckingWaDevice(true)
    const status = await checkFonnteDeviceStatus()
    setWaDevice(status)
    setCheckingWaDevice(false)
    return status
  }

  useEffect(() => {
    refreshWaDevice()
    return () => {
      waBulkAbortRef.current = true
    }
  }, [])

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  // Deteksi pendaftar yang belum menerima WA Daftar (status Menunggu) atau WA Terverifikasi (status Verified)
  const pendingWaTasks = useMemo(() => {
    type PendingWaTask = {
      reg: Registration
      slot: 'daftar' | 'verifikasi'
      phone: string
      nama: string
      regNumber: string
    }
    const tasks: PendingWaTask[] = []
    for (const r of registrations) {
      const phone = (r.data_diri?.no_hp || r.no_hp || '').trim()
      if (!phone) continue
      const nama = r.data_diri?.nama_lengkap || r.nama_lengkap || 'Calon Peserta Didik'
      const regNumber = r.registration_number || 'SPMB'

      if (r.status === 'submitted' && canSendSlot(r.wa_log, 'daftar').allowed) {
        tasks.push({ reg: r, slot: 'daftar', phone, nama, regNumber })
      } else if (WA_SLOT_VERIFIKASI_ENABLED && r.status === 'verified' && canSendSlot(r.wa_log, 'verifikasi').allowed) {
        tasks.push({ reg: r, slot: 'verifikasi', phone, nama, regNumber })
      }
    }
    return tasks.sort((a, b) => parseRegNumberSeq(a.regNumber) - parseRegNumberSeq(b.regNumber))
  }, [registrations])

  const pendingDaftarCount = useMemo(
    () => pendingWaTasks.filter((t) => t.slot === 'daftar').length,
    [pendingWaTasks]
  )
  const pendingVerifCount = useMemo(
    () => pendingWaTasks.filter((t) => t.slot === 'verifikasi').length,
    [pendingWaTasks]
  )

  const sleepBulkWithCountdown = async (seconds: number, label: string): Promise<boolean> => {
    let remaining = seconds
    setWaBulkPhase(label)
    setWaBulkCountdown(remaining)
    while (remaining > 0) {
      if (waBulkAbortRef.current) return false
      if (waBulkPauseRef.current) {
        setWaBulkPhase('Dijeda panitia — klik Lanjutkan kapan saja')
        await new Promise((r) => setTimeout(r, 300))
        continue
      }
      setWaBulkPhase(label)
      setWaBulkCountdown(remaining)
      await new Promise((r) => setTimeout(r, 1000))
      remaining--
    }
    setWaBulkCountdown(0)
    return !waBulkAbortRef.current
  }

  const handleStartBulkResendWa = async () => {
    const waActive = await isWaAutoEnabledLive(waAutoEnabled)
    if (!waActive) {
      showToast('Aktifkan dulu Notifikasi WA Otomatis di menu Sistem', 'error')
      return
    }
    const devStatus = await refreshWaDevice()
    if (!devStatus.unavailableLocal && !devStatus.connected) {
      showToast('WA Business di Fonnte sedang terputus — scan ulang QR di Fonnte dulu', 'error')
      return
    }
    const queue = [...pendingWaTasks]
    if (queue.length === 0) {
      showToast('Semua pendaftar sudah menerima pesan WA', 'success')
      return
    }

    const GROUP_SIZE = 15
    const GROUP_REST_SEC = 5 * 60
    const totalGroups = Math.ceil(queue.length / GROUP_SIZE)

    waBulkAbortRef.current = false
    waBulkPauseRef.current = false
    setWaBulkRunning(true)
    setWaBulkPaused(false)
    setWaBulkLastError(null)
    setWaBulkStats({ total: queue.length, done: 0, sent: 0, failed: 0 })

    let sent = 0
    let failed = 0

    for (let i = 0; i < queue.length; i++) {
      while (waBulkPauseRef.current && !waBulkAbortRef.current) {
        setWaBulkPhase('Dijeda panitia — klik Lanjutkan kapan saja')
        await new Promise((r) => setTimeout(r, 300))
      }
      if (waBulkAbortRef.current) break

      const task = queue[i]
      const groupNo = Math.floor(i / GROUP_SIZE) + 1
      const slotLabel = task.slot === 'daftar' ? 'WA Daftar' : 'WA Terverifikasi'
      setWaBulkTarget(`${task.regNumber} · ${task.nama} (${slotLabel})`)
      setWaBulkPhase(`Mengirim ${i + 1} dari ${queue.length} (Kelompok ${groupNo}/${totalGroups})`)
      setWaBulkCountdown(0)

      const res =
        task.slot === 'daftar'
          ? await sendDaftarWa({
              registrationId: task.reg.id,
              registrationNumber: task.regNumber,
              namaLengkap: task.nama,
              phone: task.phone,
              jalur: task.reg.jalur_data?.jalur,
              studentUploadEnabled,
              knownWaLog: task.reg.wa_log,
            })
          : await sendVerifikasiWa({
              registrationId: task.reg.id,
              registrationNumber: task.regNumber,
              namaLengkap: task.nama,
              phone: task.phone,
              knownWaLog: task.reg.wa_log,
            })

      if (res.ok) {
        sent++
      } else if (!res.skipped) {
        failed++
        setWaBulkLastError(`${task.regNumber}: ${res.reason ?? 'Gagal mengirim WA'}`)
      }

      setWaBulkStats({ total: queue.length, done: i + 1, sent, failed })

      if (i >= queue.length - 1 || waBulkAbortRef.current) break

      const isEndOfGroup = (i + 1) % GROUP_SIZE === 0
      if (isEndOfGroup) {
        const ok = await sleepBulkWithCountdown(
          GROUP_REST_SEC,
          `Istirahat aman antar kelompok (Kelompok ${groupNo}/${totalGroups} selesai)`
        )
        if (!ok) break
      } else {
        const randomDelay = 8 + Math.floor(Math.random() * 8)
        const ok = await sleepBulkWithCountdown(
          randomDelay,
          `Jeda aman ke pendaftar berikutnya (${i + 2}/${queue.length})`
        )
        if (!ok) break
      }
    }

    setWaBulkRunning(false)
    setWaBulkPaused(false)
    setWaBulkCountdown(0)
    setWaBulkTarget('')
    setWaBulkPhase('')
    await refresh()

    if (waBulkAbortRef.current) {
      showToast(`Pengiriman ulang dihentikan (${sent} terkirim, ${failed} gagal)`, 'error')
    } else if (failed > 0) {
      showToast(`Selesai: ${sent} WA terkirim, ${failed} masih gagal (cek koneksi Fonnte)`, 'error')
    } else {
      showToast(`Berhasil mengirim ulang ${sent} pesan WA tertunda`, 'success')
    }
  }

  const statusCounts = useMemo(() => ({
    all: registrations.length,
    submitted: registrations.filter((r) => r.status === 'submitted').length,
    verified: registrations.filter((r) => r.status === 'verified').length,
    rejected: registrations.filter((r) => r.status === 'rejected').length,
  }), [registrations])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const list = registrations.filter((r) => {
      const matchSearch = !q
        || (r.data_diri?.nama_lengkap?.toLowerCase() ?? '').includes(q)
        || (r.registration_number?.toLowerCase() ?? '').includes(q)
        || (r.data_diri?.nisn ?? '').includes(q)
      const matchStatus = filterStatus === 'all' || r.status === filterStatus
      const matchJalur  = filterJalur === 'all' || r.jalur_data?.jalur === filterJalur
      return matchSearch && matchStatus && matchJalur
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'reg_asc') {
        return parseRegNumberSeq(a.registration_number) - parseRegNumberSeq(b.registration_number)
      }
      if (sortBy === 'jarak_asc') {
        const da = parseDistanceMeters(a)
        const db = parseDistanceMeters(b)
        if (da === null && db === null) return 0
        if (da === null) return 1
        if (db === null) return -1
        return da - db
      }
      if (sortBy === 'skhu_desc') {
        const sa = parseScoreNum(a.data_diri?.nilai_rata_skhu)
        const sb = parseScoreNum(b.data_diri?.nilai_rata_skhu)
        if (sa === null && sb === null) return 0
        if (sa === null) return 1
        if (sb === null) return -1
        return sb - sa
      }
      if (sortBy === 'tka_desc') {
        const ta = getTkaAverage(a)
        const tb = getTkaAverage(b)
        if (ta === null && tb === null) return 0
        if (ta === null) return 1
        if (tb === null) return -1
        return tb - ta
      }
      // newest
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }, [registrations, search, filterStatus, filterJalur, sortBy])

  const activeFilters = (filterStatus !== 'all' ? 1 : 0) + (filterJalur !== 'all' ? 1 : 0)
  const pendingCount = statusCounts.submitted

  const handleVerify = async () => {
    if (!selected) return
    const targetReg = selected
    setSaving(true)
    const { error: err } = await verifyRegistration(targetReg.id)
    if (err) {
      setSaving(false)
      showToast('Gagal: ' + err, 'error')
      return
    }

    let waSuffix = ''
    if (WA_SLOT_VERIFIKASI_ENABLED) {
      const waActive = await isWaAutoEnabledLive(waAutoEnabled)
      if (waActive) {
        const phone = targetReg.data_diri?.no_hp ?? targetReg.no_hp ?? ''
        const nama = targetReg.data_diri?.nama_lengkap ?? targetReg.nama_lengkap ?? 'Peserta'
        const regNo = targetReg.registration_number ?? ''
        if (phone && regNo) {
          const waRes = await sendVerifikasiWa({
            registrationId: targetReg.id,
            registrationNumber: regNo,
            namaLengkap: nama,
            phone,
            knownWaLog: targetReg.wa_log,
          })
          if (waRes.ok) waSuffix = ' · WA terkirim'
          else if (!waRes.skipped && waRes.reason) waSuffix = ` · WA gagal (${waRes.reason})`
        }
      }
    }
    setSaving(false)
    setSelected(null)
    showToast('Berkas berhasil diverifikasi' + waSuffix, 'success')
  }

  const handleReject = async (reason: string) => {
    if (!selected) return
    setSaving(true)
    const { error: err } = await rejectRegistration(selected.id, reason)
    setSaving(false)
    if (!err) { showToast('Berkas ditolak', 'success'); setSelected(null) }
    else showToast('Gagal: ' + err, 'error')
  }

  const handleRevertStatus = async () => {
    if (!selected) return
    setSaving(true)
    const { error: err } = await resetStatusToSubmitted(selected.id)
    setSaving(false)
    if (!err) {
      showToast('Status dikembalikan ke Menunggu verifikasi', 'success')
      setSelected((prev) => prev
        ? { ...prev, status: 'submitted', verified_at: undefined, verified_by: undefined, rejection_reason: undefined }
        : null
      )
    } else {
      showToast('Gagal mengubah status: ' + err, 'error')
    }
  }

  const handlePrintBukti = () => {
    if (!selected) return
    const res = printBuktiPendaftaran(selected, allDocTypes)
    if (!res.ok && res.error) {
      showToast(res.error, 'error')
    }
  }

  const handleDelete = async () => {
    if (!selected) return

    const fileIds = (selected.dokumen ?? []).map((d) => d.file_id).filter((f): f is string => Boolean(f))
    const namaLengkap = selected.data_diri?.nama_lengkap ?? selected.nama_lengkap ?? ''
    const nisn = selected.nisn ?? selected.data_diri?.nisn ?? ''
    const academicYear = selected.academic_year ?? ''

    setSaving(true)
    const { error: err } = await deleteRegistration(selected.id)
    setSaving(false)

    if (!err) {
      showToast('Data pendaftar berhasil dihapus', 'success')
      setSelected(null)
      import('@/lib/gas').then(({ deleteStudentFolder, deleteFromGDrive }) => {
        if (namaLengkap) deleteStudentFolder(namaLengkap, { nisn, academicYear })
        if (fileIds.length > 0) Promise.allSettled(fileIds.map((fid) => deleteFromGDrive(fid)))
      })
    } else {
      showToast('Gagal: ' + err, 'error')
    }
  }

  const handleDeleteDoc = async (docId: string, fileId?: string) => {
    setSaving(true)
    const { error: err } = await deleteDocument(docId, fileId)
    setSaving(false)
    if (!err) {
      showToast('Dokumen berhasil dihapus', 'success')
      setSelected((prev) => prev
        ? { ...prev, dokumen: prev.dokumen?.filter((d) => d.id !== docId) }
        : null
      )
    } else {
      showToast('Gagal hapus dokumen: ' + err, 'error')
    }
  }

  const uploadSingleDocCore = async (
    docType: string,
    file: File,
    oldFileId?: string,
    options?: { skipRefresh?: boolean }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!selected) return { ok: false, error: 'Pendaftar tidak dipilih' }
    if (!GAS_ENABLED) return { ok: false, error: 'VITE_GAS_UPLOAD_URL belum dikonfigurasi' }
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      return { ok: false, error: 'Hanya file gambar (JPG/PNG/WEBP) atau PDF yang didukung' }
    }
    if (file.type === 'application/pdf' && file.size > MAX_PDF_BYTES) {
      return { ok: false, error: 'Ukuran PDF maksimal 5 MB' }
    }

    const regId = selected.id
    const namaLengkap = selected.data_diri?.nama_lengkap ?? selected.nama_lengkap ?? 'Peserta'
    const nisn = selected.nisn ?? selected.data_diri?.nisn ?? ''
    const academicYear = selected.academic_year ?? ''

    try {
      let blob: Blob = file
      if (file.type.startsWith('image/')) {
        blob = await compressImage(file, 2 * 1024 * 1024)
      }

      const uploaded = await uploadToGDrive(blob, file.type, docType, namaLengkap, {
        nisn,
        academicYear,
      })

      const { data: savedDoc, error: err } = await upsertDocument(
        regId,
        {
          type: docType,
          file_name: uploaded.fileName,
          file_id: uploaded.fileId,
          file_url: uploaded.fileUrl,
        },
        oldFileId,
        options
      )

      if (err || !savedDoc) {
        return { ok: false, error: err ?? 'Gagal menyimpan ke database' }
      }

      setSelected((prev) => {
        if (!prev || prev.id !== regId) return prev
        const existing = prev.dokumen ?? []
        const existsIdx = existing.findIndex((d) => d.type === savedDoc.type || d.id === savedDoc.id)
        const nextDocs = existsIdx >= 0
          ? existing.map((d, idx) => (idx === existsIdx ? savedDoc : d))
          : [...existing, savedDoc]
        return { ...prev, dokumen: nextDocs }
      })

      return { ok: true }
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : 'Error tidak diketahui' }
    }
  }

  const handleUploadDoc = async (docType: string, file: File, oldFileId?: string) => {
    setUploadingDocType(docType)
    const res = await uploadSingleDocCore(docType, file, oldFileId)
    setUploadingDocType(null)
    if (res.ok) {
      showToast(oldFileId ? 'Dokumen berhasil diganti oleh panitia' : 'Dokumen berhasil diunggah oleh panitia', 'success')
    } else {
      showToast('Gagal unggah: ' + (res.error ?? 'Error tidak diketahui'), 'error')
    }
  }

  const handleUploadBatchItem = async (docType: string, file: File, oldFileId?: string) => {
    return uploadSingleDocCore(docType, file, oldFileId, { skipRefresh: true })
  }

  const handleBatchFinished = (successCount: number, failCount: number) => {
    if (successCount > 0) void refresh()
    if (failCount === 0 && successCount > 0) {
      showToast(`${successCount} dokumen berhasil diunggah sekaligus`, 'success')
    } else if (successCount > 0 && failCount > 0) {
      showToast(`${successCount} dokumen berhasil, ${failCount} gagal diunggah`, 'error')
    } else if (failCount > 0) {
      showToast(`${failCount} dokumen gagal diunggah`, 'error')
    }
  }

  const handleFormSubmit = async (payload: AdminRegistrationSubmitPayload) => {
    if (formModalMode === 'edit' && selected) {
      setSaving(true)
      const { data: updated, error: err } = await updateRegistrationData(
        selected.id,
        selected.academic_year || academicYear,
        {
          data_diri: payload.data_diri,
          kondisi_keluarga: payload.kondisi_keluarga,
          data_orang_tua: payload.data_orang_tua,
          jalur_data: payload.jalur_data,
        }
      )
      setSaving(false)
      if (err || !updated) {
        showToast('Gagal menyimpan perubahan: ' + (err ?? 'Error tidak diketahui'), 'error')
        return
      }
      setSelected(updated)
      setFormModalMode(null)
      showToast('Data peserta berhasil diperbarui', 'success')
      return
    }

    if (formModalMode === 'create') {
      setSaving(true)
      const { data: created, registration_number, error: err } = await createManualRegistration({
        academic_year: academicYear,
        data_diri: payload.data_diri,
        kondisi_keluarga: payload.kondisi_keluarga,
        data_orang_tua: payload.data_orang_tua,
        jalur_data: payload.jalur_data,
        initial_status: payload.initial_status,
      })
      if (err) {
        setSaving(false)
        showToast('Gagal menyimpan pendaftar manual: ' + err, 'error')
        return
      }
      let queueJadwal: string | null = null
      let queueJam: string | null = null
      if (created?.id && registration_number && payload.initial_status === 'submitted') {
        const qRes = await ensureSingleVerifikasiQueue({
          registrationId: created.id,
          registrationNumber: registration_number,
          namaLengkap: payload.data_diri.nama_lengkap,
        })
        queueJadwal = qRes.jadwalTanggal
        queueJam = qRes.jamKedatangan
      }

      let waSuffix = ''
      const waActive = await isWaAutoEnabledLive(waAutoEnabled)
      if (waActive && created?.id && registration_number && payload.data_diri.no_hp) {
        const waRes = await sendDaftarWa({
          registrationId: created.id,
          registrationNumber: registration_number,
          namaLengkap: payload.data_diri.nama_lengkap,
          phone: payload.data_diri.no_hp,
          jalur: payload.jalur_data?.jalur,
          studentUploadEnabled,
          jadwalTanggal: queueJadwal,
          jamKedatangan: queueJam,
          knownWaLog: created.wa_log,
        })
        if (waRes.ok) waSuffix = ' · WA terkirim'
        else if (!waRes.skipped && waRes.reason) waSuffix = ' · WA gagal'
      }
      setSaving(false)
      setFormModalMode(null)
      showToast(
        `Pendaftar manual berhasil disimpan (${registration_number ?? 'SPMB'})${waSuffix}`,
        'success'
      )
      // Langsung buka detail pendaftar baru pada tab Dokumen agar panitia bisa langsung scan/unggah berkas fisiknya
      if (created) {
        setDetailInitialTab('dokumen')
        setSelected(created)
      }
    }
  }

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
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 500 }}>
              Panel Panitia
            </p>
            <h1 style={{ color: '#ffffff', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
              Data pendaftar
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.8125rem', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
              {registrations.length} pendaftar{pendingCount > 0 ? ` · ${pendingCount} menunggu verifikasi` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setFormModalMode('create')}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 8,
                background: '#ffffff',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#1e40af',
                fontSize: '0.8125rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.12)',
              }}
            >
              <UserPlus size={15} strokeWidth={2} />
              Input manual
            </button>
            <button
              onClick={refresh}
              title="Muat ulang data"
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'rgba(255,255,255,0.14)',
                border: '1px solid rgba(255,255,255,0.22)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <RefreshCw size={16} strokeWidth={1.75} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            </button>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 96px' }}>
        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 12,
              }}
            >
              <AlertCircle size={15} strokeWidth={1.75} style={{ color: '#dc2626', flexShrink: 0 }} />
              <span style={{ fontSize: '0.8125rem', color: '#dc2626', fontWeight: 500 }}>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Peringatan Koneksi Fonnte Terputus */}
        {waDevice && !waDevice.unavailableLocal && !waDevice.connected && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 12,
              padding: '12px 14px',
              marginBottom: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
              <WifiOff size={17} strokeWidth={1.75} style={{ color: '#dc2626', flexShrink: 0 }} />
              <div>
                <p style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#dc2626' }}>
                  Fonnte terputus dari WhatsApp Business
                </p>
                <p style={{ fontSize: '0.75rem', color: '#991b1b', marginTop: 2 }}>
                  {waDevice.error || 'Scan ulang QR di dashboard Fonnte sebelum mengirim ulang WA tertunda.'}
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <a
                href="https://md.fonnte.com/new/device.php"
                target="_blank"
                rel="noreferrer"
                style={{
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 8,
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                Buka Fonnte
                <ExternalLink size={12} strokeWidth={2} />
              </a>
              <button
                type="button"
                onClick={refreshWaDevice}
                disabled={checkingWaDevice}
                style={{
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid #fecaca',
                  background: '#ffffff',
                  color: '#991b1b',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: checkingWaDevice ? 'not-allowed' : 'pointer',
                }}
              >
                <RefreshCw size={12} strokeWidth={2} style={{ animation: checkingWaDevice ? 'spin 1s linear infinite' : 'none' }} />
                Cek ulang
              </button>
            </div>
          </div>
        )}

        {/* Banner Deteksi WA Gagal / Tertunda + Bulk Kirim Ulang */}
        {(pendingWaTasks.length > 0 || waBulkRunning) && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 12,
              padding: '12px 14px',
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 220 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: '#fef3c7',
                    border: '1px solid #fcd34d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MessageSquare size={16} strokeWidth={1.75} style={{ color: '#b45309' }} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#92400e', fontVariantNumeric: 'tabular-nums' }}>
                    {waBulkRunning
                      ? `Mengirim ulang WA tertunda (${waBulkStats.done}/${waBulkStats.total})`
                      : `${pendingWaTasks.length} pesan WA tertunda / gagal terkirim`}
                  </p>
                  <p style={{ fontSize: '0.75rem', color: '#78350f', marginTop: 2, lineHeight: 1.45 }}>
                    {waBulkRunning
                      ? waBulkPhase
                      : [
                          pendingDaftarCount > 0 ? `${pendingDaftarCount} WA Daftar` : null,
                          pendingVerifCount > 0 ? `${pendingVerifCount} WA Terverifikasi` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') + ' · Pastikan Fonnte terhubung lalu kirim ulang (jeda aman 8–15 dtk/siswa).'}
                  </p>
                </div>
              </div>

              {!waBulkRunning ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => setShowPendingWaList((v) => !v)}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #fcd34d',
                      background: '#ffffff',
                      color: '#92400e',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {showPendingWaList ? 'Tutup daftar' : 'Lihat daftar'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartBulkResendWa}
                    style={{
                      height: 34,
                      padding: '0 12px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#b45309',
                      color: '#ffffff',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <Send size={13} strokeWidth={2} />
                    Bulk kirim ulang ({pendingWaTasks.length})
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !waBulkPauseRef.current
                      waBulkPauseRef.current = next
                      setWaBulkPaused(next)
                    }}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #fcd34d',
                      background: '#ffffff',
                      color: '#92400e',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    {waBulkPaused ? <Play size={13} strokeWidth={2} /> : <Pause size={13} strokeWidth={2} />}
                    {waBulkPaused ? 'Lanjutkan' : 'Jeda'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { waBulkAbortRef.current = true }}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #fecaca',
                      background: '#fef2f2',
                      color: '#dc2626',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Hentikan
                  </button>
                </div>
              )}
            </div>

            {waBulkRunning && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #fde68a' }}>
                <div style={{ height: 6, borderRadius: 999, background: '#fef3c7', overflow: 'hidden', marginBottom: 6 }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${waBulkStats.total > 0 ? Math.round((waBulkStats.done / waBulkStats.total) * 100) : 0}%`,
                      background: '#b45309',
                      transition: 'width 0.25s ease',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: '0.75rem', color: '#78350f', fontVariantNumeric: 'tabular-nums' }}>
                  <span>{waBulkTarget || 'Menyiapkan antrian...'}</span>
                  <span>
                    Terkirim: <strong>{waBulkStats.sent}</strong> · Gagal: <strong>{waBulkStats.failed}</strong>
                    {waBulkCountdown > 0 ? ` · Jeda ${waBulkCountdown} dtk` : ''}
                  </span>
                </div>
              </div>
            )}

            {waBulkLastError && (
              <p style={{ marginTop: 8, fontSize: '0.75rem', color: '#dc2626', fontWeight: 500 }}>
                Error terakhir: {waBulkLastError}
              </p>
            )}

            {!waBulkRunning && showPendingWaList && pendingWaTasks.length > 0 && (
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: '1px solid #fde68a',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 180,
                  overflowY: 'auto',
                }}
              >
                {pendingWaTasks.map((t) => (
                  <div
                    key={`${t.reg.id}-${t.slot}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: '#ffffff',
                      border: '1px solid #fde68a',
                      fontSize: '0.75rem',
                    }}
                  >
                    <span style={{ color: '#0f172a', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong>{t.regNumber}</strong> · {t.nama} ({t.phone})
                    </span>
                    <span
                      style={{
                        flexShrink: 0,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: t.slot === 'daftar' ? '#eff6ff' : '#f0fdf4',
                        color: t.slot === 'daftar' ? '#1e40af' : '#15803d',
                        fontWeight: 600,
                        fontSize: '0.6875rem',
                      }}
                    >
                      {t.slot === 'daftar' ? 'WA Daftar' : 'WA Terverifikasi'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Search + Filter row */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={16}
              strokeWidth={1.75}
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor registrasi, atau NISN..."
              style={{
                paddingLeft: 38,
                paddingRight: search ? 36 : 12,
                fontSize: '0.875rem',
                height: 42,
                borderRadius: 10,
              }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                aria-label="Hapus pencarian"
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                }}
              >
                <X size={14} strokeWidth={1.75} style={{ color: '#64748b' }} />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilter(true)}
            style={{
              height: 42,
              minWidth: 44,
              padding: '0 12px',
              borderRadius: 10,
              border: `1px solid ${activeFilters > 0 ? '#1a56db' : '#cbd5e1'}`,
              background: activeFilters > 0 ? '#eff6ff' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <SlidersHorizontal size={16} strokeWidth={1.75} style={{ color: activeFilters > 0 ? '#1a56db' : '#475569' }} />
            {activeFilters > 0 && (
              <span
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  background: '#1a56db',
                  color: '#ffffff',
                  borderRadius: 999,
                  minWidth: 18,
                  height: 18,
                  padding: '0 5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {activeFilters}
              </span>
            )}
          </button>
        </div>

        {/* Quick Status Filter Pills */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 4,
            marginBottom: 10,
            scrollbarWidth: 'none',
          }}
        >
          {(
            [
              { key: 'all', label: 'Semua', count: statusCounts.all },
              { key: 'submitted', label: 'Menunggu', count: statusCounts.submitted },
              { key: 'verified', label: 'Terverifikasi', count: statusCounts.verified },
              { key: 'rejected', label: 'Ditolak', count: statusCounts.rejected },
            ] as const
          ).map((pill) => {
            const active = filterStatus === pill.key
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setFilterStatus(pill.key)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 999,
                  fontSize: '0.78125rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  cursor: 'pointer',
                  border: `1px solid ${active ? '#1a56db' : '#cbd5e1'}`,
                  background: active ? '#1a56db' : '#ffffff',
                  color: active ? '#ffffff' : '#334155',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {pill.label}
                <span
                  style={{
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: active ? 'rgba(255,255,255,0.22)' : '#f1f5f9',
                    color: active ? '#ffffff' : '#475569',
                  }}
                >
                  {pill.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Active jalur chip + Count & Smart Sort bar */}
        {filterJalur !== 'all' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#1e40af',
                background: '#eff6ff',
                padding: '4px 10px',
                borderRadius: 999,
                border: '1px solid #bfdbfe',
              }}
            >
              Jalur {JALUR_CONFIG[filterJalur].label}
              <button
                onClick={() => setFilterJalur('all')}
                aria-label="Hapus filter jalur"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
              >
                <X size={12} strokeWidth={2} style={{ color: '#1e40af' }} />
              </button>
            </div>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 12,
            flexWrap: 'wrap',
          }}
        >
          <p style={{ fontSize: '0.8125rem', color: '#64748b', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
            {loading ? 'Memuat daftar pendaftar...' : `${filtered.length} pendaftar ditemukan`}
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ArrowUpDown size={14} strokeWidth={1.75} color="#64748b" />
            <select
              aria-label="Urutkan pendaftar"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              style={{
                width: 'auto',
                padding: '6px 32px 6px 10px',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#334155',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                backgroundPosition: 'right 8px center',
              }}
            >
              {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                <option key={key} value={key}>
                  Urut: {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} style={{ height: 80, background: '#e2e8f0', borderRadius: 12, opacity: 0.5 }} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 20px',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
            }}
          >
            <ShieldCheck size={36} strokeWidth={1.5} style={{ color: '#94a3b8', margin: '0 auto 12px' }} />
            <p style={{ fontWeight: 600, color: '#334155', fontSize: '0.9375rem' }}>Tidak ada data pendaftar</p>
            <p style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: 4 }}>
              Coba ubah filter atau kata kunci pencarian
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filtered.map((reg) => {
              const sc = STATUS_CONFIG[reg.status]
              const jalurKey = reg.jalur_data?.jalur as keyof typeof JALUR_CONFIG | undefined
              const jc = jalurKey ? JALUR_CONFIG[jalurKey] : null
              const uploadedCount = reg.dokumen?.length ?? 0
              const requiredForJalur = allDocTypes.filter(
                (t) => t.is_active && t.is_required && (!jalurKey || t.jalur_allowed.includes(jalurKey))
              )
              const uploadedCodes = new Set((reg.dokumen ?? []).map((d) => d.type))
              const requiredDoneCount = requiredForJalur.filter((t) => uploadedCodes.has(t.code)).length
              const allRequiredDone = requiredForJalur.length > 0 && requiredDoneCount >= requiredForJalur.length
              const tkaAvg = getTkaAverage(reg)
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => setSelected(reg)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: '12px 16px',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <User size={18} strokeWidth={1.75} style={{ color: '#1a56db' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p
                        style={{
                          fontWeight: 600,
                          fontSize: '0.9375rem',
                          color: '#0f172a',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {reg.data_diri?.nama_lengkap ?? 'Nama belum diisi'}
                      </p>
                      <p
                        style={{
                          fontSize: '0.75rem',
                          color: '#64748b',
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {reg.registration_number ?? '—'} · {reg.data_diri?.asal_sekolah ?? '—'}
                      </p>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: sc.color,
                            background: sc.bg,
                            border: `1px solid ${sc.border}`,
                            padding: '1px 8px',
                            borderRadius: 999,
                          }}
                        >
                          {sc.label}
                        </span>
                        {jc && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 500,
                              color: '#1e40af',
                              background: '#eff6ff',
                              border: '1px solid #bfdbfe',
                              padding: '1px 8px',
                              borderRadius: 999,
                            }}
                          >
                            {jc.label}
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 500,
                            color: allRequiredDone ? '#15803d' : '#475569',
                            background: allRequiredDone ? '#f0fdf4' : '#f8fafc',
                            border: `1px solid ${allRequiredDone ? '#bbf7d0' : '#e2e8f0'}`,
                            padding: '1px 8px',
                            borderRadius: 999,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {requiredForJalur.length > 0
                            ? `Berkas ${uploadedCount}/${requiredForJalur.length}`
                            : `${uploadedCount} berkas`}
                        </span>
                        {((reg.status === 'submitted' && canSendSlot(reg.wa_log, 'daftar').allowed) ||
                          (WA_SLOT_VERIFIKASI_ENABLED && reg.status === 'verified' && canSendSlot(reg.wa_log, 'verifikasi').allowed)) && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: '#b45309',
                              background: '#fffbeb',
                              border: '1px solid #fde68a',
                              padding: '1px 8px',
                              borderRadius: 999,
                            }}
                          >
                            {reg.status === 'submitted' ? 'WA daftar belum terkirim' : 'WA verifikasi belum terkirim'}
                          </span>
                        )}
                        {sortBy === 'jarak_asc' && reg.jalur_data?.jarak_rumah_ke_sekolah && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: '#0369a1',
                              background: '#f0f9ff',
                              border: '1px solid #bae6fd',
                              padding: '1px 8px',
                              borderRadius: 999,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {reg.jalur_data.jarak_rumah_ke_sekolah}
                          </span>
                        )}
                        {sortBy === 'skhu_desc' && reg.data_diri?.nilai_rata_skhu && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: '#0369a1',
                              background: '#f0f9ff',
                              border: '1px solid #bae6fd',
                              padding: '1px 8px',
                              borderRadius: 999,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            SKHU {reg.data_diri.nilai_rata_skhu}
                          </span>
                        )}
                        {sortBy === 'tka_desc' && tkaAvg !== null && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              color: '#0369a1',
                              background: '#f0f9ff',
                              border: '1px solid #bae6fd',
                              padding: '1px 8px',
                              borderRadius: 999,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            TKA {tkaAvg.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight size={16} strokeWidth={1.75} style={{ color: '#94a3b8', flexShrink: 0 }} />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Filter Sheet */}
      <AnimatePresence>
        {showFilter && (
          <FilterSheet
            filterStatus={filterStatus}
            filterJalur={filterJalur}
            onStatus={setFilterStatus}
            onJalur={setFilterJalur}
            onClose={() => setShowFilter(false)}
          />
        )}
      </AnimatePresence>

      {/* Detail Modal */}
      <AnimatePresence>
        {selected && (
          <DetailModal
            key={`${selected.id}-${detailInitialTab}`}
            reg={selected}
            initialTab={detailInitialTab}
            onClose={() => { setSelected(null); setDetailInitialTab('data') }}
            onEdit={() => setFormModalMode('edit')}
            onPrint={handlePrintBukti}
            onVerify={handleVerify}
            onReject={handleReject}
            onRevertStatus={handleRevertStatus}
            onDelete={handleDelete}
            onDeleteDoc={handleDeleteDoc}
            onUploadDoc={handleUploadDoc}
            onUploadBatchItem={handleUploadBatchItem}
            onBatchFinished={handleBatchFinished}
            uploadingDocType={uploadingDocType}
            saving={saving}
          />
        )}
      </AnimatePresence>

      {/* Modal Input Manual / Edit Data Peserta */}
      <AnimatePresence>
        {formModalMode && (
          <AdminRegistrationFormModal
            mode={formModalMode}
            initialReg={formModalMode === 'edit' ? selected : null}
            saving={saving}
            onClose={() => setFormModalMode(null)}
            onSubmit={handleFormSubmit}
          />
        )}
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
