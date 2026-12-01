import { useEffect } from 'react'
import { useForm, type UseFormRegister, type UseFormWatch, type UseFormSetValue, type FieldErrors } from 'react-hook-form'
import { useWizardStore } from '@/store'
import type { DataOrangTua } from '@/types'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import FormField from './FormField'

interface Props { onNext: () => void; onBack: () => void }

const PENDIDIKAN = ['Tidak Sekolah', 'SD/MI', 'SMP/MTs', 'SMA/SMK/MA', 'D1/D2/D3', 'S1/D4', 'S2', 'S3']
const PEKERJAAN = ['Tidak Bekerja', 'Petani', 'Nelayan', 'Buruh', 'Wiraswasta', 'PNS/TNI/Polri', 'Karyawan Swasta', 'Lainnya']
const PENGHASILAN = ['< Rp 500.000', 'Rp 500.000 – 1.000.000', 'Rp 1.000.000 – 2.000.000', 'Rp 2.000.000 – 5.000.000', '> Rp 5.000.000']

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

interface ParentFormValues extends DataOrangTua {
  ayah?: DataOrangTua['ayah'] & { pekerjaan_lainnya?: string }
  ibu?: DataOrangTua['ibu'] & { pekerjaan_lainnya?: string }
}

function hydrateParent(parent?: DataOrangTua['ayah']) {
  if (!parent) return undefined
  const isCustomJob = Boolean(parent.pekerjaan) && !PEKERJAAN.includes(parent.pekerjaan)
  return {
    ...parent,
    pekerjaan: isCustomJob ? 'Lainnya' : parent.pekerjaan,
    pekerjaan_lainnya: isCustomJob ? parent.pekerjaan : '',
  }
}

