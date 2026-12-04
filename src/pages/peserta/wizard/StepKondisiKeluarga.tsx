import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useWizardStore } from '@/store'
import type { KondisiKeluarga, TinggalBersama } from '@/types'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import FormField from './FormField'

interface Props { onNext: () => void; onBack: () => void }

const STATUS_ORTU = [
  { value: 'hidup', label: 'Masih hidup' },
  { value: 'meninggal', label: 'Meninggal dunia' },
  { value: 'tidak_diketahui', label: 'Tidak diketahui' },
]

export default function StepKondisiKeluarga({ onNext, onBack }: Props) {
  const { registration, updateRegistration, markStepComplete } = useWizardStore()

  const saved = registration.kondisi_keluarga
  const normalizedTinggal: TinggalBersama | undefined =
    saved?.tinggal_bersama === 'keluarga_lain' ? 'wali' : saved?.tinggal_bersama

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<KondisiKeluarga>({
    defaultValues: {
      status_ayah: saved?.status_ayah,
      status_ibu: saved?.status_ibu,
      tinggal_bersama: normalizedTinggal,
      memiliki_wali: saved?.memiliki_wali ?? false,
    },
  })

  const statusAyah = watch('status_ayah')
  const statusIbu = watch('status_ibu')
  const tinggalBersama = watch('tinggal_bersama')
  const memilikiWali = watch('memiliki_wali')

  const bothStatusSelected = Boolean(statusAyah) && Boolean(statusIbu)
  const ayahHidup = statusAyah === 'hidup'
  const ibuHidup = statusIbu === 'hidup'

  // Opsi tinggal bersama menyesuaikan status ayah & ibu yang masih hidup
  const tinggalOptions = useMemo(() => {
    const opts: { value: TinggalBersama; label: string }[] = []
    if (ayahHidup && ibuHidup) {
      opts.push({ value: 'ayah_ibu', label: 'Ayah dan ibu' })
    }
    if (ayahHidup) {
      opts.push({ value: 'ayah', label: 'Ayah saja' })
    }
    if (ibuHidup) {
      opts.push({ value: 'ibu', label: 'Ibu saja' })
    }
    opts.push({ value: 'wali', label: 'Wali / keluarga lain' })
    return opts
  }, [ayahHidup, ibuHidup])

  // Reset pilihan tinggal_bersama jika tidak lagi sesuai dengan status ayah/ibu,
  // atau pilih otomatis "wali" bila kedua orang tua tidak hidup / tidak diketahui.
  useEffect(() => {
    if (!bothStatusSelected) return
    const validValues = tinggalOptions.map((o) => o.value)

    if (!ayahHidup && !ibuHidup) {
      if (tinggalBersama !== 'wali') {
        setValue('tinggal_bersama', 'wali', { shouldValidate: false })
      }
      if (!memilikiWali) {
        setValue('memiliki_wali', true, { shouldValidate: false })
      }
      return
    }

    if (tinggalBersama && !validValues.includes(tinggalBersama)) {
      setValue('tinggal_bersama', '' as TinggalBersama, { shouldValidate: false })
    }
  }, [bothStatusSelected, ayahHidup, ibuHidup, tinggalBersama, memilikiWali, tinggalOptions, setValue])

  function onSubmit(data: KondisiKeluarga) {
    updateRegistration({
      kondisi_keluarga: {
        ...data,
        memiliki_wali: data.tinggal_bersama === 'wali' ? true : Boolean(data.memiliki_wali),
      },
    })
    markStepComplete('kondisi_keluarga')
    onNext()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: 20,
          marginBottom: 16,
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        }}
      >
        <h2
          style={{
            fontSize: '0.9375rem',
            fontWeight: 600,
            color: '#0f172a',
            marginBottom: 16,
            paddingBottom: 12,
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          Kondisi orang tua
        </h2>

        <FormField label="Status ayah" error={errors.status_ayah?.message}>
          <select
            {...register('status_ayah', { required: 'Wajib dipilih' })}
            style={{ borderColor: errors.status_ayah ? 'var(--color-error)' : undefined }}
          >
            <option value="">Pilih status</option>
            {STATUS_ORTU.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </FormField>

        <FormField label="Status ibu" error={errors.status_ibu?.message}>
          <select
            {...register('status_ibu', { required: 'Wajib dipilih' })}
            style={{ borderColor: errors.status_ibu ? 'var(--color-error)' : undefined }}
          >
            <option value="">Pilih status</option>
            {STATUS_ORTU.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </FormField>

        <FormField label="Peserta tinggal bersama" error={errors.tinggal_bersama?.message}>
          <select
            {...register('tinggal_bersama', {
              required: 'Wajib dipilih',
              onChange: (e) => {
                if (e.target.value === 'wali') {
                  setValue('memiliki_wali', true, { shouldValidate: false })
                }
              },
            })}
            disabled={!bothStatusSelected}
            style={{
              borderColor: errors.tinggal_bersama ? 'var(--color-error)' : undefined,
              backgroundColor: !bothStatusSelected ? '#f8fafc' : undefined,
              color: !bothStatusSelected ? '#94a3b8' : undefined,
            }}
          >
            <option value="">
              {bothStatusSelected ? 'Pilih tempat tinggal peserta' : 'Pilih status ayah & ibu terlebih dahulu'}
            </option>
            {tinggalOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </FormField>

        <div style={{ paddingTop: 4 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              cursor: 'pointer',
              padding: '12px 14px',
              borderRadius: 12,
              background: memilikiWali ? '#eff6ff' : '#f8fafc',
              border: `1px solid ${memilikiWali ? '#bfdbfe' : '#e2e8f0'}`,
              transition: 'background 0.15s, border-color 0.15s',
            }}
          >
            <input
              type="checkbox"
              {...register('memiliki_wali')}
              style={{ width: 18, height: 18, marginTop: 2, accentColor: '#1a56db', cursor: 'pointer', flexShrink: 0 }}
            />
            <div>
              <span style={{ display: 'block', fontSize: '0.875rem', color: '#0f172a', fontWeight: 600, lineHeight: 1.4 }}>
                Peserta memiliki wali (selain orang tua kandung)
              </span>
              <span style={{ display: 'block', fontSize: '0.75rem', color: '#475569', lineHeight: 1.5, marginTop: 4 }}>
                Centang hanya jika peserta diurus atau ditanggung oleh wali/keluarga lain (seperti kakek, nenek, paman, bibi, atau kakak). Jika diurus langsung oleh orang tua kandung, biarkan tidak dicentang.
              </span>
            </div>
          </label>
        </div>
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
