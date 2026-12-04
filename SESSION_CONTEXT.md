# SPMB v2 SMPN 2 Kusan Hilir — Session Context
> Updated: 2026-12-04

Dokumen ringkas agar siapa pun (user atau sesi AI berikutnya) dapat langsung memahami status terkini proyek **`SPMB-v2`** tanpa membaca seluruh histori chat.

## Dokumen Utama
- **[PRD.md](./PRD.md)** — Spesifikasi produk, alur fitur siswa & admin, skema database/RPC, integrasi GAS, struktur file, dan environment.
- **[CHANGELOG.md](./CHANGELOG.md)** — Riwayat kronologis seluruh perubahan (`v2.0.0` → `v2.2.0`).
- **[SETUP_GUIDE.md](./SETUP_GUIDE.md)** — Panduan setup Supabase, Google Apps Script (`gas/Upload.gs`), dan `.env.local`.
- **[GEMINI.md](./GEMINI.md)** — Guardrails wajib proyek (protokol backup sebelum edit, tema biru–putih sekolah, file terproteksi `HomePage.tsx` & `SplashScreen.tsx`, mode *unslop Light Slop*).

---

## Status Terkini Aplikasi (`v2.2.0`)
- **Stack:** React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Zustand + Framer Motion + Leaflet + Supabase + GAS (Google Drive) + PWA.
- **Status Build:** `npm run build` (`tsc -b && vite build` + PWA) lulus dengan **0 error** (`precache 5 entries / 51.41 KiB`).
- **Git & Hosting:**
  - Remote `origin`: `https://github.com/acermeledak-arch/SPMB-V2.git` (branch `main`, latest commit `cd49184`).
  - Hosting produksi aktif di **Vercel** (auto-deploy via integrasi GitHub; `vercel.json` mengatur SPA rewrite & header `Cache-Control`).
  - **Preferensi workflow user:** Push ke Git dilakukan manual oleh user lewat PowerShell; jangan cantumkan perintah `git push` di setiap perubahan kecuali user meminta recap perintah push.
  - **Anti-Cache Stale PWA:** `vite.config.ts` memakai `skipWaiting`, `clientsClaim`, `cleanupOutdatedCaches`, `navigateFallback: null`, precache hanya ikon/SVG/font, dan `NetworkFirst` untuk navigasi halaman; `vercel.json` memberi `no-cache, no-store, must-revalidate` pada `index.html` & `sw.js`; `src/main.tsx` otomatis mengecek pembaruan saat tab kembali aktif (`visibilitychange`) dan auto-reload aman pada `controllerchange`.
  - **File referensi lokal (tidak ikut di-commit):** `Preloader Reference Update.html` dan `demo_logo_reveal_spmb.html`.
- **Rollback Lokal:** Setiap sesi perubahan tersimpan otomatis via `scripts/backup-files.ps1` di folder `_backups/` (diabaikan di `.gitignore` & `tsconfig.app.json`) dan dapat dipulihkan 1 perintah lewat `scripts/restore-backup.ps1`.

