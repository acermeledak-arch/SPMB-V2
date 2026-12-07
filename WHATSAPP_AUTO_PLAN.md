# Rencana & Panduan Persiapan — Auto Kirim WhatsApp (SPMB v2)

> **Status:** Menunggu persiapan nomor WA khusus panitia & akun Fonnte  
> **Tanggal Disusun:** 2026-12-05  
> **Sekolah:** SMP Negeri 2 Kusan Hilir (Kuota maks. 160 siswa)  
> **Metode Terpilih:** 100% Otomatis via **Fonnte Paket Gratis** (1.000 pesan teks/bulan)  
> *(Opsi WA semi-otomatis `wa.me` dibatalkan atas keputusan panitia.)*

---

## 1. Checklist Persiapan Nomor HP & Akun Fonnte (Kerjakan Lebih Dulu)

### A. Menyiapkan Nomor WA Khusus Panitia (Tanpa Harus Beli HP Baru)
1. **Siapkan 1 kartu SIM khusus layanan SPMB sekolah** *(jangan gunakan nomor pribadi guru/operator agar privasi & grup pribadi tetap aman).*
2. **Instal aplikasi WhatsApp Business** (gratis resmi dari Meta di Play Store / App Store) di HP yang sudah ada — terpisah total dari WhatsApp pribadi. *(Atau gunakan HP cadangan/inventaris sekolah bila tersedia.)*
3. **Aktifkan profil resmi sekolah:**
   - Nama tampilan: `Panitia SPMB SMPN 2 Kusan Hilir`
   - Foto profil: Logo resmi SMPN 2 Kusan Hilir (`public/logo.png`)
   - Bio/deskripsi singkat: `Layanan Informasi Resmi SPMB Online SMP Negeri 2 Kusan Hilir`

### B. *Warming Up* Nomor Baru (Penting, 1–2 Minggu Sebelum SPMB Dibuka)
Nomor WhatsApp baru yang langsung mengirim banyak pesan ke nomor asing sangat rawan dibatasi WhatsApp. Lakukan pemanasan ringan terlebih dahulu:
- Simpan 5–10 kontak sesama guru/panitia di HP tersebut.
- Lakukan obrolan dua arah yang wajar (kirim & terima balasan) beberapa kali sehari selama 7–14 hari.
- Bergabung ke 1–2 grup internal guru/panitia jika perlu.

### C. Mendaftar Fonnte (Paket Gratis — 1.000 Pesan/Bulan)
1. Buka **https://fonnte.com** dan buat akun gratis.
2. Tambahkan **Device** baru (masukkan nomor WA khusus panitia).
3. Klik **Connect / Scan QR**, lalu pindai QR dari aplikasi WhatsApp Business panitia (*Menu → Perangkat Tertaut → Tautkan Perangkat*).
4. Salin **API Token** device tersebut (simpan baik-baik; nantinya dimasukkan ke **Vercel → Project Settings → Environment Variables** dengan nama `FONNTE_TOKEN`).
5. **Catatan Multi-Device:** Setelah tersambung ke Fonnte, HP panitia **tidak perlu menyala 24 jam**, cukup buka aplikasi WhatsApp di HP tersebut **minimal 1 kali setiap 10–14 hari** agar sesi *Perangkat Tertaut* tidak otomatis logout.

> **Batasan Paket Gratis Fonnte:** Hanya mendukung **teks** (tanpa gambar/PDF), kuota **1.000 pesan/bulan**, dan menyertakan watermark kecil Fonnte di bagian akhir pesan.

---

## 2. Aturan Final Pengiriman (Kunci Maks. 3 Pesan / Siswa)

Dengan kuota sekolah **160 siswa**, penguncian maksimal **3 pesan otomatis per siswa** hanya memakan **≤ 480 pesan** (< 50% dari kuota gratis 1.000 pesan/bulan).

