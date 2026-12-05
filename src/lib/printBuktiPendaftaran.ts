import { extractQueueNumberFromReg } from '@/lib/queueSync'
import type { DocumentTypeConfig, Registration } from '@/types'

function escapeHtml(value?: string | number | null): string {
  return String(value ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDateId(raw?: string | null): string {
  if (!raw) return '—'
  const datePart = raw.slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
}

const JALUR_LABELS: Record<string, string> = {
  domisili: 'Jalur Domisili',
  prestasi: 'Jalur Prestasi',
  afirmasi: 'Jalur Afirmasi',
  mutasi: 'Jalur Mutasi',
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Menunggu Verifikasi',
  verified: 'Terverifikasi',
  rejected: 'Ditolak',
}

/**
 * Membuka jendela cetak resmi Bukti Pendaftaran SPMB SMPN 2 Kusan Hilir.
 * Dirancang ringkas untuk kertas A4/A5, tanpa ketergantungan library eksternal.
 */
export function printBuktiPendaftaran(
  reg: Registration,
  allDocTypes: DocumentTypeConfig[]
): { ok: boolean; error?: string } {
  const printWindow = window.open('', '_blank', 'width=820,height=920')
  if (!printWindow) {
    return {
      ok: false,
      error: 'Pop-up cetak diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.',
    }
  }

  const dd = reg.data_diri
  const ortu = reg.data_orang_tua
  const jd = reg.jalur_data
  const regNumber = reg.registration_number ?? '—'
  const queueNo = reg.registration_number ? extractQueueNumberFromReg(reg.registration_number) : '—'
  const logoUrl = `${window.location.origin}/logo.png`
  const todayStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  const alamatParts = [
    dd?.alamat,
    dd?.rt || dd?.rw ? `RT ${dd?.rt || '000'} / RW ${dd?.rw || '000'}` : null,
    dd?.desa ? `Desa/Kel. ${dd.desa}` : null,
    dd?.kecamatan ? `Kec. ${dd.kecamatan}` : null,
    'Kab. Tanah Bumbu',
  ].filter(Boolean)

  const docLabelMap = new Map(allDocTypes.map((t) => [t.code, t.label]))
  const uploadedDocs = reg.dokumen ?? []
  const jalurKey = jd?.jalur
  const relevantTypes = allDocTypes.filter(
    (t) => t.is_active && (!jalurKey || t.jalur_allowed.includes(jalurKey))
  )

  const docRowsHtml =
    relevantTypes.length > 0
      ? relevantTypes
          .map((dt) => {
            const exists = uploadedDocs.some((d) => d.type === dt.code)
            return `<tr>
              <td>${escapeHtml(dt.label)} ${dt.is_required ? '<span class="req">(Wajib)</span>' : '<span class="opt">(Opsional)</span>'}</td>
              <td style="width:120px;text-align:center;font-weight:600;color:${exists ? '#15803d' : '#64748b'};">
                ${exists ? 'Ada / Terunggah' : 'Belum diunggah'}
              </td>
            </tr>`
          })
          .join('')
      : uploadedDocs.length > 0
        ? uploadedDocs
            .map(
              (d) => `<tr>
                <td>${escapeHtml(docLabelMap.get(d.type) ?? d.type)}</td>
                <td style="width:120px;text-align:center;font-weight:600;color:#15803d;">Ada / Terunggah</td>
              </tr>`
            )
            .join('')
        : `<tr><td colspan="2" style="color:#64748b;text-align:center;">Berkas fisik diserahkan saat verifikasi / daftar ulang</td></tr>`

  let jalurDetailHtml = ''
  if (jd?.jalur === 'domisili') {
    jalurDetailHtml = `<tr><th>Jarak ke Sekolah</th><td>${escapeHtml(jd.jarak_rumah_ke_sekolah)}</td></tr>`
  } else if (jd?.jalur === 'prestasi') {
    jalurDetailHtml = `
      <tr><th>Prestasi</th><td>${escapeHtml(jd.jenis_prestasi)} (${escapeHtml(jd.peringkat_prestasi)})</td></tr>
      <tr><th>Tingkat</th><td>${escapeHtml(jd.tingkat_prestasi)}</td></tr>`
  } else if (jd?.jalur === 'afirmasi') {
    jalurDetailHtml = `
      <tr><th>Jenis Bantuan</th><td>${escapeHtml(jd.jenis_afirmasi)}</td></tr>
      ${jd.no_pkh ? `<tr><th>No. KIP / PKH / SKTM</th><td>${escapeHtml(jd.no_pkh)}</td></tr>` : ''}`
  } else if (jd?.jalur === 'mutasi') {
    jalurDetailHtml = `
      <tr><th>Alasan Mutasi</th><td>${escapeHtml(jd.alasan_mutasi)}</td></tr>
      <tr><th>Daerah Asal</th><td>${escapeHtml(jd.asal_daerah)}</td></tr>`
  }

  const ortuSummary = [
    ortu?.ayah?.nama ? `Ayah: ${ortu.ayah.nama} (${ortu.ayah.pekerjaan || '—'})` : null,
    ortu?.ibu?.nama ? `Ibu: ${ortu.ibu.nama} (${ortu.ibu.pekerjaan || '—'})` : null,
    ortu?.wali?.nama ? `Wali: ${ortu.wali.nama} (${ortu.wali.hubungan || '—'})` : null,
  ]
    .filter(Boolean)
    .join('<br/>')

  const nilaiParts = [
    dd?.nilai_rata_skhu ? `Rata-rata SKHU: <strong>${escapeHtml(dd.nilai_rata_skhu)}</strong>` : null,
    dd?.nilai_tka_mtk ? `TKA MTK: <strong>${escapeHtml(dd.nilai_tka_mtk)}</strong>` : null,
    dd?.nilai_tka_bindo ? `TKA B. Indo: <strong>${escapeHtml(dd.nilai_tka_bindo)}</strong>` : null,
  ].filter(Boolean)

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Bukti Pendaftaran ${escapeHtml(regNumber)} - ${escapeHtml(dd?.nama_lengkap ?? reg.nama_lengkap)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 16mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "Segoe UI", Inter, Arial, sans-serif;
      color: #0f172a;
      font-size: 11.5pt;
      line-height: 1.45;
      background: #ffffff;
    }
    .sheet { max-width: 720px; margin: 0 auto; }
    .kop {
      display: flex;
      align-items: center;
      gap: 14px;
      padding-bottom: 12px;
      border-bottom: 3px double #0f2952;
      margin-bottom: 14px;
    }
    .kop img { width: 58px; height: 72px; object-fit: contain; }
    .kop-text { flex: 1; text-align: center; }
    .kop-text .inst { font-size: 10pt; font-weight: 600; color: #334155; letter-spacing: 0.04em; text-transform: uppercase; }
    .kop-text .school { font-size: 15pt; font-weight: 800; color: #0f2952; margin: 2px 0; }
    .kop-text .addr { font-size: 9pt; color: #475569; }
    .title-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #eff6ff;
      border: 1.5px solid #bfdbfe;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 14px;
    }
    .title-bar h1 { font-size: 12.5pt; font-weight: 800; color: #1e40af; }
    .title-bar .sub { font-size: 9.5pt; color: #475569; margin-top: 2px; }
    .reg-box { text-align: right; }
    .reg-box .num { font-size: 16pt; font-weight: 800; color: #0f2952; letter-spacing: 0.03em; font-variant-numeric: tabular-nums; }
    .reg-box .antrian { font-size: 9pt; font-weight: 600; color: #1e40af; margin-top: 2px; }
    h2 {
      font-size: 10pt;
      font-weight: 700;
      color: #1e40af;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin: 12px 0 6px;
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 10px;
      font-size: 10pt;
      vertical-align: top;
      text-align: left;
    }
    th { width: 32%; background: #f8fafc; color: #334155; font-weight: 600; }
    .req { color: #b91c1c; font-size: 8.5pt; }
    .opt { color: #64748b; font-size: 8.5pt; }
    .note {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 9pt;
      color: #78350f;
      margin-top: 10px;
    }
    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 20px;
      text-align: center;
      font-size: 9.5pt;
    }
    .sign-space { height: 58px; }
    .no-print {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 14px;
    }
    .no-print button {
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-weight: 600;
      cursor: pointer;
    }
    .no-print button.primary {
      background: #1a56db;
      color: #ffffff;
      border-color: #1a56db;
    }
    @media print {
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print">
      <button onclick="window.close()">Tutup</button>
      <button class="primary" onclick="window.print()">Cetak / Simpan PDF</button>
    </div>

    <div class="kop">
      <img src="${escapeHtml(logoUrl)}" alt="Logo SMPN 2 Kusan Hilir" />
      <div class="kop-text">
        <div class="inst">Panitia Sistem Penerimaan Murid Baru (SPMB)</div>
        <div class="school">SMP NEGERI 2 KUSAN HILIR</div>
        <div class="addr">Jl. Pangeran Antasari V No. 78, Desa Batuah, Kec. Kusan Hilir, Kab. Tanah Bumbu · NPSN 30303623</div>
      </div>
    </div>

    <div class="title-bar">
      <div>
        <h1>TANDA BUKTI PENDAFTARAN</h1>
        <div class="sub">Tahun Ajaran ${escapeHtml(reg.academic_year)} · Status: <strong>${escapeHtml(STATUS_LABELS[reg.status] ?? reg.status)}</strong></div>
      </div>
      <div class="reg-box">
        <div class="num">${escapeHtml(regNumber)}</div>
        <div class="antrian">Kode Antrian Daftar Ulang: ${escapeHtml(queueNo)}</div>
      </div>
    </div>

    <h2>A. Data Calon Peserta Didik</h2>
    <table>
      <tr><th>Nama Lengkap</th><td><strong>${escapeHtml(dd?.nama_lengkap ?? reg.nama_lengkap)}</strong></td></tr>
      <tr><th>NISN / NIK</th><td>${escapeHtml(dd?.nisn ?? reg.nisn)} / ${escapeHtml(dd?.nik)}</td></tr>
      <tr><th>Tempat, Tanggal Lahir</th><td>${escapeHtml(dd?.tempat_lahir)}, ${escapeHtml(formatDateId(dd?.tanggal_lahir))}</td></tr>
      <tr><th>Jenis Kelamin / Agama</th><td>${dd?.jenis_kelamin === 'L' ? 'Laki-laki' : dd?.jenis_kelamin === 'P' ? 'Perempuan' : '—'} / ${escapeHtml(dd?.agama)}</td></tr>
      <tr><th>Alamat</th><td>${escapeHtml(alamatParts.join(', '))}</td></tr>
      <tr><th>Asal SD / MI</th><td>${escapeHtml(dd?.asal_sekolah)}</td></tr>
      ${nilaiParts.length > 0 ? `<tr><th>Nilai SKHU &amp; TKA</th><td>${nilaiParts.join(' &nbsp;·&nbsp; ')}</td></tr>` : ''}
      <tr><th>No. HP / WhatsApp</th><td>${escapeHtml(dd?.no_hp ?? reg.no_hp)}</td></tr>
      <tr><th>Orang Tua / Wali</th><td>${ortuSummary || '—'}</td></tr>
    </table>

    <h2>B. Jalur Pendaftaran</h2>
    <table>
      <tr><th>Jalur Pilihan</th><td><strong>${escapeHtml(jd?.jalur ? JALUR_LABELS[jd.jalur] ?? jd.jalur : '—')}</strong></td></tr>
      ${jalurDetailHtml}
    </table>

    <h2>C. Status Kelengkapan Berkas</h2>
    <table>
      ${docRowsHtml}
    </table>

    <div class="note">
      <strong>Penting:</strong> Simpan tanda bukti ini. Pantau status verifikasi, pengumuman kelulusan, dan jadwal daftar ulang secara online di menu <strong>Cek Status</strong> menggunakan nomor <strong>${escapeHtml(regNumber)}</strong> atau NISN <strong>${escapeHtml(dd?.nisn ?? reg.nisn)}</strong>.
    </div>

    <div class="sign-grid">
      <div>
        <div>Orang Tua / Wali Peserta</div>
        <div class="sign-space"></div>
        <div>( ........................................ )</div>
      </div>
      <div>
        <div>Kusan Hilir, ${escapeHtml(todayStr)}</div>
        <div>Panitia SPMB SMPN 2 Kusan Hilir</div>
        <div class="sign-space"></div>
        <div>( ........................................ )</div>
      </div>
    </div>
  </div>
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => window.print(), 250);
    });
  </script>
</body>
</html>`

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
  return { ok: true }
}
