import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { DocumentTypeConfig, JalurPendaftaran } from '@/types'

export const ALL_JALUR: JalurPendaftaran[] = ['domisili', 'prestasi', 'afirmasi', 'mutasi']

export const DEFAULT_DOCUMENT_TYPES: DocumentTypeConfig[] = [
  { id: 'def-1', code: 'pas_foto',            label: 'Pas Foto',             hint: '3x4 cm, latar merah/biru, format JPG/PNG',        is_required: true,  is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 1 },
  { id: 'def-2', code: 'kk',                  label: 'Kartu Keluarga (KK)',  hint: 'Scan/foto jelas seluruh bagian',                  is_required: true,  is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 2 },
  { id: 'def-3', code: 'akta_kelahiran',      label: 'Akta Kelahiran',       hint: 'Scan/foto jelas',                                 is_required: true,  is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 3 },
  { id: 'def-4', code: 'skl_ijazah',          label: 'Ijazah / SKL SD/MI',   hint: 'Scan halaman depan & belakang',                   is_required: true,  is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 4 },
  { id: 'def-5', code: 'rapor',               label: 'Rapor Kelas 4, 5, 6',  hint: 'Halaman nilai semester ganjil & genap',           is_required: true,  is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 5 },
  { id: 'def-6', code: 'sertifikat_prestasi', label: 'Sertifikat Prestasi',  hint: 'Piagam/sertifikat kejuaraan jalur prestasi',      is_required: false, is_active: true, jalur_allowed: ['prestasi'],                                     sort_order: 6 },
  { id: 'def-7', code: 'dokumen_jalur',       label: 'Dokumen Jalur Khusus', hint: 'KIP/PKH/SKTM atau surat tugas pindah orang tua',  is_required: false, is_active: true, jalur_allowed: ['afirmasi', 'mutasi'],                           sort_order: 7 },
  { id: 'def-8', code: 'ktp_ayah',            label: 'KTP Ayah',             hint: 'Jika ayah masih hidup',                           is_required: false, is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 8 },
  { id: 'def-9', code: 'ktp_ibu',             label: 'KTP Ibu',              hint: 'Jika ibu masih hidup',                            is_required: false, is_active: true, jalur_allowed: ['domisili', 'prestasi', 'afirmasi', 'mutasi'], sort_order: 9 },
]

/** Ubah nama dokumen menjadi slug bersih untuk kolom `code` dan nama file Google Drive */
export function slugifyDocCode(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
  return base || `dokumen_${Date.now()}`
}

/** Ambil label manusiawi untuk kode dokumen */
export function getDocLabel(code: string, list?: DocumentTypeConfig[]): string {
  const found = list?.find((d) => d.code === code) ?? DEFAULT_DOCUMENT_TYPES.find((d) => d.code === code)
  if (found) return found.label
  return code
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

interface UseDocumentTypesOptions {
  onlyActive?: boolean
  jalur?: JalurPendaftaran
}

export function useDocumentTypes(options: UseDocumentTypesOptions = {}) {
  const { onlyActive = false, jalur } = options
  const [allTypes, setAllTypes] = useState<DocumentTypeConfig[]>(DEFAULT_DOCUMENT_TYPES)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchTypes = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    try {
      const { data, error: err } = await supabase
        .from('document_types')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })

      if (err) throw err

      if (data && data.length > 0) {
        setAllTypes(
          (data as DocumentTypeConfig[]).map((d) => ({
            ...d,
            jalur_allowed: Array.isArray(d.jalur_allowed) ? d.jalur_allowed : ALL_JALUR,
          }))
        )
      } else {
        setAllTypes([])
      }
      setError(null)
    } catch (e: unknown) {
      // Fallback aman ke daftar bawaan jika tabel document_types belum dibuat di Supabase
      setError(e instanceof Error ? e.message : 'Gagal memuat jenis dokumen')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTypes()
  }, [fetchTypes])

  const types = useMemo(() => {
    return allTypes.filter((d) => {
      if (onlyActive && !d.is_active) return false
      if (jalur && !d.jalur_allowed.includes(jalur)) return false
      return true
    })
  }, [allTypes, onlyActive, jalur])

  const addType = useCallback(
    async (payload: {
      label: string
      hint: string
      is_required: boolean
      jalur_allowed: JalurPendaftaran[]
    }) => {
      const cleanLabel = payload.label.trim()
      if (!cleanLabel) return { error: 'Nama dokumen wajib diisi' }

      let code = slugifyDocCode(cleanLabel)
      if (allTypes.some((t) => t.code === code)) {
        code = `${code}_${Math.floor(Math.random() * 900 + 100)}`
      }

      const maxSort = allTypes.reduce((m, t) => Math.max(m, t.sort_order ?? 0), 0)

      const { error: err } = await supabase.from('document_types').insert({
        code,
        label: cleanLabel,
        hint: payload.hint.trim(),
        is_required: payload.is_required,
        is_active: true,
        jalur_allowed: payload.jalur_allowed,
        sort_order: maxSort + 1,
      })

      if (!err) await fetchTypes()
      return { error: err?.message ?? null }
    },
    [allTypes, fetchTypes]
  )

  const updateType = useCallback(
    async (id: string, patch: Partial<Pick<DocumentTypeConfig, 'label' | 'hint' | 'is_required' | 'is_active' | 'jalur_allowed' | 'sort_order'>>) => {
      // Optimistic update agar toggle terasa instan
      setAllTypes((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))

      const { error: err } = await supabase
        .from('document_types')
        .update(patch)
        .eq('id', id)

      if (err) {
        await fetchTypes()
        return { error: err.message }
      }
      return { error: null }
    },
    [fetchTypes]
  )

  const toggleJalur = useCallback(
    async (doc: DocumentTypeConfig, targetJalur: JalurPendaftaran) => {
      const has = doc.jalur_allowed.includes(targetJalur)
      const next = has
        ? doc.jalur_allowed.filter((j) => j !== targetJalur)
        : [...doc.jalur_allowed, targetJalur]
      return updateType(doc.id, { jalur_allowed: next })
    },
    [updateType]
  )

  const deleteType = useCallback(
    async (id: string) => {
      const { error: err } = await supabase
        .from('document_types')
        .delete()
        .eq('id', id)

      if (!err) {
        setAllTypes((prev) => prev.filter((t) => t.id !== id))
      }
      return { error: err?.message ?? null }
    },
    []
  )

  return {
    types,
    allTypes,
    loading,
    error,
    refresh: fetchTypes,
    addType,
    updateType,
    toggleJalur,
    deleteType,
  }
}
