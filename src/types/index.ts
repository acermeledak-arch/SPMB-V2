// ============================================================
// TYPE DEFINITIONS — SPMB v2 SMPN 2 Kusan Hilir
// ============================================================

// ---------- System State ----------
export type SystemState =
  | 'pendaftaran_dibuka'
  | 'pendaftaran_ditutup'
  | 'verifikasi'
  | 'pengumuman_kelulusan'
  | 'daftar_ulang'
  | 'spmb_selesai'

export interface SystemSettings {
  id: string
  academic_year: string
  state: SystemState
  registration_quota: number
  active_jalur?: JalurPendaftaran[]
  student_upload_enabled?: boolean
  verification_daily_quota?: number
  re_registration_daily_quota?: number
  wa_auto_enabled?: boolean
  registration_start?: string
  registration_end?: string
  verification_start?: string
  verification_end?: string
  verification_hours?: string
  re_registration_start?: string
  re_registration_end?: string
  re_registration_hours?: string
  updated_at: string
  updated_by?: string
}

// ---------- Jalur Pendaftaran ----------
export type JalurPendaftaran = 'domisili' | 'prestasi' | 'afirmasi' | 'mutasi'

// ---------- Status Data ----------
export type RegistrationStatus = 'draft' | 'submitted' | 'verified' | 'rejected'

// ---------- Data Peserta ----------
export interface DataDiri {
  nama_lengkap: string
  nisn: string
  nik: string
  no_kk?: string
  tempat_lahir: string
  tanggal_lahir: string
  jenis_kelamin: 'L' | 'P'
  agama: string
  alamat: string
  rt: string
  rw: string
  desa: string
  kecamatan: string
  kabupaten?: string
  provinsi?: string
  asal_sekolah: string
  nilai_rata_skhu?: string
  nilai_tka_mtk?: string
  nilai_tka_bindo?: string
  no_hp: string
}

// ---------- Kondisi Keluarga ----------
export type StatusOrangTua = 'hidup' | 'meninggal' | 'tidak_diketahui'
export type TinggalBersama = 'ayah_ibu' | 'ayah' | 'ibu' | 'wali' | 'keluarga_lain'

export interface KondisiKeluarga {
  status_ayah: StatusOrangTua
  status_ibu: StatusOrangTua
  tinggal_bersama: TinggalBersama
  memiliki_wali: boolean
}

// ---------- Data Orang Tua ----------
export interface DataOrangTua {
  ayah?: {
    nama: string
    nik?: string
    pendidikan?: string
    pekerjaan: string
    penghasilan?: string
    no_hp?: string
  }
  ibu?: {
    nama: string
    nik?: string
    pendidikan?: string
    pekerjaan: string
    penghasilan?: string
    no_hp?: string
  }
  wali?: {
    nama: string
    hubungan: string
    nik?: string
    no_hp: string
  }
}

// ---------- Jalur & Dokumen ----------
export interface JalurData {
  jalur: JalurPendaftaran
  // Domisili
  metode_jarak?: 'maps' | 'manual'
  jarak_rumah_ke_sekolah?: string
  jarak_meter?: number
  koordinat_rumah?: string
  // Prestasi
  jenis_prestasi?: string
  peringkat_prestasi?: string
  tingkat_prestasi?: string
  // Afirmasi
  jenis_afirmasi?: string
  no_pkh?: string
  // Mutasi
  alasan_mutasi?: string
  asal_daerah?: string
}

export type DokumenType = string

export interface DocumentTypeConfig {
  id: string
  code: string
  label: string
  hint: string
  is_required: boolean
  is_active: boolean
  jalur_allowed: JalurPendaftaran[]
  sort_order: number
  created_at?: string
}

