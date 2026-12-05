import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  X, Save, UserPlus, User, Users, Route, AlertCircle, RefreshCw,
  MapPin, Trophy, Heart, ArrowLeftRight, CheckCircle2,
} from 'lucide-react'
import BirthDatePicker from '@/components/BirthDatePicker'
import DomisiliMapPicker from '@/components/DomisiliMapPicker'
import { KECAMATAN_TANAH_BUMBU, TANAH_BUMBU_WILAYAH } from '@/data/tanahBumbu'
import type {
  Registration,
  DataDiri,
  KondisiKeluarga,
  DataOrangTua,
  JalurData,
  JalurPendaftaran,
  StatusOrangTua,
  TinggalBersama,
} from '@/types'

export interface AdminRegistrationSubmitPayload {
  data_diri: DataDiri
  kondisi_keluarga: KondisiKeluarga
  data_orang_tua: DataOrangTua
  jalur_data: JalurData
  initial_status: 'submitted' | 'verified'
}

interface AdminRegistrationFormModalProps {
  mode: 'create' | 'edit'
  initialReg?: Registration | null
  saving: boolean
  onClose: () => void
  onSubmit: (payload: AdminRegistrationSubmitPayload) => Promise<void>
}

type FormTab = 'data' | 'keluarga' | 'jalur'

const AGAMA_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']
const PEKERJAAN_OPTIONS = [
  'Tidak Bekerja',
  'Ibu Rumah Tangga',
  'Petani',
  'Nelayan',
  'Buruh',
  'Wiraswasta',
  'PNS/TNI/Polri',
  'Karyawan Swasta',
  'Lainnya',
]
const STATUS_ORTU_OPTIONS: { value: StatusOrangTua; label: string }[] = [
  { value: 'hidup', label: 'Masih hidup' },
  { value: 'meninggal', label: 'Meninggal dunia' },
  { value: 'tidak_diketahui', label: 'Tidak diketahui' },
]
const TINGKAT_PRESTASI = [
  'Tingkat Kecamatan',
  'Tingkat Kabupaten/Kota',
  'Tingkat Provinsi',
  'Tingkat Nasional',
  'Tingkat Internasional',
]
const JENIS_AFIRMASI = [
  'Kartu Indonesia Pintar (KIP)',
  'Program Keluarga Harapan (PKH)',
  'Surat Keterangan Tidak Mampu (SKTM)',
]
const JALUR_CARDS: { key: JalurPendaftaran; label: string; icon: typeof MapPin }[] = [
  { key: 'domisili', label: 'Domisili', icon: MapPin },
  { key: 'prestasi', label: 'Prestasi', icon: Trophy },
  { key: 'afirmasi', label: 'Afirmasi', icon: Heart },
  { key: 'mutasi', label: 'Mutasi', icon: ArrowLeftRight },
]

function normalizeScore(raw: string): string | undefined {
  const trimmed = raw.trim().replace(',', '.')
  return trimmed ? trimmed : undefined
}

function validateOptionalScore(raw: string): string | null {
  const trimmed = raw.trim().replace(',', '.')
  if (!trimmed) return null
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(trimmed)) return 'Gunakan angka 0–100 (maks. 2 desimal)'
  const num = Number(trimmed)
  if (Number.isNaN(num) || num < 0 || num > 100) return 'Nilai harus antara 0 sampai 100'
  return null
}

function parseCoords(raw?: string): { lat: number; lng: number } | null {
  if (!raw) return null
  const parts = raw.split(',').map((s) => Number(s.trim()))
  if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null
  return { lat: parts[0], lng: parts[1] }
}

function splitJob(job?: string): { select: string; custom: string } {
  if (!job) return { select: '', custom: '' }
  if (PEKERJAAN_OPTIONS.includes(job)) return { select: job, custom: '' }
  return { select: 'Lainnya', custom: job }
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: '#334155',
  marginBottom: 5,
}

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.75rem',
  fontWeight: 700,
  color: '#1e40af',
  margin: '14px 0 10px',
  paddingBottom: 6,
  borderBottom: '1px solid #e2e8f0',
}

