// ============================================================
// Vercel Serverless Function — Pengiriman WhatsApp via Fonnte
// Token rahasia disimpan di Vercel Environment Variable: FONNTE_TOKEN
// ============================================================

interface VercelReq {
  method?: string
  body?: unknown
}

interface VercelRes {
  status: (code: number) => VercelRes
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

function normalizeIndoPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('62')) return digits
  if (digits.startsWith('0')) return '62' + digits.slice(1)
  if (digits.startsWith('8')) return '62' + digits
  return digits
}

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Metode tidak diizinkan. Gunakan POST.' })
  }

  const token = process.env.FONNTE_TOKEN?.trim()
  if (!token) {
    return res.status(503).json({
      ok: false,
      error: 'FONNTE_TOKEN belum dikonfigurasi di Vercel Environment Variables.',
    })
  }

  let parsedBody: { phone?: string; message?: string } = {}
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as { phone?: string; message?: string }
    } catch {
      return res.status(400).json({ ok: false, error: 'Format body JSON tidak valid.' })
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as { phone?: string; message?: string }
  }

  const target = normalizeIndoPhone(String(parsedBody.phone ?? ''))
  const message = String(parsedBody.message ?? '').trim()

  if (target.length < 10 || target.length > 15) {
    return res.status(400).json({ ok: false, error: 'Nomor WhatsApp tujuan tidak valid.' })
  }
  if (!message) {
    return res.status(400).json({ ok: false, error: 'Isi pesan WhatsApp tidak boleh kosong.' })
  }

  try {
    const formData = new URLSearchParams()
    formData.set('target', target)
    formData.set('message', message)
    formData.set('countryCode', '62')

    const upstream = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
    })

    const data = (await upstream.json().catch(() => null)) as {
      status?: boolean
      detail?: string
      reason?: string
    } | null

    if (!upstream.ok || !data?.status) {
      return res.status(502).json({
        ok: false,
        error: data?.reason || data?.detail || `Fonnte menolak permintaan (HTTP ${upstream.status}).`,
      })
    }

    return res.status(200).json({
      ok: true,
      detail: data.detail || 'Pesan WhatsApp berhasil dikirim.',
    })
  } catch (err: unknown) {
    return res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server Fonnte.',
    })
  }
}
