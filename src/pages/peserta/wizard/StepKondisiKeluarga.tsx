import { useForm } from 'react-hook-form'
import { useWizardStore } from '@/store'
import type { KondisiKeluarga } from '@/types'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import FormField from './FormField'

interface Props { onNext: () => void; onBack: () => void }

const STATUS_ORTU = [
  { value: 'hidup', label: 'Masih hidup' },
  { value: 'meninggal', label: 'Meninggal dunia' },
  { value: 'tidak_diketahui', label: 'Tidak diketahui' },
]

const TINGGAL_BERSAMA = [
  { value: 'ayah_ibu', label: 'Ayah dan ibu' },
  { value: 'ayah', label: 'Ayah saja' },
  { value: 'ibu', label: 'Ibu saja' },
  { value: 'wali', label: 'Wali' },
  { value: 'keluarga_lain', label: 'Keluarga lain' },
]

export default function StepKondisiKeluarga({ onNext, onBack }: Props) {
  const { registration, updateRegistration, markStepComplete } = useWizardStore()

  const { register, handleSubmit, setValue, formState: { errors } } = useForm<KondisiKeluarga>({
    defaultValues: registration.kondisi_keluarga ?? { memiliki_wali: false },
  })

  function onSubmit(data: KondisiKeluarga) {
    updateRegistration({ kondisi_keluarga: data })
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
            style={{ borderColor: errors.tinggal_bersama ? 'var(--color-error)' : undefined }}
          >
            <option value="">Pilih</option>
            {TINGGAL_BERSAMA.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </FormField>

        <div style={{ paddingTop: 4 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              cursor: 'pointer',
              padding: '12px 14px',
              borderRadius: 12,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <input
              type="checkbox"
              {...register('memiliki_wali')}
              style={{ width: 18, height: 18, accentColor: '#1a56db', cursor: 'pointer', flexShrink: 0 }}
            />
            <span style={{ fontSize: '0.875rem', color: '#0f172a', fontWeight: 500, lineHeight: 1.4 }}>
              Peserta memiliki wali (selain orang tua kandung)
            </span>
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
