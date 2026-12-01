import { supabase, isSupabaseConfigured } from './supabase'

const FALLBACK_LOCAL_PIN = (import.meta.env.VITE_ADMIN_PIN as string | undefined)?.trim() || '123456'

/**
 * Verifikasi PIN Admin.
 * - Jika Supabase sudah dikonfigurasi: verifikasi server-side lewat RPC verify_admin_pin.
 * - Jika Supabase belum diisi (preview lokal): pakai VITE_ADMIN_PIN atau default '123456'.
 */
export async function verifyAdminPin(pin: string): Promise<{ ok: boolean; error?: string }> {
  const clean = pin.trim()
  if (!clean) {
    return { ok: false, error: 'PIN tidak boleh kosong' }
  }

  if (!isSupabaseConfigured) {
    if (clean === FALLBACK_LOCAL_PIN) return { ok: true }
    return { ok: false, error: 'PIN salah (mode lokal — cek VITE_ADMIN_PIN)' }
  }

  const { data, error } = await supabase.rpc('verify_admin_pin', { pin_input: clean })
  if (error) {
    return { ok: false, error: 'Gagal memverifikasi PIN: ' + error.message }
  }

  if (data === true) {
    return { ok: true }
  }

  return { ok: false, error: 'PIN admin salah. Silakan coba lagi.' }
}

/**
 * Ganti PIN Admin di Supabase lewat RPC change_admin_pin.
 */
export async function changeAdminPin(
  oldPin: string,
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'Supabase belum dikonfigurasi di .env.local' }
  }

  const { data, error } = await supabase.rpc('change_admin_pin', {
    old_pin: oldPin.trim(),
    new_pin: newPin.trim(),
  })

  if (error) {
    return { ok: false, error: error.message }
  }

  const result = data as { success?: boolean; error?: string } | null
  if (!result?.success) {
    return { ok: false, error: result?.error ?? 'Gagal mengubah PIN' }
  }

  return { ok: true }
}

/** Format tampilan nomor HP: 628xxx -> 08xxx */
export function localizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('62')) return '0' + digits.slice(2)
  if (digits.startsWith('0')) return digits
  return digits ? '0' + digits : ''
}