function OrangTuaSection({
  prefix,
  title,
  register,
  watch,
  setValue,
  errors,
}: {
  prefix: 'ayah' | 'ibu'
  title: string
  register: UseFormRegister<ParentFormValues>
  watch: UseFormWatch<ParentFormValues>
  setValue: UseFormSetValue<ParentFormValues>
  errors: FieldErrors<ParentFormValues>
}) {
  const pekerjaan = watch(`${prefix}.pekerjaan`)
  const isTidakBekerja = pekerjaan === 'Tidak Bekerja'
  const isLainnya = pekerjaan === 'Lainnya'
  const sectionErrors = errors[prefix]

  useEffect(() => {
    if (isTidakBekerja) {
      setValue(`${prefix}.penghasilan`, 'Tidak Berpenghasilan', { shouldValidate: false })
    } else if (watch(`${prefix}.penghasilan`) === 'Tidak Berpenghasilan') {
      setValue(`${prefix}.penghasilan`, '', { shouldValidate: false })
    }
  }, [isTidakBekerja, prefix, setValue, watch])

  return (
    <div>
      <h2 style={sectionTitleStyle}>{title}</h2>

      <FormField label="Nama lengkap" error={sectionErrors?.nama?.message}>
        <input {...register(`${prefix}.nama`, { required: 'Wajib diisi' })} placeholder={`Nama ${title.toLowerCase()}`} />
      </FormField>

      <FormField label="NIK" error={sectionErrors?.nik?.message}>
        <input
          {...register(`${prefix}.nik`, {
            required: 'Wajib diisi',
            pattern: { value: /^\d{16}$/, message: 'NIK harus 16 digit' },
          })}
          inputMode="numeric"
          placeholder="16 digit"
          maxLength={16}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        />
      </FormField>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <FormField label="Pendidikan" error={sectionErrors?.pendidikan?.message}>
          <select {...register(`${prefix}.pendidikan`, { required: 'Wajib dipilih' })}>
            <option value="">Pilih</option>
            {PENDIDIKAN.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </FormField>

        <FormField label="Pekerjaan" error={sectionErrors?.pekerjaan?.message}>
          <select {...register(`${prefix}.pekerjaan`, { required: 'Wajib dipilih' })}>
            <option value="">Pilih</option>
            {PEKERJAAN.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </FormField>
      </div>

      {isLainnya && (
        <FormField label="Tuliskan pekerjaan" error={sectionErrors?.pekerjaan_lainnya?.message}>
          <input
            {...register(`${prefix}.pekerjaan_lainnya`, {
              validate: (v) => (!isLainnya || Boolean(v?.trim()) ? true : 'Tuliskan pekerjaan orang tua'),
            })}
            placeholder="Contoh: Ibu Rumah Tangga, Sopir, Penjahit"
          />
        </FormField>
      )}

      {!isTidakBekerja && (
        <FormField label="Penghasilan per bulan" error={sectionErrors?.penghasilan?.message}>
          <select
            {...register(`${prefix}.penghasilan`, {
              validate: (v) => (isTidakBekerja || Boolean(v) ? true : 'Wajib dipilih'),
            })}
          >
            <option value="">Pilih</option>
            {PENGHASILAN.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </FormField>
      )}

      <FormField label="No. HP (opsional)" error={sectionErrors?.no_hp?.message} required={false}>
        <input {...register(`${prefix}.no_hp`)} type="tel" inputMode="numeric" placeholder="08xxxxxxxxxx" style={{ fontVariantNumeric: 'tabular-nums' }} />
      </FormField>
    </div>
  )
}

export default function StepDataOrangTua({ onNext, onBack }: Props) {
  const { registration, updateRegistration, markStepComplete } = useWizardStore()
  const kondisi = registration.kondisi_keluarga
  const memilikiWali = kondisi?.memiliki_wali ?? false

  const showAyah = kondisi?.status_ayah === 'hidup'
  const showIbu = kondisi?.status_ibu === 'hidup'

  const { register, watch, setValue, handleSubmit, formState: { errors } } = useForm<ParentFormValues>({
    defaultValues: {
      ayah: hydrateParent(registration.data_orang_tua?.ayah),
      ibu: hydrateParent(registration.data_orang_tua?.ibu),
      wali: registration.data_orang_tua?.wali,
    },
  })

  function onSubmit(raw: ParentFormValues) {
    const cleaned: DataOrangTua = {}

    if (showAyah && raw.ayah) {
      const job = raw.ayah.pekerjaan === 'Lainnya'
        ? (raw.ayah.pekerjaan_lainnya?.trim() || 'Lainnya')
        : raw.ayah.pekerjaan
      cleaned.ayah = {
        nama: raw.ayah.nama,
        nik: raw.ayah.nik,
        pendidikan: raw.ayah.pendidikan,
        pekerjaan: job,
        penghasilan: raw.ayah.pekerjaan === 'Tidak Bekerja' ? 'Tidak Berpenghasilan' : raw.ayah.penghasilan,
        no_hp: raw.ayah.no_hp,
      }
    }

    if (showIbu && raw.ibu) {
      const job = raw.ibu.pekerjaan === 'Lainnya'
        ? (raw.ibu.pekerjaan_lainnya?.trim() || 'Lainnya')
        : raw.ibu.pekerjaan
      cleaned.ibu = {
        nama: raw.ibu.nama,
        nik: raw.ibu.nik,
        pendidikan: raw.ibu.pendidikan,
        pekerjaan: job,
        penghasilan: raw.ibu.pekerjaan === 'Tidak Bekerja' ? 'Tidak Berpenghasilan' : raw.ibu.penghasilan,
        no_hp: raw.ibu.no_hp,
      }
    }

    if (memilikiWali && raw.wali) {
      cleaned.wali = raw.wali
    }

    updateRegistration({ data_orang_tua: cleaned })
    markStepComplete('data_orang_tua')
    onNext()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      {showAyah && (
        <div style={cardStyle}>
          <OrangTuaSection
            prefix="ayah"
            title="Data ayah kandung"
            register={register}
            watch={watch}
            setValue={setValue}
            errors={errors}
          />
        </div>
      )}

      {showIbu && (
        <div style={cardStyle}>
          <OrangTuaSection
            prefix="ibu"
            title="Data ibu kandung"
            register={register}
            watch={watch}
            setValue={setValue}
            errors={errors}
          />
        </div>
      )}

      {memilikiWali && (
        <div style={cardStyle}>
          <h2 style={sectionTitleStyle}>Data wali</h2>
          <FormField label="Nama wali" error={errors.wali?.nama?.message}>
            <input {...register('wali.nama', { required: 'Wajib diisi' })} placeholder="Nama lengkap wali" />
          </FormField>
          <FormField label="Hubungan dengan peserta" error={errors.wali?.hubungan?.message}>
            <input {...register('wali.hubungan', { required: 'Wajib diisi' })} placeholder="Paman, bibi, kakek, dan lainnya" />
          </FormField>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <FormField label="NIK wali" error={errors.wali?.nik?.message}>
              <input
                {...register('wali.nik', { required: 'Wajib diisi', pattern: { value: /^\d{16}$/, message: 'NIK harus 16 digit' } })}
                inputMode="numeric"
                placeholder="16 digit"
                maxLength={16}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              />
            </FormField>
            <FormField label="No. HP wali" error={errors.wali?.no_hp?.message}>
              <input {...register('wali.no_hp', { required: 'Wajib diisi' })} type="tel" inputMode="numeric" placeholder="08xxxxxxxxxx" style={{ fontVariantNumeric: 'tabular-nums' }} />
            </FormField>
          </div>
        </div>
      )}

      {!showAyah && !showIbu && !memilikiWali && (
        <div style={{ ...cardStyle, textAlign: 'center', padding: 28 }}>
          <p style={{ color: '#475569', fontSize: '0.875rem', lineHeight: 1.5 }}>
            Tidak ada data orang tua yang perlu diisi berdasarkan kondisi keluarga yang dipilih.
          </p>
        </div>
      )}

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
          type="submit"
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
    </form>
  )
}