| Slot | Momen Pemicu | Penerima | Perilaku |
| :---: | --- | --- | --- |
| **Pesan #1** | Pendaftaran berhasil *(online `/daftar` maupun Input Manual panitia)* | Semua pendaftar | Otomatis langsung kirim bukti nomor **`SPMB-XXX`**, jalur, dan tautan `/status`. |
| **Pesan #2** | Berkas disetujui (`verified`) | Hanya siswa yang **Diverifikasi** | Otomatis mengabarkan berkas disetujui. *(Kasus **Ditolak** TIDAK kirim otomatis — dihubungi pribadi oleh panitia.)* |
| **Pesan #3** | Pengumuman kelulusan + Jadwal & Antrian Daftar Ulang | **Hanya siswa Lulus** (≤ 160 orang) | Dikirim bertahap dari Panel Admin dengan **jeda 2 lapis** (anti-blokir). |

### Pengaman Anti-Dobel & Anti-Gagal
- Setiap pendaftar memiliki catatan kolom `registrations.wa_log` (`JSONB`):
  ```json
  {
    "count": 2,
    "daftar_sent_at": "2027-06-10T08:15:00Z",
    "verifikasi_sent_at": "2027-06-11T09:20:00Z",
    "kelulusan_sent_at": null
  }
  ```
- **Hard Cap 3 Pesan:** Jika `count >= 3` atau slot terkait sudah terisi, sistem otomatis melewati pengiriman agar tidak pernah dobel atau melebihi batas.
- **Non-Blocking:** Pengiriman WA berjalan terpisah dari penyimpanan database; jika token belum diisi, koneksi Fonnte gangguan, atau kuota habis, pendaftaran & verifikasi di Supabase **tetap 100% berhasil**.

---

## 3. Strategi Anti-Blokir 2 Lapis untuk Pesan #3 (Kelulusan & Antrian)

Karena Pesan #3 dikirim ke hingga 160 siswa lulus, pengiriman dijalankan melalui antrian terkendali di layar Admin (**Admin → Pengumuman → Penetapan Kelulusan**) dengan pengaturan default berikut *(dapat diubah di layar sebelum klik Mulai)*:

