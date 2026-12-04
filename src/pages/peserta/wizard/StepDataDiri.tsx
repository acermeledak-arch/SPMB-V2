import { Controller, useForm } from 'react-hook-form'
import { useWizardStore } from '@/store'
import type { DataDiri } from '@/types'
import { KECAMATAN_TANAH_BUMBU, TANAH_BUMBU_WILAYAH } from '@/data/tanahBumbu'
import BirthDatePicker from '@/components/BirthDatePicker'
import { ChevronRight } from 'lucide-react'
import FormField from './FormField'

interface Props { onNext: () => void; onBack: () => void }

const AGAMA_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']
const JENIS_KELAMIN = [{ value: 'L', label: 'Laki-laki' }, { value: 'P', label: 'Perempuan' }]

function validateNilai(raw?: string): true | string {
  if (!raw || !raw.trim()) return 'Wajib diisi'
  const normalized = raw.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) {
    return 'Angka 0–100 (maks. 2 desimal)'
  }
  const num = Number(normalized)
  if (Number.isNaN(num) || num < 0 || num > 100) {
    return 'Nilai harus 0 sampai 100'
  }
  return true
}

function normalizeNilai(raw?: string): string {
  return (raw ?? '').trim().replace(',', '.')
}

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

export default function StepDataDiri({ onNext }: Props) {
  const { registration, updateRegistration, markStepComplete } = useWizardStore()

  const savedKecamatan = registration.data_diri?.kecamatan ?? ''
  const validSavedKecamatan = Object.prototype.hasOwnProperty.call(TANAH_BUMBU_WILAYAH, savedKecamatan)
    ? savedKecamatan
    : ''
  const savedDesa = registration.data_diri?.desa ?? ''
  const validSavedDesa = validSavedKecamatan && TANAH_BUMBU_WILAYAH[validSavedKecamatan].includes(savedDesa)
    ? savedDesa
    : ''

  const { register, control, handleSubmit, watch, setValue, formState: { errors } } = useForm<DataDiri>({
    defaultValues: {
      ...registration.data_diri,
      kecamatan: validSavedKecamatan,
      desa: validSavedDesa,
    },
  })

  const selectedKecamatan = watch('kecamatan') || ''
  const desaOptions = selectedKecamatan && TANAH_BUMBU_WILAYAH[selectedKecamatan]
    ? TANAH_BUMBU_WILAYAH[selectedKecamatan]
    : []

  function onSubmit(data: DataDiri) {
    const cleanData: DataDiri = {
      nama_lengkap: data.nama_lengkap,
      nisn: data.nisn,
      nik: data.nik,
      tempat_lahir: data.tempat_lahir,
      tanggal_lahir: data.tanggal_lahir,
      jenis_kelamin: data.jenis_kelamin,
      agama: data.agama,
      alamat: data.alamat,
      rt: data.rt?.trim() || '000',
      rw: data.rw?.trim() || '000',
      kecamatan: data.kecamatan,
      desa: data.desa,
      asal_sekolah: data.asal_sekolah,
      nilai_rata_skhu: normalizeNilai(data.nilai_rata_skhu),
      nilai_tka_mtk: normalizeNilai(data.nilai_tka_mtk),
      nilai_tka_bindo: normalizeNilai(data.nilai_tka_bindo),
      no_hp: data.no_hp,
    }
    updateRegistration({ data_diri: cleanData })
    markStepComplete('data_diri')
    onNext()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Identitas peserta</h2>

        <FormField label="Nama lengkap (sesuai akta)" error={errors.nama_lengkap?.message}>
          <input
            {...register('nama_lengkap', { required: 'Nama lengkap wajib diisi' })}
            placeholder="Nama sesuai akta kelahiran"
            style={{ borderColor: errors.nama_lengkap ? 'var(--color-error)' : undefined }}
          />
        </FormField>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="NISN" error={errors.nisn?.message}>
            <input
              {...register('nisn', {
                required: 'NISN wajib diisi',
                pattern: { value: /^\d{10}$/, message: 'NISN harus 10 digit' },
              })}
              inputMode="numeric"
              placeholder="10 digit"
              maxLength={10}
              style={{ borderColor: errors.nisn ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
            />
          </FormField>

          <FormField label="NIK" error={errors.nik?.message}>
            <input
              {...register('nik', {
                required: 'NIK wajib diisi',
                pattern: { value: /^\d{16}$/, message: 'NIK harus 16 digit' },
              })}
              inputMode="numeric"
              placeholder="16 digit"
              maxLength={16}
              style={{ borderColor: errors.nik ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
            />
          </FormField>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="Tempat lahir" error={errors.tempat_lahir?.message}>
            <input
              {...register('tempat_lahir', { required: 'Wajib diisi' })}
              placeholder="Sesuai akta kelahiran"
              style={{ borderColor: errors.tempat_lahir ? 'var(--color-error)' : undefined }}
            />
          </FormField>

          <FormField label="Tanggal lahir" error={errors.tanggal_lahir?.message}>
            <Controller
              name="tanggal_lahir"
              control={control}
              rules={{ required: 'Wajib dipilih' }}
              render={({ field }) => (
                <BirthDatePicker
                  value={field.value}
                  onChange={field.onChange}
                  hasError={Boolean(errors.tanggal_lahir)}
                />
              )}
            />
          </FormField>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="Jenis kelamin" error={errors.jenis_kelamin?.message}>
            <select
              {...register('jenis_kelamin', { required: 'Wajib dipilih' })}
              style={{ borderColor: errors.jenis_kelamin ? 'var(--color-error)' : undefined }}
            >
              <option value="">Pilih</option>
              {JENIS_KELAMIN.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </FormField>

          <FormField label="Agama" error={errors.agama?.message}>
            <select
              {...register('agama', { required: 'Wajib dipilih' })}
              style={{ borderColor: errors.agama ? 'var(--color-error)' : undefined }}
            >
              <option value="">Pilih</option>
              {AGAMA_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </FormField>
        </div>
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Alamat lengkap</h2>

        <FormField label="Alamat (jalan / dusun)" error={errors.alamat?.message}>
          <input
            {...register('alamat', { required: 'Alamat wajib diisi' })}
            placeholder="Nama jalan atau dusun"
            style={{ borderColor: errors.alamat ? 'var(--color-error)' : undefined }}
          />
        </FormField>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="RT" error={errors.rt?.message}>
            <input {...register('rt')} inputMode="numeric" placeholder="000" maxLength={3} style={{ fontVariantNumeric: 'tabular-nums' }} />
          </FormField>
          <FormField label="RW" error={errors.rw?.message}>
            <input {...register('rw')} inputMode="numeric" placeholder="000" maxLength={3} style={{ fontVariantNumeric: 'tabular-nums' }} />
          </FormField>
        </div>
        <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: -10, marginBottom: 16, lineHeight: 1.4 }}>
          Kosongkan RT atau RW jika tidak ada, sistem akan otomatis mengisi 000.
        </p>

        <FormField label="Kecamatan (Kab. Tanah Bumbu)" error={errors.kecamatan?.message}>
          <select
            {...register('kecamatan', {
              required: 'Kecamatan wajib dipilih',
              onChange: () => setValue('desa', '', { shouldValidate: false }),
            })}
            style={{ borderColor: errors.kecamatan ? 'var(--color-error)' : undefined }}
          >
            <option value="">Pilih kecamatan</option>
            {KECAMATAN_TANAH_BUMBU.map((kec) => (
              <option key={kec} value={kec}>{kec}</option>
            ))}
          </select>
        </FormField>

        <FormField label="Desa / kelurahan" error={errors.desa?.message}>
          <select
            {...register('desa', { required: 'Desa / kelurahan wajib dipilih' })}
            disabled={!selectedKecamatan}
            style={{
              borderColor: errors.desa ? 'var(--color-error)' : undefined,
              backgroundColor: !selectedKecamatan ? '#f8fafc' : undefined,
              color: !selectedKecamatan ? '#94a3b8' : undefined,
            }}
          >
            <option value="">
              {selectedKecamatan ? 'Pilih desa / kelurahan' : 'Pilih kecamatan terlebih dahulu'}
            </option>
            {desaOptions.map((desa) => (
              <option key={desa} value={desa}>{desa}</option>
            ))}
          </select>
        </FormField>
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Asal sekolah, nilai, dan kontak</h2>

        <FormField label="Nama SD / MI asal" error={errors.asal_sekolah?.message}>
          <input
            {...register('asal_sekolah', { required: 'Asal sekolah wajib diisi' })}
            placeholder="SD Negeri / MI"
            style={{ borderColor: errors.asal_sekolah ? 'var(--color-error)' : undefined }}
          />
        </FormField>

        <FormField label="Nilai rata-rata SKHU / SKL" error={errors.nilai_rata_skhu?.message}>
          <input
            {...register('nilai_rata_skhu', { validate: validateNilai })}
            type="text"
            inputMode="decimal"
            placeholder="Contoh: 85.5"
            style={{ borderColor: errors.nilai_rata_skhu ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
          />
        </FormField>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="Nilai TKA Matematika" error={errors.nilai_tka_mtk?.message}>
            <input
              {...register('nilai_tka_mtk', { validate: validateNilai })}
              type="text"
              inputMode="decimal"
              placeholder="0 – 100"
              style={{ borderColor: errors.nilai_tka_mtk ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
            />
          </FormField>

          <FormField label="Nilai TKA B. Indonesia" error={errors.nilai_tka_bindo?.message}>
            <input
              {...register('nilai_tka_bindo', { validate: validateNilai })}
              type="text"
              inputMode="decimal"
              placeholder="0 – 100"
              style={{ borderColor: errors.nilai_tka_bindo ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
            />
          </FormField>
        </div>

        <FormField label="No. HP yang bisa dihubungi" error={errors.no_hp?.message}>
          <input
            {...register('no_hp', {
              required: 'No. HP wajib diisi',
              pattern: { value: /^0\d{8,12}$/, message: 'Gunakan format 08xxxxxxxxx' },
            })}
            type="tel"
            inputMode="numeric"
            placeholder="08xxxxxxxxxx"
            style={{ borderColor: errors.no_hp ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
          />
        </FormField>
      </div>

      <button
        type="submit"
        style={{
          width: '100%',
          height: 48,
          background: '#1a56db',
          color: '#ffffff',
          borderRadius: 12,
          fontWeight: 600,
          fontSize: '0.9375rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          border: 'none',
          cursor: 'pointer',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
        }}
      >
        Lanjut ke Kondisi Keluarga
        <ChevronRight size={18} strokeWidth={1.75} />
      </button>
    </form>
  )
}
