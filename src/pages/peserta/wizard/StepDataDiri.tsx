import { useForm } from 'react-hook-form'
import { useWizardStore } from '@/store'
import type { DataDiri } from '@/types'
import { ChevronRight } from 'lucide-react'
import FormField from './FormField'

interface Props { onNext: () => void; onBack: () => void }

const AGAMA_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']
const JENIS_KELAMIN = [{ value: 'L', label: 'Laki-laki' }, { value: 'P', label: 'Perempuan' }]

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

  const { register, handleSubmit, formState: { errors } } = useForm<DataDiri>({
    defaultValues: registration.data_diri ?? {},
  })

  function onSubmit(data: DataDiri) {
    updateRegistration({ data_diri: data })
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

        <FormField label="No. Kartu Keluarga" error={errors.no_kk?.message}>
          <input
            {...register('no_kk', {
              required: 'No. KK wajib diisi',
              pattern: { value: /^\d{16}$/, message: 'No. KK harus 16 digit' },
            })}
            inputMode="numeric"
            placeholder="16 digit"
            maxLength={16}
            style={{ borderColor: errors.no_kk ? 'var(--color-error)' : undefined, fontVariantNumeric: 'tabular-nums' }}
          />
        </FormField>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="Tempat lahir" error={errors.tempat_lahir?.message}>
            <input
              {...register('tempat_lahir', { required: 'Wajib diisi' })}
              placeholder="Kota atau kabupaten"
              style={{ borderColor: errors.tempat_lahir ? 'var(--color-error)' : undefined }}
            />
          </FormField>

          <FormField label="Tanggal lahir" error={errors.tanggal_lahir?.message}>
            <input
              {...register('tanggal_lahir', { required: 'Wajib diisi' })}
              type="date"
              style={{ borderColor: errors.tanggal_lahir ? 'var(--color-error)' : undefined }}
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
            <input {...register('rt', { required: 'Wajib diisi' })} inputMode="numeric" placeholder="001" maxLength={3} style={{ borderColor: errors.rt ? 'var(--color-error)' : undefined }} />
          </FormField>
          <FormField label="RW" error={errors.rw?.message}>
            <input {...register('rw', { required: 'Wajib diisi' })} inputMode="numeric" placeholder="001" maxLength={3} style={{ borderColor: errors.rw ? 'var(--color-error)' : undefined }} />
          </FormField>
        </div>

        <FormField label="Desa / kelurahan" error={errors.desa?.message}>
          <input {...register('desa', { required: 'Wajib diisi' })} placeholder="Nama desa atau kelurahan" style={{ borderColor: errors.desa ? 'var(--color-error)' : undefined }} />
        </FormField>

        <FormField label="Kecamatan" error={errors.kecamatan?.message}>
          <input {...register('kecamatan', { required: 'Wajib diisi' })} placeholder="Nama kecamatan" style={{ borderColor: errors.kecamatan ? 'var(--color-error)' : undefined }} />
        </FormField>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField label="Kabupaten" error={errors.kabupaten?.message}>
            <input {...register('kabupaten', { required: 'Wajib diisi' })} placeholder="Kabupaten" style={{ borderColor: errors.kabupaten ? 'var(--color-error)' : undefined }} />
          </FormField>
          <FormField label="Provinsi" error={errors.provinsi?.message}>
            <input {...register('provinsi', { required: 'Wajib diisi' })} placeholder="Provinsi" style={{ borderColor: errors.provinsi ? 'var(--color-error)' : undefined }} />
          </FormField>
        </div>
      </div>

      <div style={cardStyle}>
        <h2 style={sectionTitleStyle}>Asal sekolah dan kontak</h2>

        <FormField label="Nama SD / MI asal" error={errors.asal_sekolah?.message}>
          <input
            {...register('asal_sekolah', { required: 'Asal sekolah wajib diisi' })}
            placeholder="SD Negeri / MI"
            style={{ borderColor: errors.asal_sekolah ? 'var(--color-error)' : undefined }}
          />
        </FormField>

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