- **Ukuran kelompok (*batch*):** **15 siswa / kelompok** *(160 siswa = 11 kelompok)*
- **Jeda antar-siswa dalam 1 kelompok:** **Acak 8 – 15 detik** *(variasi acak/*jitter* menghindari pola bot konstan)*
- **Jeda istirahat antar-kelompok:** **5 menit (300 detik)**
- **Estimasi total 160 siswa:** `±30 menit kirim + 50 menit jeda kelompok ≈ 1 jam 20 menit`
- **Kontrol penuh di layar:**
  - *Progress bar* live + hitung mundur detik/menit jeda.
  - Tombol **Jeda / Lanjutkan** kapan saja (bisa dicicil pagi/siang/sore).
  - Otomatis **melewati** siswa yang sudah tercatat `kelulusan_sent_at` (aman bila browser sempat tertutup di tengah jalan).
- **Variasi sapaan otomatis (anti-identik):** merotasi kalimat pembuka (*"Assalamu'alaikum Bapak/Ibu..."*, *"Yth. Orang Tua/Wali dari..."*, *"Halo Bapak/Ibu wali peserta..."*) digabung nama & nomor unik `SPMB-XXX`.

---

## 4. Draft Template Pesan

### Pesan #1 — Pendaftaran Berhasil
> *{Sapaan}*, pendaftaran calon peserta didik atas nama **{Nama Lengkap}** di **SMP Negeri 2 Kusan Hilir** telah tercatat.
>
> • No. Pendaftaran: **{SPMB-001}**  
> • Jalur: **{Jalur}**  
> • Status: Menunggu verifikasi panitia  
>
> Simpan nomor pendaftaran ini. Pantau status pendaftaran Anda di:  
> `{URL_WEB}/status`
>
> *(Tambahan otomatis bila mode unggah siswa OFF: Mohon siapkan berkas fisik asli saat jadwal verifikasi/daftar ulang di sekolah.)*

### Pesan #2 — Berkas Terverifikasi
> *{Sapaan}*, berkas pendaftaran atas nama **{Nama Lengkap}** (**{SPMB-001}**) telah **diverifikasi dan disetujui** oleh panitia SPMB SMP Negeri 2 Kusan Hilir.
>
> Silakan pantau pengumuman kelulusan secara berkala di:  
> `{URL_WEB}/status`

### Pesan #3 — Kelulusan & Jadwal Daftar Ulang *(Khusus Siswa Lulus)*
> *{Sapaan}*, selamat! **{Nama Lengkap}** (**{SPMB-001}**) dinyatakan **LULUS** seleksi SPMB SMP Negeri 2 Kusan Hilir Tahun Ajaran {TA}.
>
> • Nomor Antrian Daftar Ulang: **{001}**  
> • Hari & Tanggal: **{Hari, DD Bulan YYYY}**  
> • Lokasi: SMP Negeri 2 Kusan Hilir  
>
> Mohon hadir sesuai jadwal dengan membawa berkas asli. Info lengkap:  
> `{URL_WEB}/status`

---

## 5. Rencana Implementasi Teknis (Saat Anda Siap Eksekusi)

### A. Perubahan Database (`migration.sql` + Supabase SQL Editor)
```sql
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS wa_auto_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS wa_log JSONB NOT NULL DEFAULT '{}'::jsonb;
```

### B. Perubahan Kode Aplikasi
1. **`api/send-wa.ts` (Vercel Serverless Function):**
   - Menerima `{ phone, message }` dari aplikasi, membaca `process.env.FONNTE_TOKEN` secara rahasia di server, memformat nomor `08xx → 628xx`, lalu mengirim ke `https://api.fonnte.com/send`.
2. **`vercel.json`:**
   - Memperbarui SPA rewrite dari `"/(.*)"` menjadi `"/((?!api/).*)"` agar endpoint `/api/send-wa` tidak tertimpa `index.html`.
3. **`src/lib/whatsapp.ts`:**
   - Helper terpusat untuk 3 template pesan (dengan rotasi sapaan), pengecekan hard cap `count < 3` & slot `wa_log`, pemanggilan `/api/send-wa`, dan update `registrations.wa_log` di Supabase.
4. **Titik Integrasi:**
   - `src/pages/peserta/wizard/StepSubmit.tsx` → panggil Pesan #1 (jika `wa_auto_enabled` aktif).
   - `src/pages/admin/VerifikasiPage.tsx` → panggil Pesan #1 saat **Input Manual** dan Pesan #2 khusus saat klik **Verifikasi**.
   - `src/pages/admin/SystemStatePage.tsx` → **Toggle ON/OFF Notifikasi WA Otomatis** + tombol **Tes Kirim WA** (ke nomor panitia untuk verifikasi token).
   - `src/pages/admin/AnnouncementPage.tsx` → panel **Kirim WA Kelulusan & Antrian** khusus siswa Lulus dengan jeda 2 lapis (15/kelompok, 8–15 detik acak/orang, istirahat 5 menit/kelompok, tombol Jeda/Lanjutkan).

### C. Environment Variable di Vercel
- Tambahkan di **Vercel → Settings → Environment Variables**:
  - Key: `FONNTE_TOKEN`
  - Value: *(token device dari dashboard Fonnte)*
  - Environment: Production & Preview → lalu Redeploy.

---

> **Kapan mulai coding?** Setelah nomor WA panitia siap dan token Fonnte sudah Anda dapatkan (atau kapan saja Anda ingin memasang sistemnya dulu dalam kondisi toggle `OFF`), cukup beri instruksi: *"eksekusi WHATSAPP_AUTO_PLAN.md"*.