export interface DokumenItem {
  id: string
  registration_id: string
  type: DokumenType
  file_name: string
  file_id?: string        // Google Drive file ID
  file_url?: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

// Metadata file yang sudah diunggah di wizard (disimpan di Zustand store)
export interface UploadedDokumenDraft {
  type: DokumenType
  file_name: string
  file_id?: string
  file_url?: string
  size: number
  mime_type: string
}

export interface WaLog {
  count?: number
  daftar_sent_at?: string | null
  verifikasi_sent_at?: string | null
  kelulusan_sent_at?: string | null
}

// ---------- Data Pendaftaran Lengkap ----------
export interface Registration {
  id: string
  academic_year: string
  registration_number?: string
  nama_lengkap?: string
  nisn?: string
  no_hp?: string
  status: RegistrationStatus
  data_diri?: DataDiri
  kondisi_keluarga?: KondisiKeluarga
  data_orang_tua?: DataOrangTua
  jalur_data?: JalurData
  dokumen?: DokumenItem[]
  submitted_at?: string
  verified_at?: string
  verified_by?: string
  rejection_reason?: string
  wa_log?: WaLog | null
  created_at: string
  updated_at: string
}

// ---------- Kelulusan ----------
export type StatusKelulusan = 'lulus' | 'tidak_lulus' | 'belum_diumumkan'

export interface KelulusanData {
  id: string
  registration_id: string
  status: StatusKelulusan
  jadwal_daftar_ulang?: string
  jam_kedatangan?: string
  lokasi?: string
  persyaratan?: string[]
  created_at: string
}

// ---------- Daftar Ulang ----------
export type StatusKehadiran = 'belum_hadir' | 'hadir' | 'selesai'

export interface DaftarUlang {
  id: string
  registration_id: string
  jadwal_tanggal?: string
  jam_kedatangan?: string
  nomor_antrian?: string
  status_kehadiran: StatusKehadiran
  waktu_hadir?: string
  created_at: string
}

// ---------- Antrian ----------
export type QueueType = 'verifikasi' | 'daftar_ulang'

export interface QueueItem {
  id: string
  queue_type?: QueueType
  daftar_ulang_id?: string | null
  registration_id: string
  nomor_antrian: string
  nama_peserta: string
  jadwal_tanggal?: string | null
  jam_kedatangan?: string | null
  status: 'menunggu' | 'dipanggil' | 'hadir' | 'selesai' | 'lewat'
  call_time?: string
  finish_time?: string
}

// ---------- Hasil Pencarian Cek Status (tanpa login) ----------
export interface LookupRegistrationResult {
  id: string
  academic_year: string
  registration_number: string
  nama_lengkap: string
  nisn: string
  no_hp: string
  status: RegistrationStatus
  data_diri?: DataDiri
  jalur_data?: JalurData
  submitted_at?: string
  verified_at?: string
  rejection_reason?: string
  created_at: string
  dokumen: Array<{
    id: string
    type: DokumenType
    file_name: string
    file_url?: string
    status: 'pending' | 'approved' | 'rejected'
  }>
  kelulusan: KelulusanData | null
  daftar_ulang: DaftarUlang | null
  antrian_verifikasi?: QueueItem | null
  antrian: QueueItem | null
}

// ---------- Pengumuman ----------
export interface Announcement {
  id: string
  title: string
  content: string
  type: 'info' | 'warning' | 'success' | 'urgent'
  is_active: boolean
  scheduled_at?: string
  expires_at?: string
  created_at: string
  created_by?: string
}

// ---------- Wizard Steps ----------
export type WizardStep =
  | 'data_diri'
  | 'kondisi_keluarga'
  | 'data_orang_tua'
  | 'jalur_pendaftaran'
  | 'upload_dokumen'
  | 'review'
  | 'submit'

export const WIZARD_STEPS: { key: WizardStep; label: string; icon: string }[] = [
  { key: 'data_diri', label: 'Data Diri', icon: 'User' },
  { key: 'kondisi_keluarga', label: 'Kondisi Keluarga', icon: 'Home' },
  { key: 'data_orang_tua', label: 'Data Orang Tua', icon: 'Users' },
  { key: 'jalur_pendaftaran', label: 'Jalur Daftar', icon: 'Route' },
  { key: 'upload_dokumen', label: 'Dokumen', icon: 'FileUp' },
  { key: 'review', label: 'Review', icon: 'ClipboardCheck' },
  { key: 'submit', label: 'Submit', icon: 'SendHorizonal' },
]