### Alur Siswa (Tanpa Login)
- **Preloader (`SplashScreen.tsx`):** Latar gradien navy–biru laut + lingkaran orbit tipis + kurva sudut biru & garis emas; animasi zoom-in huruf `S-P-M-B` + badge gradien `Online`; logo `/logo.png` dengan masuk *overshoot*, imitasi garis tepi perisai biru bercahaya (*outer glow*, path `443×563` akurat mengikuti siluet logo asli), cincin halo tunggal, dan kilatan cahaya lambat (*masked shine sweep*). Bypass otomatis di `/display`.
- **`/` (`HomePage.tsx` — Dilindungi):** Menu utama adaptasi Google Stitch + `public/BG.svg` + `public/logo.png`.
- **`/daftar` (`WizardPage.tsx`):** Formulir 7 langkah (otomatis **6 langkah** jika *Mode unggah dokumen siswa* OFF di `/admin/sistem`):
  - **Pop-up Panduan Awal:** Otomatis muncul saat membuka `/daftar` fresh — mengingatkan *"Wajib didampingi orang tua atau orang dewasa"* dan daftar dokumen pendukung (KK, Akta Kelahiran, Kartu NISN/Rapor SD, SKHU/SKL untuk nilai rata-rata, Sertifikat TKA untuk nilai Matematika & B. Indonesia).
  - **Langkah 1 — Data Diri (`StepDataDiri.tsx`):** No. KK, Kabupaten, dan Provinsi dihapus; Kecamatan & Desa menjadi dropdown bertingkat **12 kecamatan & 153 desa/kelurahan se-Kab. Tanah Bumbu** (`src/data/tanahBumbu.ts`); hint Tempat Lahir *"Sesuai akta kelahiran"*; Tanggal Lahir memakai **`BirthDatePicker.tsx`** bertahap **Tahun → Bulan → Tanggal** (default 2009–2020); RT/RW tetap wajib namun otomatis terisi **`000`** bila dikosongkan; tambahan input **Nilai rata-rata SKHU/SKL**, **Nilai TKA Matematika**, dan **Nilai TKA B. Indonesia** (mendukung koma/titik `0–100`).
  - **Langkah 2 — Kondisi Keluarga (`StepKondisiKeluarga.tsx`):** Dropdown *Peserta tinggal bersama* dinamis mengikuti status hidup ayah & ibu (opsi tidak valid otomatis hilang/reset), opsi `Wali` & `Keluarga lain` digabung menjadi **`Wali / keluarga lain`** (otomatis mencentang wali), serta penjelasan tegas pada checkbox wali.
  - **Langkah 3 — Data Orang Tua / Wali (`StepDataOrangTua.tsx`):** Dirampingkan ke data esensial saja — Ayah & Ibu: *Nama lengkap, Pekerjaan* (+ opsi langsung `Ibu Rumah Tangga` & input bebas `Lainnya`), *No. HP/WA (opsional)*; Wali: *Nama, Hubungan, No. HP/WA* (NIK, Pendidikan, dan Penghasilan dihapus karena sudah ada di Dapodik).
  - **Langkah 4–7:** Jalur Pendaftaran (Pinpoint Maps Domisili terkunci `-3.609, 115.9203`, jalur ON/OFF), Upload Dokumen dinamis + In-Web CamScanner (`DocumentScannerModal`), Review (label rapi), dan Kirim (`StepSubmit.tsx`) dengan **pop-up berhasil** menampilkan nomor pendaftaran singkat **`SPMB-001`** + auto-redirect 4 detik ke `/status`.
- **`/status` (`StatusPage.tsx`):** Pencarian via `SPMB-001` / NISN / No. HP (`lookup_registration_status`), tampilan **terkunci tahapan sistem** (realtime via `SystemProvider`):
  1. `pendaftaran_dibuka` / `pendaftaran_ditutup`: Status netral (*Pendaftaran diterima*), dokumen *Tercatat*, kelulusan & antrian disembunyikan.
  2. `verifikasi`: Status verifikasi & status per dokumen dibuka; kelulusan masih disembunyikan.
  3. `pengumuman_kelulusan`: Box **Pengumuman Kelulusan** di paling atas + animasi konfeti (`ConfettiBurst.tsx`) untuk siswa lulus.
  4. `daftar_ulang` / `spmb_selesai`: Pop-up **Masa Daftar Ulang Dibuka**, banner kelulusan ringkas, diikuti box **Nomor Antrian** (otomatis mengikuti angka nomor pendaftaran `SPMB-001 → 001`) & **Hari/Tanggal** jatah daftar ulang.
- **`/info` (`InfoPage.tsx`)** & **`/display` (`DisplayScreen.tsx`):** Info status/kuota/pengumuman publik dan layar TV antrian realtime + TTS Indonesia.

