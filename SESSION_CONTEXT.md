# SPMB v2 SMPN 2 Kusan Hilir — Session Context
> Updated: 2026-12-01

Dokumen ringkas agar siapa pun (user atau sesi AI berikutnya) dapat langsung memahami status terkini proyek **`SPMB-v2`** tanpa membaca seluruh histori chat.

## Dokumen Utama
- **[PRD.md](./PRD.md)** — Spesifikasi produk, alur fitur siswa & admin, skema database/RPC, integrasi GAS, struktur file, dan environment.
- **[CHANGELOG.md](./CHANGELOG.md)** — Riwayat kronologis seluruh perubahan (`v2.0.0` → `v2.1.0`).
- **[SETUP_GUIDE.md](./SETUP_GUIDE.md)** — Panduan setup Supabase, Google Apps Script (`gas/Upload.gs`), dan `.env.local`.
- **[GEMINI.md](./GEMINI.md)** — Guardrails wajib proyek (protokol backup sebelum edit, tema biru–putih sekolah, file terproteksi `HomePage.tsx` & `SplashScreen.tsx`, mode *unslop Light Slop*).

---

## Status Terkini Aplikasi (`v2.1.0`)
- **Stack:** React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Zustand + Framer Motion + Leaflet + Supabase + GAS (Google Drive) + PWA.
- **Status Build:** `npm run build` (`tsc -b && vite build` + PWA) lulus dengan **0 error**.
- **Catatan Repo:** Workspace ini belum menggunakan Git; seluruh riwayat rollback dikelola lewat skrip `scripts/backup-files.ps1` & `scripts/restore-backup.ps1` ke folder `_backups/` (diabaikan di `.gitignore` & `tsconfig.app.json`).

### Alur Siswa (Tanpa Login)
- **`/` (`HomePage.tsx` — Dilindungi):** Menu utama adaptasi Google Stitch + `public/BG.svg` + `public/logo.png` setelah preloader `SplashScreen.tsx`.
- **`/daftar` (`WizardPage.tsx`):** Formulir 7 langkah (otomatis menjadi **6 langkah** jika panitia mematikan toggle *Mode unggah dokumen siswa* di `/admin/sistem`). Mendukung In-Web CamScanner (`DocumentScannerModal`), Pinpoint Maps Domisili (`DomisiliMapPicker`, sekolah terkunci di `-3.609, 115.9203`), form orang tua kondisional, jenis dokumen dinamis per jalur, dan jalur ON/OFF.
- **`/status` (`StatusPage.tsx`):** Cek status via Nomor Pendaftaran / NISN / No. HP (RPC `lookup_registration_status`) dengan tampilan **terkunci tahapan sistem** (realtime via `SystemProvider`):
  1. `pendaftaran_dibuka` / `pendaftaran_ditutup`: Status netral (*Pendaftaran diterima*), dokumen *Tercatat*, kelulusan & antrian disembunyikan.
  2. `verifikasi`: Status verifikasi (*Berkas disetujui / Menunggu / Ditolak*) + status per dokumen dibuka; kelulusan masih disembunyikan.
  3. `pengumuman_kelulusan`: Box verifikasi dihilangkan, diganti langsung **Pengumuman Kelulusan** di paling atas + animasi konfeti (`ConfettiBurst.tsx`) untuk siswa lulus.
  4. `daftar_ulang` / `spmb_selesai`: Pop-up **Masa Daftar Ulang Dibuka**, banner kelulusan ringkas (*Selamat, Anda dinyatakan lulus*), diikuti box **Nomor Antrian (`001, 002, ...`)** & **Hari/Tanggal** jatah daftar ulang masing-masing siswa.
- **`/info` (`InfoPage.tsx`):** Status tahapan, kuota, status buka/tutup per jalur, dan pengumuman dinamis.
- **`/display` (`DisplayScreen.tsx`):** Layar TV antrian publik realtime + suara panggilan TTS Indonesia (juga bisa dibuka lewat tombol **Layar TV** di `/admin/antrian`).

