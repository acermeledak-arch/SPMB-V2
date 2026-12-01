
# Panduan Setup Baru — SPMB v2 SMPN 2 Kusan Hilir

Proyek `SPMB-v2` sudah dirombak ke arsitektur **tanpa login siswa** (langsung isi formulir 7 langkah seperti Google Form, cek status via No. Pendaftaran / NISN / No. HP) dan **akses Admin via PIN sederhana**.

Ikuti 3 langkah di bawah untuk menghubungkan proyek baru ini ke **Supabase** dan **Google Apps Script (Google Drive)** yang baru.

---

## 1. Setup Supabase Project Baru

1. Buka [https://supabase.com/dashboard](https://supabase.com/dashboard) → klik **New Project**.
2. Beri nama proyek (misal `spmb-v2-smpn2`), pilih region terdekat (misal `Singapore`), lalu tunggu proyek selesai dibuat.
3. Buka menu **SQL Editor** → klik **New Query**.
4. Salin seluruh isi file `migration.sql` di folder proyek ini, tempel ke SQL Editor, lalu klik **Run**.
   - Script ini otomatis membuat seluruh tabel (`admin_config`, `system_settings`, `registrations`, `dokumen`, `kelulusan`, `daftar_ulang`, `antrian`, `announcements`), sequence nomor pendaftaran, fungsi RPC (`submit_registration`, `lookup_registration_status`, `verify_admin_pin`, `change_admin_pin`), RLS, dan Realtime.
   - **PIN Admin default:** `123456` (bisa langsung diganti lewat menu **Admin → Sistem → Ganti PIN Admin**).
5. Ambil kredensial API di **Project Settings → API**:
   - **Project URL** → untuk `VITE_SUPABASE_URL`
   - **anon / public key** → untuk `VITE_SUPABASE_ANON_KEY`

---

## 2. Setup Google Apps Script (Upload Dokumen ke Google Drive)

1. Buka [https://script.google.com](https://script.google.com) → klik **New Project**.
2. Beri nama proyek (misal `SPMB v2 Upload`).
3. Hapus kode default, lalu salin seluruh isi file `gas/Upload.gs` ke editor GAS dan simpan (`Ctrl+S`).
4. Klik **Deploy → New deployment**:
   - **Select type:** `Web app`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. Klik **Deploy**, berikan izin akses Google Drive jika diminta, lalu salin **Web App URL** (berakhiran `/exec`) → untuk `VITE_GAS_UPLOAD_URL`.
6. Dokumen siswa otomatis tersimpan rapi di Google Drive pada folder:
   `Siswa Baru / [Nama Lengkap Siswa] / NamaSiswa_jenis_dokumen.jpg`

---

## 3. Buat File `.env.local` & Jalankan Aplikasi

Buat file baru bernama `.env.local` di root folder `SPMB-v2` (sejajar dengan `package.json`), lalu isi dengan kredensial baru Anda:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_GAS_UPLOAD_URL=https://script.google.com/macros/s/xxxx/exec
```

Lalu jalankan server pengembangan:

```bash
npm run dev
```

Buka `http://localhost:5173`:
- **`/` (halaman utama):** Langsung menampilkan Formulir Pendaftaran 7 langkah tanpa login.
- **`/status`:** Cek status verifikasi berkas, kelulusan, dan antrian daftar ulang via Nomor Pendaftaran / NISN / No. HP.
- **`/info`:** Pengumuman resmi & jadwal/tahapan SPMB.
- **`/admin` (atau `/admin/login`):** Panel Admin dengan PIN (default `123456`).
- **`/display`:** Layar antrian daftar ulang publik (real-time + suara TTS).