### Alur Panitia / Admin (`/admin/login`, PIN bawaan `123456`)
7 tab: `Dashboard`, `Verifikasi`, `Dokumen`, `Antrian`, `Pengumuman`, `Laporan`, `Sistem`.
- **Verifikasi (`/admin/verifikasi`):** Verifikasi/tolak/hapus pendaftar (termasuk folder Drive), tampilan kondisional kompatibel data lama & baru (termasuk nilai SKHU & TKA), Scan ulang CamScanner, Ganti file, dan **Bulk Upload & Mapping** (`BulkDocUploadModal.tsx`).
- **Dokumen (`/admin/dokumen`):** Master jenis dokumen dinamis + 4 tab toggle per jalur.
- **Pengumuman (`/admin/pengumuman`):** Pengumuman publik + penetapan kelulusan eksplisit **Lulus / Tidak** (`upsert` 1:1).
- **Antrian (`/admin/antrian`):** Tombol pintas **Layar TV** (`/display`), sinkronisasi antrian otomatis dari kode angka nomor pendaftaran (`SPMB-001 → 001` via `extractQueueNumberFromReg` di `src/lib/queueSync.ts`), kuota per hari, filter per hari, dan sinkron status kehadiran.
- **Laporan (`/admin/laporan`):** Rekap statistik + ekspor CSV lengkap mencakup kolom `Nilai SKHU`, `TKA Matematika`, dan `TKA B. Indonesia`.
- **Sistem (`/admin/sistem`):** Tahapan sistem (pindah ke Daftar Ulang otomatis sinkron antrian), toggle ON/OFF per jalur, toggle **Mode unggah dokumen siswa**, pengaturan **Kuota total, Kuota daftar ulang per hari, & Jadwal**, **Ganti PIN Admin**, dan kartu **Reset nomor pendaftaran & antrian** (mode *Reset counter saja* atau *Hapus data simulasi & reset ke SPMB-001*, dilindungi konfirmasi PIN Admin via RPC `reset_registration_counter`).

---

## Checklist SQL Supabase (`migration.sql`)
Seluruh perubahan skema & RPC sudah tersinkron di [migration.sql](./migration.sql) dan sudah dijalankan di project Supabase SPMB-v2:
1. Kolom `system_settings.student_upload_enabled` (`BOOLEAN DEFAULT TRUE`) & `system_settings.re_registration_daily_quota` (`INTEGER DEFAULT 0`).
2. RPC `public.submit_registration` versi terbaru menghasilkan format nomor pendek **`SPMB-001`** (`SPMB-001` s/d `SPMB-999`, dan `SPMB-1000` dst. tanpa terpotong).
3. RPC `public.reset_registration_counter(pin_input TEXT, start_from INT, clear_data BOOLEAN)` (+ `GRANT EXECUTE` ke `anon, authenticated`).

---

## Snapshot Backup Utama (`_backups/`)
Perintah restore 1 baris: `.\scripts\restore-backup.ps1 -BackupDir "_backups\<folder>"`

**Milestone Preloader (`SplashScreen.tsx`):**
- **Backup No. 1 (Preloader lama +30%):** `20261204-222708_preloader-sekarang-sebelum-rombak`
- **Backup No. 2 (BG referensi + badge Online + logo orbit):** `20261204-225529_preloader-backup-no-2`
- **Backup No. 3 (Paduan 2 cincin + garis tepi biru glow + kilauan lambat):** `20261204-231215_preloader-backup-no-3`

**Riwayat Sesi Sebelumnya (Total 31 snapshot di `_backups/`):**
- `20261201-*` (11 snapshot): `unslop` halaman siswa & admin, `.spmb-header`, DisplayScreen/404, Scan/Bulk Upload admin, toggle upload siswa, bugfix kelulusan, stage-gated `/status`, konfeti & kuota daftar ulang harian.
- `20261203-*` (6 snapshot): mobile SplashScreen & auto-redirect submit, perampingan Step 1 & Tanah Bumbu dropdown, skala preloader +30%, `BirthDatePicker`, RT/RW default `000`.
- `20261204-*` (14 snapshot): perampingan Step 2–3 esensial, kondisi keluarga dinamis, pop-up panduan daftar, input nilai SKHU & TKA, nomor pendek `SPMB-001` + antrian otomatis, tombol reset counter admin, anti-cache PWA/Vercel, dan iterasi preloader (Backup No. 1–3).