### Alur Panitia / Admin (`/admin/login`, PIN bawaan `123456`)
7 tab: `Dashboard`, `Verifikasi`, `Dokumen`, `Antrian`, `Pengumuman`, `Laporan`, `Sistem`.
- **Verifikasi (`/admin/verifikasi`):** Verifikasi/tolak/hapus pendaftar (beserta hapus folder Google Drive), pratinjau dokumen inline, serta fitur panitia untuk **Scan ulang (CamScanner)**, **Ganti/Upload file** satu per satu, maupun **Bulk Upload & Mapping** banyak file sekaligus (`BulkDocUploadModal.tsx`) dengan thumbnail lightbox, auto-deteksi nama file, anti-duplikat, dan unggah berurutan aman ke Google Drive (`Siswa Baru/<Tahun Ajaran>/<Nama> - <NISN>/`).
- **Dokumen (`/admin/dokumen`):** Master jenis dokumen dinamis (tambah/hapus/Wajib↔Opsional) + 4 tab per jalur untuk toggle aktif dokumen.
- **Pengumuman (`/admin/pengumuman`):** Kelola pengumuman publik + tab **Penetapan kelulusan** dengan tombol eksplisit **Lulus / Tidak** (`upsert` 1:1 pada tabel `kelulusan`).
- **Antrian (`/admin/antrian`):** Tombol pintas **Layar TV** (`/display`), panel **Atur jadwal & sinkronkan antrian** (tanggal mulai, jam kedatangan, kuota per hari), **filter antrian per hari**, dan sinkronisasi otomatis status `hadir`/`selesai` ke `daftar_ulang`.
- **Sistem (`/admin/sistem`):** Perpindahan tahapan sistem (pindah ke **Daftar Ulang** otomatis men-generate antrian `001, 002, ...` urut waktu daftar online via `src/lib/queueSync.ts`), toggle ON/OFF per jalur, toggle **Mode unggah dokumen siswa**, pengaturan **Kuota total, Kuota daftar ulang per hari, & Jadwal**, serta **Ganti PIN Admin**.

---

## SQL Supabase yang Perlu Dipastikan Sudah Dijalankan
Kedua kolom tambahan pada `public.system_settings` sudah dimasukkan ke [migration.sql](./migration.sql). Jika database sudah dibuat sebelum `2026-12-01`, pastikan 2 perintah berikut sudah dijalankan 1 kali di **Supabase SQL Editor**:
```sql
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS student_upload_enabled BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS re_registration_daily_quota INTEGER NOT NULL DEFAULT 0;
```

---

## Riwayat Snapshot Backup (`_backups/`)
Setiap sesi perubahan UI/fitur tersimpan otomatis dan dapat di-restore 1 perintah dengan `powershell -ExecutionPolicy Bypass -File .\scripts\restore-backup.ps1 -BackupDir "_backups\<folder>"`:
1. `20261201-082944_unslop-halaman-siswa` (11 file halaman siswa)
2. `20261201-084111_unslop-panel-admin` (10 file Panel Admin)
3. `20261201-090016_header-gradient-pattern` (`.spmb-header` gradient + pattern pada 11 file)
4. `20261201-090303_unslop-display-and-404` (`DisplayScreen` & `NotFoundPage`)
5. `20261201-090932_admin-scan-upload-and-display-btn` (Tombol Layar TV + Scan/Upload panitia)
6. `20261201-091820_admin-bulk-doc-upload` (Bulk Upload & Mapping panitia)
7. `20261201-092917_student-upload-mode-toggle` (Toggle mode unggah dokumen siswa 6/7 langkah)
8. `20261201-102007_fix-kelulusan-toggle` (Perbaikan bug relasi 1:1 `kelulusan`)
9. `20261201-102422_stage-gated-student-status` (Kunci visibilitas `/status` per tahap sistem)
10. `20261201-103118_kelulusan-confetti-and-daftar-ulang-queue` (Konfeti kelulusan, pop-up daftar ulang, & auto-antrian `001, 002, ...`)
11. `20261201-104023_daftar-ulang-daily-quota` (Kuota daftar ulang per hari & filter per hari di `/admin/antrian`)