export default function AdminRegistrationFormModal({
  mode,
  initialReg,
  saving,
  onClose,
  onSubmit,
}: AdminRegistrationFormModalProps) {
  const dd = initialReg?.data_diri
  const kk = initialReg?.kondisi_keluarga
  const ortu = initialReg?.data_orang_tua
  const jd = initialReg?.jalur_data

  const ayahJobInit = splitJob(ortu?.ayah?.pekerjaan)
  const ibuJobInit = splitJob(ortu?.ibu?.pekerjaan)

  const [activeTab, setActiveTab] = useState<FormTab>('data')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // ── Tab 1: Data Diri & Nilai ──
  const [namaLengkap, setNamaLengkap] = useState(dd?.nama_lengkap ?? initialReg?.nama_lengkap ?? '')
  const [nisn, setNisn] = useState(dd?.nisn ?? initialReg?.nisn ?? '')
  const [nik, setNik] = useState(dd?.nik ?? '')
  const [tempatLahir, setTempatLahir] = useState(dd?.tempat_lahir ?? '')
  const [tanggalLahir, setTanggalLahir] = useState(dd?.tanggal_lahir ?? '')
  const [jenisKelamin, setJenisKelamin] = useState<'L' | 'P' | ''>(dd?.jenis_kelamin ?? '')
  const [agama, setAgama] = useState(dd?.agama ?? 'Islam')
  const [alamat, setAlamat] = useState(dd?.alamat ?? '')
  const [rt, setRt] = useState(dd?.rt ?? '')
  const [rw, setRw] = useState(dd?.rw ?? '')
  const [kecamatan, setKecamatan] = useState(dd?.kecamatan ?? '')
  const [desa, setDesa] = useState(dd?.desa ?? '')
  const [asalSekolah, setAsalSekolah] = useState(dd?.asal_sekolah ?? '')
  const [nilaiSkhu, setNilaiSkhu] = useState(dd?.nilai_rata_skhu ?? '')
  const [nilaiTkaMtk, setNilaiTkaMtk] = useState(dd?.nilai_tka_mtk ?? '')
  const [nilaiTkaBindo, setNilaiTkaBindo] = useState(dd?.nilai_tka_bindo ?? '')
  const [noHp, setNoHp] = useState(dd?.no_hp ?? initialReg?.no_hp ?? '')

  // ── Tab 2: Kondisi Keluarga & Data Orang Tua ──
  const [statusAyah, setStatusAyah] = useState<StatusOrangTua | ''>(kk?.status_ayah ?? 'hidup')
  const [statusIbu, setStatusIbu] = useState<StatusOrangTua | ''>(kk?.status_ibu ?? 'hidup')
  const [tinggalBersama, setTinggalBersama] = useState<TinggalBersama | ''>(
    kk?.tinggal_bersama === 'keluarga_lain' ? 'wali' : (kk?.tinggal_bersama ?? 'ayah_ibu')
  )
  const [memilikiWali, setMemilikiWali] = useState<boolean>(kk?.memiliki_wali ?? false)

  const [ayahNama, setAyahNama] = useState(ortu?.ayah?.nama ?? '')
  const [ayahPekerjaan, setAyahPekerjaan] = useState(ayahJobInit.select)
  const [ayahPekerjaanLainnya, setAyahPekerjaanLainnya] = useState(ayahJobInit.custom)
  const [ayahHp, setAyahHp] = useState(ortu?.ayah?.no_hp ?? '')

  const [ibuNama, setIbuNama] = useState(ortu?.ibu?.nama ?? '')
  const [ibuPekerjaan, setIbuPekerjaan] = useState(ibuJobInit.select)
  const [ibuPekerjaanLainnya, setIbuPekerjaanLainnya] = useState(ibuJobInit.custom)
  const [ibuHp, setIbuHp] = useState(ortu?.ibu?.no_hp ?? '')

  const [waliNama, setWaliNama] = useState(ortu?.wali?.nama ?? '')
  const [waliHubungan, setWaliHubungan] = useState(ortu?.wali?.hubungan ?? '')
  const [waliHp, setWaliHp] = useState(ortu?.wali?.no_hp ?? '')

  // ── Tab 3: Jalur Pendaftaran ──
  const [jalur, setJalur] = useState<JalurPendaftaran | ''>(jd?.jalur ?? 'domisili')
  const [metodeJarak, setMetodeJarak] = useState<'manual' | 'maps'>(jd?.metode_jarak ?? 'manual')
  const [jarakRumah, setJarakRumah] = useState(jd?.jarak_rumah_ke_sekolah ?? '')
  const [jarakMeter, setJarakMeter] = useState<number | undefined>(jd?.jarak_meter)
  const [koordinatRumah, setKoordinatRumah] = useState<string | undefined>(jd?.koordinat_rumah)
  const [jenisPrestasi, setJenisPrestasi] = useState(jd?.jenis_prestasi ?? '')
  const [peringkatPrestasi, setPeringkatPrestasi] = useState(jd?.peringkat_prestasi ?? '')
  const [tingkatPrestasi, setTingkatPrestasi] = useState(jd?.tingkat_prestasi ?? '')
  const [jenisAfirmasi, setJenisAfirmasi] = useState(jd?.jenis_afirmasi ?? '')
  const [noPkh, setNoPkh] = useState(jd?.no_pkh ?? '')
  const [alasanMutasi, setAlasanMutasi] = useState(jd?.alasan_mutasi ?? '')
  const [asalDaerah, setAsalDaerah] = useState(jd?.asal_daerah ?? '')

  // Status awal untuk mode input manual
  const [initialStatus, setInitialStatus] = useState<'submitted' | 'verified'>('submitted')

  // Daftar kecamatan (tambahkan nilai lama jika ada data luar Tanah Bumbu agar tidak hilang saat edit)
  const kecamatanOptions = useMemo(() => {
    const base = [...KECAMATAN_TANAH_BUMBU] as string[]
    if (kecamatan && !base.includes(kecamatan)) {
      return [kecamatan, ...base]
    }
    return base
  }, [kecamatan])

  // Daftar desa sesuai kecamatan terpilih
  const desaOptions = useMemo(() => {
    const base = kecamatan && TANAH_BUMBU_WILAYAH[kecamatan] ? [...TANAH_BUMBU_WILAYAH[kecamatan]] : []
    if (desa && !base.includes(desa)) {
      return [desa, ...base]
    }
    return base
  }, [kecamatan, desa])

  // Opsi tinggal bersama dinamis mengikuti status hidup ayah & ibu
  const ayahHidup = statusAyah === 'hidup'
  const ibuHidup = statusIbu === 'hidup'
  const tinggalOptions = useMemo(() => {
    const opts: { value: TinggalBersama; label: string }[] = []
    if (ayahHidup && ibuHidup) opts.push({ value: 'ayah_ibu', label: 'Ayah dan ibu' })
    if (ayahHidup) opts.push({ value: 'ayah', label: 'Ayah saja' })
    if (ibuHidup) opts.push({ value: 'ibu', label: 'Ibu saja' })
    opts.push({ value: 'wali', label: 'Wali / keluarga lain' })
    return opts
  }, [ayahHidup, ibuHidup])

  useEffect(() => {
    if (!statusAyah || !statusIbu) return
    const validVals = tinggalOptions.map((o) => o.value)
    if (!ayahHidup && !ibuHidup) {
      if (tinggalBersama !== 'wali') setTinggalBersama('wali')
      if (!memilikiWali) setMemilikiWali(true)
      return
    }
    if (tinggalBersama && !validVals.includes(tinggalBersama)) {
      setTinggalBersama('')
    }
  }, [statusAyah, statusIbu, ayahHidup, ibuHidup, tinggalBersama, memilikiWali, tinggalOptions])

  // Kunci scroll latar saat modal terbuka
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  function clearErr(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}

    // Validasi Tab 1 — Data Diri
    if (!namaLengkap.trim()) errs.nama_lengkap = 'Nama lengkap wajib diisi'
    const cleanNisn = nisn.replace(/\D/g, '')
    if (!/^\d{10}$/.test(cleanNisn)) errs.nisn = 'NISN harus 10 digit angka'
    const cleanNik = nik.replace(/\D/g, '')
    if (!/^\d{16}$/.test(cleanNik)) errs.nik = 'NIK harus 16 digit angka'
    if (!tempatLahir.trim()) errs.tempat_lahir = 'Tempat lahir wajib diisi'
    if (!tanggalLahir) errs.tanggal_lahir = 'Tanggal lahir wajib dipilih'
    if (!jenisKelamin) errs.jenis_kelamin = 'Jenis kelamin wajib dipilih'
    if (!agama) errs.agama = 'Agama wajib dipilih'
    if (!alamat.trim()) errs.alamat = 'Alamat wajib diisi'
    if (!kecamatan) errs.kecamatan = 'Kecamatan wajib dipilih'
    if (!desa) errs.desa = 'Desa / kelurahan wajib dipilih'
    if (!asalSekolah.trim()) errs.asal_sekolah = 'Asal sekolah wajib diisi'

    const skhuErr = validateOptionalScore(nilaiSkhu)
    if (skhuErr) errs.nilai_rata_skhu = skhuErr
    const mtkErr = validateOptionalScore(nilaiTkaMtk)
    if (mtkErr) errs.nilai_tka_mtk = mtkErr
    const bindoErr = validateOptionalScore(nilaiTkaBindo)
    if (bindoErr) errs.nilai_tka_bindo = bindoErr

    const cleanPhone = noHp.replace(/\D/g, '')
    if (!/^0\d{8,12}$/.test(cleanPhone)) errs.no_hp = 'Gunakan format 08xxxxxxxxx (9–13 digit)'

    // Validasi Tab 2 — Keluarga & Orang Tua
    if (!statusAyah) errs.status_ayah = 'Status ayah wajib dipilih'
    if (!statusIbu) errs.status_ibu = 'Status ibu wajib dipilih'
    if (!tinggalBersama) errs.tinggal_bersama = 'Pilih tempat tinggal peserta'

    if (ayahHidup) {
      if (!ayahNama.trim()) errs.ayah_nama = 'Nama ayah wajib diisi'
      if (!ayahPekerjaan) errs.ayah_pekerjaan = 'Pekerjaan ayah wajib dipilih'
      if (ayahPekerjaan === 'Lainnya' && !ayahPekerjaanLainnya.trim()) {
        errs.ayah_pekerjaan_lainnya = 'Tuliskan pekerjaan ayah'
      }
    }
    if (ibuHidup) {
      if (!ibuNama.trim()) errs.ibu_nama = 'Nama ibu wajib diisi'
      if (!ibuPekerjaan) errs.ibu_pekerjaan = 'Pekerjaan ibu wajib dipilih'
      if (ibuPekerjaan === 'Lainnya' && !ibuPekerjaanLainnya.trim()) {
        errs.ibu_pekerjaan_lainnya = 'Tuliskan pekerjaan ibu'
      }
    }
    const finalMemilikiWali = tinggalBersama === 'wali' ? true : memilikiWali
    if (finalMemilikiWali) {
      if (!waliNama.trim()) errs.wali_nama = 'Nama wali wajib diisi'
      if (!waliHubungan.trim()) errs.wali_hubungan = 'Hubungan wali wajib diisi'
      if (!waliHp.trim()) errs.wali_hp = 'No. HP wali wajib diisi'
    }

    // Validasi Tab 3 — Jalur
    if (!jalur) errs.jalur = 'Jalur pendaftaran wajib dipilih'
    if (jalur === 'domisili' && !jarakRumah.trim()) errs.jarak_rumah = 'Jarak rumah ke sekolah wajib diisi'
    if (jalur === 'prestasi') {
      if (!jenisPrestasi.trim()) errs.jenis_prestasi = 'Jenis prestasi wajib diisi'
      if (!peringkatPrestasi.trim()) errs.peringkat_prestasi = 'Peringkat wajib diisi'
      if (!tingkatPrestasi) errs.tingkat_prestasi = 'Tingkat prestasi wajib dipilih'
    }
    if (jalur === 'afirmasi' && !jenisAfirmasi) errs.jenis_afirmasi = 'Jenis bantuan sosial wajib dipilih'
    if (jalur === 'mutasi') {
      if (!alasanMutasi.trim()) errs.alasan_mutasi = 'Alasan mutasi wajib diisi'
      if (!asalDaerah.trim()) errs.asal_daerah = 'Daerah asal wajib diisi'
    }

    setFieldErrors(errs)

    const errorKeys = Object.keys(errs)
    if (errorKeys.length > 0) {
      const dataKeys = new Set([
        'nama_lengkap', 'nisn', 'nik', 'tempat_lahir', 'tanggal_lahir', 'jenis_kelamin',
        'agama', 'alamat', 'kecamatan', 'desa', 'asal_sekolah', 'nilai_rata_skhu',
        'nilai_tka_mtk', 'nilai_tka_bindo', 'no_hp',
      ])
      const keluargaKeys = new Set([
        'status_ayah', 'status_ibu', 'tinggal_bersama',
        'ayah_nama', 'ayah_pekerjaan', 'ayah_pekerjaan_lainnya',
        'ibu_nama', 'ibu_pekerjaan', 'ibu_pekerjaan_lainnya',
        'wali_nama', 'wali_hubungan', 'wali_hp',
      ])
      if (errorKeys.some((k) => dataKeys.has(k))) setActiveTab('data')
      else if (errorKeys.some((k) => keluargaKeys.has(k))) setActiveTab('keluarga')
      else setActiveTab('jalur')

      setFormError(`Periksa kembali ${errorKeys.length} kolom yang masih kosong atau belum valid.`)
      return
    }

    setFormError(null)

    // Susun payload bersih sambil menjaga field lama (legacy) bila mode edit
    const finalDataDiri: DataDiri = {
      ...(dd?.no_kk ? { no_kk: dd.no_kk } : {}),
      ...(dd?.kabupaten ? { kabupaten: dd.kabupaten } : {}),
      ...(dd?.provinsi ? { provinsi: dd.provinsi } : {}),
      nama_lengkap: namaLengkap.trim(),
      nisn: cleanNisn,
      nik: cleanNik,
      tempat_lahir: tempatLahir.trim(),
      tanggal_lahir: tanggalLahir,
      jenis_kelamin: jenisKelamin as 'L' | 'P',
      agama,
      alamat: alamat.trim(),
      rt: rt.trim() || '000',
      rw: rw.trim() || '000',
      kecamatan,
      desa,
      asal_sekolah: asalSekolah.trim(),
      nilai_rata_skhu: normalizeScore(nilaiSkhu),
      nilai_tka_mtk: normalizeScore(nilaiTkaMtk),
      nilai_tka_bindo: normalizeScore(nilaiTkaBindo),
      no_hp: cleanPhone,
    }

    const finalKondisi: KondisiKeluarga = {
      status_ayah: statusAyah as StatusOrangTua,
      status_ibu: statusIbu as StatusOrangTua,
      tinggal_bersama: tinggalBersama as TinggalBersama,
      memiliki_wali: finalMemilikiWali,
    }

    const finalOrtu: DataOrangTua = {}
    if (ayahHidup) {
      finalOrtu.ayah = {
        ...(ortu?.ayah?.nik ? { nik: ortu.ayah.nik } : {}),
        ...(ortu?.ayah?.pendidikan ? { pendidikan: ortu.ayah.pendidikan } : {}),
        ...(ortu?.ayah?.penghasilan ? { penghasilan: ortu.ayah.penghasilan } : {}),
        nama: ayahNama.trim(),
        pekerjaan: ayahPekerjaan === 'Lainnya' ? ayahPekerjaanLainnya.trim() : ayahPekerjaan,
        no_hp: ayahHp.trim() || undefined,
      }
    }
    if (ibuHidup) {
      finalOrtu.ibu = {
        ...(ortu?.ibu?.nik ? { nik: ortu.ibu.nik } : {}),
        ...(ortu?.ibu?.pendidikan ? { pendidikan: ortu.ibu.pendidikan } : {}),
        ...(ortu?.ibu?.penghasilan ? { penghasilan: ortu.ibu.penghasilan } : {}),
        nama: ibuNama.trim(),
        pekerjaan: ibuPekerjaan === 'Lainnya' ? ibuPekerjaanLainnya.trim() : ibuPekerjaan,
        no_hp: ibuHp.trim() || undefined,
      }
    }
    if (finalMemilikiWali) {
      finalOrtu.wali = {
        ...(ortu?.wali?.nik ? { nik: ortu.wali.nik } : {}),
        nama: waliNama.trim(),
        hubungan: waliHubungan.trim(),
        no_hp: waliHp.trim(),
      }
    }

    const finalJalur: JalurData = { jalur: jalur as JalurPendaftaran }
    if (jalur === 'domisili') {
      finalJalur.metode_jarak = metodeJarak
      finalJalur.jarak_rumah_ke_sekolah = jarakRumah.trim()
      if (metodeJarak === 'maps' && jarakMeter !== undefined) {
        finalJalur.jarak_meter = jarakMeter
        finalJalur.koordinat_rumah = koordinatRumah
      }
    } else if (jalur === 'prestasi') {
      finalJalur.jenis_prestasi = jenisPrestasi.trim()
      finalJalur.peringkat_prestasi = peringkatPrestasi.trim()
      finalJalur.tingkat_prestasi = tingkatPrestasi
    } else if (jalur === 'afirmasi') {
      finalJalur.jenis_afirmasi = jenisAfirmasi
      if (noPkh.trim()) finalJalur.no_pkh = noPkh.trim()
    } else if (jalur === 'mutasi') {
      finalJalur.alasan_mutasi = alasanMutasi.trim()
      finalJalur.asal_daerah = asalDaerah.trim()
    }

    await onSubmit({
      data_diri: finalDataDiri,
      kondisi_keluarga: finalKondisi,
      data_orang_tua: finalOrtu,
      jalur_data: finalJalur,
      initial_status: initialStatus,
    })
  }

  const dataHasError = [
    'nama_lengkap', 'nisn', 'nik', 'tempat_lahir', 'tanggal_lahir', 'jenis_kelamin',
    'agama', 'alamat', 'kecamatan', 'desa', 'asal_sekolah', 'nilai_rata_skhu',
    'nilai_tka_mtk', 'nilai_tka_bindo', 'no_hp',
  ].some((k) => Boolean(fieldErrors[k]))

  const keluargaHasError = [
    'status_ayah', 'status_ibu', 'tinggal_bersama',
    'ayah_nama', 'ayah_pekerjaan', 'ayah_pekerjaan_lainnya',
    'ibu_nama', 'ibu_pekerjaan', 'ibu_pekerjaan_lainnya',
    'wali_nama', 'wali_hubungan', 'wali_hp',
  ].some((k) => Boolean(fieldErrors[k]))

  const jalurHasError = [
    'jalur', 'jarak_rumah', 'jenis_prestasi', 'peringkat_prestasi', 'tingkat_prestasi',
    'jenis_afirmasi', 'alasan_mutasi', 'asal_daerah',
  ].some((k) => Boolean(fieldErrors[k]))

  const tabs: { key: FormTab; label: string; icon: typeof User; hasErr: boolean }[] = [
    { key: 'data', label: 'Data Diri', icon: User, hasErr: dataHasError },
    { key: 'keluarga', label: 'Keluarga', icon: Users, hasErr: keluargaHasError },
    { key: 'jalur', label: 'Jalur', icon: Route, hasErr: jalurHasError },
  ]

  const errText = (key: string) =>
    fieldErrors[key] ? (
      <p style={{ fontSize: '0.7rem', color: '#dc2626', marginTop: 4, fontWeight: 500 }}>
        {fieldErrors[key]}
      </p>
    ) : null

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(3px)',
        zIndex: 240,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
      onClick={() => !saving && onClose()}
    >
      <motion.form
        onSubmit={handleSave}
        noValidate
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 36, opacity: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#ffffff',
          borderRadius: '18px 18px 0 0',
          width: '100%',
          maxWidth: 620,
          maxHeight: '94dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px 0',
            borderBottom: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.0625rem', fontWeight: 700, color: '#0f172a' }}>
                  {mode === 'create' ? 'Input pendaftar manual (offline)' : 'Edit data peserta'}
                </h2>
                {mode === 'edit' && initialReg?.registration_number && (
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#1e40af',
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      padding: '2px 8px',
                      borderRadius: 999,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {initialReg.registration_number}
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                {mode === 'create'
                  ? 'Masukkan data dari formulir kertas. Nomor SPMB-XXX dibuat otomatis dan berkas dapat langsung dipindai.'
                  : 'Perbaiki data peserta yang keliru sesuai berkas fisik / hasil scan.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="Tutup form"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#475569',
                flexShrink: 0,
              }}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>

          {/* 3 Tabs */}
          <div style={{ display: 'flex', gap: 4 }}>
            {tabs.map((t) => {
              const active = activeTab === t.key
              const Icon = t.icon
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  style={{
                    flex: 1,
                    padding: '10px 6px',
                    background: 'none',
                    border: 'none',
                    borderBottom: active ? '2px solid #1a56db' : '2px solid transparent',
                    marginBottom: -1,
                    color: active ? '#1a56db' : '#64748b',
                    fontSize: '0.8125rem',
                    fontWeight: active ? 600 : 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                >
                  <Icon size={15} strokeWidth={1.75} />
                  {t.label}
                  {t.hasErr && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: '#dc2626',
                        display: 'inline-block',
                      }}
                    />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Body (Scrollable) */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px 20px' }}>
          {formError && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '10px 12px',
                marginBottom: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} strokeWidth={1.75} color="#dc2626" style={{ flexShrink: 0 }} />
              <p style={{ fontSize: '0.78125rem', color: '#b91c1c', fontWeight: 500 }}>{formError}</p>
            </div>
          )}

          {/* ── TAB 1: DATA DIRI & NILAI ── */}
          {activeTab === 'data' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ ...sectionHeadingStyle, marginTop: 0 }}>Identitas peserta</p>

              <div>
                <label style={labelStyle}>Nama lengkap (sesuai akta) *</label>
                <input
                  value={namaLengkap}
                  onChange={(e) => { setNamaLengkap(e.target.value); clearErr('nama_lengkap') }}
                  placeholder="Nama lengkap sesuai akta kelahiran"
                  style={{ borderColor: fieldErrors.nama_lengkap ? 'var(--color-error)' : undefined }}
                />
                {errText('nama_lengkap')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>NISN (10 digit) *</label>
                  <input
                    value={nisn}
                    onChange={(e) => { setNisn(e.target.value.replace(/\D/g, '').slice(0, 10)); clearErr('nisn') }}
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10 digit"
                    style={{ borderColor: fieldErrors.nisn ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                  />
                  {errText('nisn')}
                </div>
                <div>
                  <label style={labelStyle}>NIK (16 digit) *</label>
                  <input
                    value={nik}
                    onChange={(e) => { setNik(e.target.value.replace(/\D/g, '').slice(0, 16)); clearErr('nik') }}
                    inputMode="numeric"
                    maxLength={16}
                    placeholder="16 digit"
                    style={{ borderColor: fieldErrors.nik ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                  />
                  {errText('nik')}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Tempat lahir *</label>
                  <input
                    value={tempatLahir}
                    onChange={(e) => { setTempatLahir(e.target.value); clearErr('tempat_lahir') }}
                    placeholder="Sesuai akta kelahiran"
                    style={{ borderColor: fieldErrors.tempat_lahir ? 'var(--color-error)' : undefined }}
                  />
                  {errText('tempat_lahir')}
                </div>
                <div>
                  <label style={labelStyle}>Tanggal lahir *</label>
                  <BirthDatePicker
                    value={tanggalLahir}
                    onChange={(val) => { setTanggalLahir(val); clearErr('tanggal_lahir') }}
                    hasError={Boolean(fieldErrors.tanggal_lahir)}
                  />
                  {errText('tanggal_lahir')}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Jenis kelamin *</label>
                  <select
                    value={jenisKelamin}
                    onChange={(e) => { setJenisKelamin(e.target.value as 'L' | 'P' | ''); clearErr('jenis_kelamin') }}
                    style={{ borderColor: fieldErrors.jenis_kelamin ? 'var(--color-error)' : undefined }}
                  >
                    <option value="">Pilih</option>
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                  {errText('jenis_kelamin')}
                </div>
                <div>
                  <label style={labelStyle}>Agama *</label>
                  <select
                    value={agama}
                    onChange={(e) => { setAgama(e.target.value); clearErr('agama') }}
                    style={{ borderColor: fieldErrors.agama ? 'var(--color-error)' : undefined }}
                  >
                    <option value="">Pilih</option>
                    {AGAMA_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                  {errText('agama')}
                </div>
              </div>

              <p style={sectionHeadingStyle}>Alamat (Kab. Tanah Bumbu)</p>

              <div>
                <label style={labelStyle}>Alamat (jalan / dusun) *</label>
                <input
                  value={alamat}
                  onChange={(e) => { setAlamat(e.target.value); clearErr('alamat') }}
                  placeholder="Nama jalan atau dusun"
                  style={{ borderColor: fieldErrors.alamat ? 'var(--color-error)' : undefined }}
                />
                {errText('alamat')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>RT (kosong = 000)</label>
                  <input
                    value={rt}
                    onChange={(e) => setRt(e.target.value.replace(/\D/g, '').slice(0, 3))}
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="000"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>RW (kosong = 000)</label>
                  <input
                    value={rw}
                    onChange={(e) => setRw(e.target.value.replace(/\D/g, '').slice(0, 3))}
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="000"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Kecamatan *</label>
                  <select
                    value={kecamatan}
                    onChange={(e) => {
                      setKecamatan(e.target.value)
                      setDesa('')
                      clearErr('kecamatan')
                      clearErr('desa')
                    }}
                    style={{ borderColor: fieldErrors.kecamatan ? 'var(--color-error)' : undefined }}
                  >
                    <option value="">Pilih kecamatan</option>
                    {kecamatanOptions.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                  {errText('kecamatan')}
                </div>
                <div>
                  <label style={labelStyle}>Desa / kelurahan *</label>
                  <select
                    value={desa}
                    disabled={!kecamatan}
                    onChange={(e) => { setDesa(e.target.value); clearErr('desa') }}
                    style={{
                      borderColor: fieldErrors.desa ? 'var(--color-error)' : undefined,
                      backgroundColor: !kecamatan ? '#f8fafc' : undefined,
                      color: !kecamatan ? '#94a3b8' : undefined,
                    }}
                  >
                    <option value="">{kecamatan ? 'Pilih desa / kelurahan' : 'Pilih kecamatan dulu'}</option>
                    {desaOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  {errText('desa')}
                </div>
              </div>

              <p style={sectionHeadingStyle}>Asal sekolah, nilai & kontak</p>

              <div>
                <label style={labelStyle}>Nama SD / MI asal *</label>
                <input
                  value={asalSekolah}
                  onChange={(e) => { setAsalSekolah(e.target.value); clearErr('asal_sekolah') }}
                  placeholder="SD Negeri / MI"
                  style={{ borderColor: fieldErrors.asal_sekolah ? 'var(--color-error)' : undefined }}
                />
                {errText('asal_sekolah')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div>
                  <label style={labelStyle}>Rata-rata SKHU</label>
                  <input
                    value={nilaiSkhu}
                    onChange={(e) => { setNilaiSkhu(e.target.value); clearErr('nilai_rata_skhu') }}
                    inputMode="decimal"
                    placeholder="0–100"
                    style={{ borderColor: fieldErrors.nilai_rata_skhu ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                  />
                  {errText('nilai_rata_skhu')}
                </div>
                <div>
                  <label style={labelStyle}>TKA Matematika</label>
                  <input
                    value={nilaiTkaMtk}
                    onChange={(e) => { setNilaiTkaMtk(e.target.value); clearErr('nilai_tka_mtk') }}
                    inputMode="decimal"
                    placeholder="0–100"
                    style={{ borderColor: fieldErrors.nilai_tka_mtk ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                  />
                  {errText('nilai_tka_mtk')}
                </div>
                <div>
                  <label style={labelStyle}>TKA B. Indo</label>
                  <input
                    value={nilaiTkaBindo}
                    onChange={(e) => { setNilaiTkaBindo(e.target.value); clearErr('nilai_tka_bindo') }}
                    inputMode="decimal"
                    placeholder="0–100"
                    style={{ borderColor: fieldErrors.nilai_tka_bindo ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                  />
                  {errText('nilai_tka_bindo')}
                </div>
              </div>

              <div>
                <label style={labelStyle}>No. HP / WA yang bisa dihubungi *</label>
                <input
                  value={noHp}
                  onChange={(e) => { setNoHp(e.target.value.replace(/\D/g, '').slice(0, 13)); clearErr('no_hp') }}
                  type="tel"
                  inputMode="numeric"
                  placeholder="08xxxxxxxxxx"
                  style={{ borderColor: fieldErrors.no_hp ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                />
                {errText('no_hp')}
              </div>
            </div>
          )}

          {/* ── TAB 2: KELUARGA & ORANG TUA ── */}
          {activeTab === 'keluarga' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ ...sectionHeadingStyle, marginTop: 0 }}>Kondisi keluarga</p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Status ayah *</label>
                  <select
                    value={statusAyah}
                    onChange={(e) => { setStatusAyah(e.target.value as StatusOrangTua | ''); clearErr('status_ayah') }}
                    style={{ borderColor: fieldErrors.status_ayah ? 'var(--color-error)' : undefined }}
                  >
                    <option value="">Pilih status</option>
                    {STATUS_ORTU_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  {errText('status_ayah')}
                </div>
                <div>
                  <label style={labelStyle}>Status ibu *</label>
                  <select
                    value={statusIbu}
                    onChange={(e) => { setStatusIbu(e.target.value as StatusOrangTua | ''); clearErr('status_ibu') }}
                    style={{ borderColor: fieldErrors.status_ibu ? 'var(--color-error)' : undefined }}
                  >
                    <option value="">Pilih status</option>
                    {STATUS_ORTU_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  {errText('status_ibu')}
                </div>
              </div>

              <div>
                <label style={labelStyle}>Peserta tinggal bersama *</label>
                <select
                  value={tinggalBersama}
                  disabled={!statusAyah || !statusIbu}
                  onChange={(e) => {
                    const val = e.target.value as TinggalBersama | ''
                    setTinggalBersama(val)
                    if (val === 'wali') setMemilikiWali(true)
                    clearErr('tinggal_bersama')
                  }}
                  style={{ borderColor: fieldErrors.tinggal_bersama ? 'var(--color-error)' : undefined }}
                >
                  <option value="">Pilih tempat tinggal</option>
                  {tinggalOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {errText('tinggal_bersama')}
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: memilikiWali ? '#eff6ff' : '#f8fafc',
                  border: `1px solid ${memilikiWali ? '#bfdbfe' : '#e2e8f0'}`,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={memilikiWali}
                  onChange={(e) => setMemilikiWali(e.target.checked)}
                  style={{ width: 17, height: 17, marginTop: 2, accentColor: '#1a56db', flexShrink: 0 }}
                />
                <span style={{ fontSize: '0.8125rem', color: '#0f172a', fontWeight: 500, lineHeight: 1.45 }}>
                  Peserta memiliki wali (selain orang tua kandung)
                </span>
              </label>

              {ayahHidup && (
                <>
                  <p style={sectionHeadingStyle}>Data ayah kandung</p>
                  <div>
                    <label style={labelStyle}>Nama lengkap ayah *</label>
                    <input
                      value={ayahNama}
                      onChange={(e) => { setAyahNama(e.target.value); clearErr('ayah_nama') }}
                      placeholder="Nama ayah kandung"
                      style={{ borderColor: fieldErrors.ayah_nama ? 'var(--color-error)' : undefined }}
                    />
                    {errText('ayah_nama')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={labelStyle}>Pekerjaan ayah *</label>
                      <select
                        value={ayahPekerjaan}
                        onChange={(e) => { setAyahPekerjaan(e.target.value); clearErr('ayah_pekerjaan') }}
                        style={{ borderColor: fieldErrors.ayah_pekerjaan ? 'var(--color-error)' : undefined }}
                      >
                        <option value="">Pilih pekerjaan</option>
                        {PEKERJAAN_OPTIONS.filter((p) => p !== 'Ibu Rumah Tangga').map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      {errText('ayah_pekerjaan')}
                    </div>
                    <div>
                      <label style={labelStyle}>No. HP ayah (opsional)</label>
                      <input
                        value={ayahHp}
                        onChange={(e) => setAyahHp(e.target.value.replace(/\D/g, '').slice(0, 13))}
                        type="tel"
                        inputMode="numeric"
                        placeholder="08xxxxxxxxxx"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      />
                    </div>
                  </div>
                  {ayahPekerjaan === 'Lainnya' && (
                    <div>
                      <label style={labelStyle}>Tuliskan pekerjaan ayah *</label>
                      <input
                        value={ayahPekerjaanLainnya}
                        onChange={(e) => { setAyahPekerjaanLainnya(e.target.value); clearErr('ayah_pekerjaan_lainnya') }}
                        placeholder="Contoh: Sopir, Pedagang"
                        style={{ borderColor: fieldErrors.ayah_pekerjaan_lainnya ? 'var(--color-error)' : undefined }}
                      />
                      {errText('ayah_pekerjaan_lainnya')}
                    </div>
                  )}
                </>
              )}

              {ibuHidup && (
                <>
                  <p style={sectionHeadingStyle}>Data ibu kandung</p>
                  <div>
                    <label style={labelStyle}>Nama lengkap ibu *</label>
                    <input
                      value={ibuNama}
                      onChange={(e) => { setIbuNama(e.target.value); clearErr('ibu_nama') }}
                      placeholder="Nama ibu kandung"
                      style={{ borderColor: fieldErrors.ibu_nama ? 'var(--color-error)' : undefined }}
                    />
                    {errText('ibu_nama')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={labelStyle}>Pekerjaan ibu *</label>
                      <select
                        value={ibuPekerjaan}
                        onChange={(e) => { setIbuPekerjaan(e.target.value); clearErr('ibu_pekerjaan') }}
                        style={{ borderColor: fieldErrors.ibu_pekerjaan ? 'var(--color-error)' : undefined }}
                      >
                        <option value="">Pilih pekerjaan</option>
                        {PEKERJAAN_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      {errText('ibu_pekerjaan')}
                    </div>
                    <div>
                      <label style={labelStyle}>No. HP ibu (opsional)</label>
                      <input
                        value={ibuHp}
                        onChange={(e) => setIbuHp(e.target.value.replace(/\D/g, '').slice(0, 13))}
                        type="tel"
                        inputMode="numeric"
                        placeholder="08xxxxxxxxxx"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      />
                    </div>
                  </div>
                  {ibuPekerjaan === 'Lainnya' && (
                    <div>
                      <label style={labelStyle}>Tuliskan pekerjaan ibu *</label>
                      <input
                        value={ibuPekerjaanLainnya}
                        onChange={(e) => { setIbuPekerjaanLainnya(e.target.value); clearErr('ibu_pekerjaan_lainnya') }}
                        placeholder="Contoh: Penjahit, Pedagang"
                        style={{ borderColor: fieldErrors.ibu_pekerjaan_lainnya ? 'var(--color-error)' : undefined }}
                      />
                      {errText('ibu_pekerjaan_lainnya')}
                    </div>
                  )}
                </>
              )}

              {(memilikiWali || tinggalBersama === 'wali') && (
                <>
                  <p style={sectionHeadingStyle}>Data wali</p>
                  <div>
                    <label style={labelStyle}>Nama wali *</label>
                    <input
                      value={waliNama}
                      onChange={(e) => { setWaliNama(e.target.value); clearErr('wali_nama') }}
                      placeholder="Nama lengkap wali"
                      style={{ borderColor: fieldErrors.wali_nama ? 'var(--color-error)' : undefined }}
                    />
                    {errText('wali_nama')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={labelStyle}>Hubungan *</label>
                      <input
                        value={waliHubungan}
                        onChange={(e) => { setWaliHubungan(e.target.value); clearErr('wali_hubungan') }}
                        placeholder="Kakek, paman, kakak"
                        style={{ borderColor: fieldErrors.wali_hubungan ? 'var(--color-error)' : undefined }}
                      />
                      {errText('wali_hubungan')}
                    </div>
                    <div>
                      <label style={labelStyle}>No. HP / WA wali *</label>
                      <input
                        value={waliHp}
                        onChange={(e) => { setWaliHp(e.target.value.replace(/\D/g, '').slice(0, 13)); clearErr('wali_hp') }}
                        type="tel"
                        inputMode="numeric"
                        placeholder="08xxxxxxxxxx"
                        style={{ borderColor: fieldErrors.wali_hp ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
                      />
                      {errText('wali_hp')}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── TAB 3: JALUR PENDAFTARAN ── */}
          {activeTab === 'jalur' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ ...sectionHeadingStyle, marginTop: 0 }}>Pilih jalur pendaftaran</p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {JALUR_CARDS.map((jc) => {
                  const Icon = jc.icon
                  const active = jalur === jc.key
                  return (
                    <button
                      key={jc.key}
                      type="button"
                      onClick={() => { setJalur(jc.key); clearErr('jalur') }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '11px 12px',
                        borderRadius: 10,
                        border: `1.5px solid ${active ? '#1a56db' : '#e2e8f0'}`,
                        background: active ? '#eff6ff' : '#ffffff',
                        color: active ? '#1e40af' : '#334155',
                        fontWeight: active ? 700 : 500,
                        fontSize: '0.875rem',
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size={17} strokeWidth={1.75} color={active ? '#1a56db' : '#64748b'} />
                      {jc.label}
                    </button>
                  )
                })}
              </div>
              {errText('jalur')}

              {jalur === 'domisili' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(['manual', 'maps'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMetodeJarak(m)}
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: `1px solid ${metodeJarak === m ? '#1a56db' : '#cbd5e1'}`,
                          background: metodeJarak === m ? '#eff6ff' : '#ffffff',
                          color: metodeJarak === m ? '#1a56db' : '#475569',
                          fontSize: '0.8125rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {m === 'manual' ? 'Tulis manual' : 'Pinpoint Maps'}
                      </button>
                    ))}
                  </div>

                  {metodeJarak === 'maps' && (
                    <DomisiliMapPicker
                      initialCoords={parseCoords(koordinatRumah)}
                      onChange={(res) => {
                        setJarakRumah(res.formattedDistance)
                        setJarakMeter(res.distanceMeters)
                        setKoordinatRumah(`${res.lat.toFixed(6)}, ${res.lng.toFixed(6)}`)
                        clearErr('jarak_rumah')
                      }}
                    />
                  )}

                  <div>
                    <label style={labelStyle}>Jarak rumah ke sekolah *</label>
                    <input
                      value={jarakRumah}
                      onChange={(e) => { setJarakRumah(e.target.value); clearErr('jarak_rumah') }}
                      placeholder="Contoh: 500 m atau 1.2 km"
                      style={{ borderColor: fieldErrors.jarak_rumah ? 'var(--color-error)' : undefined }}
                    />
                    {errText('jarak_rumah')}
                  </div>
                </div>
              )}

              {jalur === 'prestasi' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                  <div>
                    <label style={labelStyle}>Jenis kejuaraan / prestasi *</label>
                    <input
                      value={jenisPrestasi}
                      onChange={(e) => { setJenisPrestasi(e.target.value); clearErr('jenis_prestasi') }}
                      placeholder="Contoh: OSN Matematika, O2SN Pencak Silat"
                      style={{ borderColor: fieldErrors.jenis_prestasi ? 'var(--color-error)' : undefined }}
                    />
                    {errText('jenis_prestasi')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={labelStyle}>Peringkat *</label>
                      <input
                        value={peringkatPrestasi}
                        onChange={(e) => { setPeringkatPrestasi(e.target.value); clearErr('peringkat_prestasi') }}
                        placeholder="Juara 1, Juara 2, dst."
                        style={{ borderColor: fieldErrors.peringkat_prestasi ? 'var(--color-error)' : undefined }}
                      />
                      {errText('peringkat_prestasi')}
                    </div>
                    <div>
                      <label style={labelStyle}>Tingkat *</label>
                      <select
                        value={tingkatPrestasi}
                        onChange={(e) => { setTingkatPrestasi(e.target.value); clearErr('tingkat_prestasi') }}
                        style={{ borderColor: fieldErrors.tingkat_prestasi ? 'var(--color-error)' : undefined }}
                      >
                        <option value="">Pilih tingkat</option>
                        {TINGKAT_PRESTASI.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      {errText('tingkat_prestasi')}
                    </div>
                  </div>
                </div>
              )}

              {jalur === 'afirmasi' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                  <div>
                    <label style={labelStyle}>Jenis bantuan sosial *</label>
                    <select
                      value={jenisAfirmasi}
                      onChange={(e) => { setJenisAfirmasi(e.target.value); clearErr('jenis_afirmasi') }}
                      style={{ borderColor: fieldErrors.jenis_afirmasi ? 'var(--color-error)' : undefined }}
                    >
                      <option value="">Pilih jenis bantuan</option>
                      {JENIS_AFIRMASI.map((j) => <option key={j} value={j}>{j}</option>)}
                    </select>
                    {errText('jenis_afirmasi')}
                  </div>
                  <div>
                    <label style={labelStyle}>No. KIP / PKH / SKTM (opsional)</label>
                    <input
                      value={noPkh}
                      onChange={(e) => setNoPkh(e.target.value)}
                      placeholder="Nomor kartu atau surat"
                    />
                  </div>
                </div>
              )}

              {jalur === 'mutasi' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                  <div>
                    <label style={labelStyle}>Alasan mutasi / pindah *</label>
                    <input
                      value={alasanMutasi}
                      onChange={(e) => { setAlasanMutasi(e.target.value); clearErr('alasan_mutasi') }}
                      placeholder="Contoh: Pindah tugas orang tua"
                      style={{ borderColor: fieldErrors.alasan_mutasi ? 'var(--color-error)' : undefined }}
                    />
                    {errText('alasan_mutasi')}
                  </div>
                  <div>
                    <label style={labelStyle}>Daerah asal *</label>
                    <input
                      value={asalDaerah}
                      onChange={(e) => { setAsalDaerah(e.target.value); clearErr('asal_daerah') }}
                      placeholder="Kota atau kabupaten asal"
                      style={{ borderColor: fieldErrors.asal_daerah ? 'var(--color-error)' : undefined }}
                    />
                    {errText('asal_daerah')}
                  </div>
                </div>
              )}

              {/* Opsi status awal khusus mode Input Manual */}
              {mode === 'create' && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: 8 }}>
                    Status awal pendaftaran manual
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setInitialStatus('submitted')}
                      style={{
                        padding: '9px 10px',
                        borderRadius: 8,
                        border: `1.5px solid ${initialStatus === 'submitted' ? '#1a56db' : '#cbd5e1'}`,
                        background: initialStatus === 'submitted' ? '#eff6ff' : '#ffffff',
                        color: initialStatus === 'submitted' ? '#1e40af' : '#475569',
                        fontSize: '0.78125rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Menunggu verifikasi
                    </button>
                    <button
                      type="button"
                      onClick={() => setInitialStatus('verified')}
                      style={{
                        padding: '9px 10px',
                        borderRadius: 8,
                        border: `1.5px solid ${initialStatus === 'verified' ? '#15803d' : '#cbd5e1'}`,
                        background: initialStatus === 'verified' ? '#f0fdf4' : '#ffffff',
                        color: initialStatus === 'verified' ? '#15803d' : '#475569',
                        fontSize: '0.78125rem',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                      }}
                    >
                      <CheckCircle2 size={14} strokeWidth={2} />
                      Langsung terverifikasi
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 20px 14px',
            borderTop: '1px solid #e2e8f0',
            background: '#ffffff',
            display: 'flex',
            gap: 10,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            style={{
              flex: 1,
              height: 44,
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{
              flex: 2,
              height: 44,
              borderRadius: 10,
              border: 'none',
              background: '#1a56db',
              color: '#ffffff',
              fontSize: '0.875rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? (
              <RefreshCw size={15} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite' }} />
            ) : mode === 'create' ? (
              <UserPlus size={16} strokeWidth={1.75} />
            ) : (
              <Save size={15} strokeWidth={1.75} />
            )}
            {mode === 'create' ? 'Simpan pendaftar manual' : 'Simpan perubahan'}
          </button>
        </div>
      </motion.form>
    </motion.div>
  )
}
