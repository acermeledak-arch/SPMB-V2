# CHANGELOG — SPMB Online v2 SMPN 2 Kusan Hilir

Catatan kronologis seluruh perubahan, perombakan arsitektur, penambahan fitur, pemolesan UI/UX, dan perbaikan bug pada proyek **`SPMB-v2`**.

---

## [2.1.0] — 2026-12-01

### 1. Audit & Pemolesan UI/UX Menyeluruh (`unslop` Mode *Light Slop* + Guardrails)
- **Guardrails & Sistem Backup Otomatis:**
  - Memasang skill open-source `heydamir/unslop` di `.agents/skills/unslop/` dan menetapkan aturan khusus proyek di `GEMINI.md` (mempertahankan identitas biru–putih sekolah, melindungi `HomePage.tsx`, `SplashScreen.tsx`, `public/logo.png`, `public/BG.svg`, dan mewajibkan backup sebelum edit).
  - Menambahkan skrip `scripts/backup-files.ps1` dan `scripts/restore-backup.ps1` (serta mengecualikan `_backups/` di `.gitignore` dan `tsconfig.app.json`).
- **Halaman Siswa (11 File):** Memoles `WizardPage`, `FormField`, `StepDataDiri`, `StepKondisiKeluarga`, `StepDataOrangTua`, `StepJalur`, `StepDokumen`, `StepReview`, `StepSubmit`, `StatusPage`, dan `InfoPage` ke grid spasi `4px`, tipografi *sentence case* (`Plus Jakarta Sans` + `Inter`), `tabular-nums`, ikon garis seragam `lucide-react` (`strokeWidth={1.75}` menggantikan emoji dekoratif), aksen biru sekolah konsisten, dan copy Bahasa Indonesia formal `"Anda"`.
- **Panel Admin (10 File):** Memoles `AdminLayout`, `AdminPinPage`, `Dashboard` (termasuk melengkapi **Menu cepat** 6 menu dengan shortcut **Dokumen**), `VerifikasiPage`, `DokumenPage`, `DocumentTypesManager`, `QueueManagementPage`, `AnnouncementPage`, `LaporanPage`, dan `SystemStatePage` — menghapus palet warna pelangi/ungu/pink, menyeragamkan ikon 4 jalur (`MapPin`, `Trophy`, `Heart`, `ArrowLeftRight`), dan memakai tombol solid tegas.
- **Header Institusional `.spmb-header` (`src/index.css`):** Menambahkan gradient biru sekolah (`#0f2952` → `#1e40af` → `#0284c7`) dengan pattern geometris dot-matrix + garis diagonal halus yang diterapkan seragam di seluruh 7 halaman Panel Admin dan 3 halaman Siswa.
- **DisplayScreen & Halaman 404:** Membersihkan radial glow ungu, shimmer, teks nomor gradient-clip, animasi floating/pulsing, dan emoji `📢` di `DisplayScreen.tsx`, memperbaiki peta nama jalur (`domisili` → `Jalur Domisili`), serta merapikan `NotFoundPage.tsx`.

### 2. Fitur Manajemen Berkas & Antrian untuk Panitia
- **Tombol Pintas Layar TV (`/admin/antrian`):** Menambahkan tombol **Layar TV** di header `QueueManagementPage.tsx` untuk membuka `/display` langsung di tab baru.
- **Scan (CamScanner) & Upload / Ganti Berkas oleh Panitia (`VerifikasiPage.tsx`, `useAdminData.ts`):**
  - Pada detail pendaftar tab **Dokumen**, panitia dapat melakukan **Scan ulang** (membuka `DocumentScannerModal`) atau **Ganti file** (JPG/PNG/WEBP/PDF maks. 5 MB) jika hasil scan siswa kurang baik, melengkapi berkas yang belum diunggah siswa, maupun menambah jenis dokumen lain.
  - Terintegrasi dengan kompresi otomatis, upload Google Drive ke folder siswa (`Siswa Baru/<Tahun Ajaran>/<Nama> - <NISN>/`), dan helper `upsertDocument` (`onConflict: 'registration_id,type'`).
- **Bulk Upload & Mapping Dokumen (`src/components/admin/BulkDocUploadModal.tsx`):**
  - Panitia dapat memilih atau *drag & drop* banyak file sekaligus (mis. 7 berkas), melihat pratinjau thumbnail & lightbox (gambar maupun PDF), memanfaatkan auto-deteksi jenis dokumen dari nama file, memetakan via dropdown anti-duplikat, lalu mengunggah berurutan secara otomatis dengan progress bar live (aman dari bentrok folder di Google Apps Script) dan tombol **Ulangi gagal** bila jaringan terputus.
- **Toggle Mode Unggah Dokumen Siswa (`system_settings.student_upload_enabled`):**
  - Menambahkan toggle **Mode unggah dokumen siswa** di **Admin → Sistem** (`/admin/sistem`) yang tersinkron realtime via `SystemProvider` & `useSystemStore`.
  - Saat **ON**, formulir `/daftar` berjalan **7 langkah** (siswa mengunggah berkas). Saat **OFF**, langkah Upload Dokumen dilewati (**6 langkah**), `StepReview` & `StepSubmit` menampilkan arahan membawa berkas fisik untuk dipindai panitia saat verifikasi/daftar ulang.

### 3. Perbaikan Bug Kelulusan & Alur Lengkap Kelulusan → Daftar Ulang Harian
- **Bugfix Penetapan Kelulusan (`AnnouncementPage.tsx`):**
  - Memperbaiki bug pembacaan relasi 1-ke-1 `registrations → kelulusan` dari Supabase (objek tunggal vs array), mengganti `.insert()` menjadi `.upsert(..., { onConflict: 'registration_id' })`, menambahkan tombol eksplisit **Lulus** dan **Tidak** dengan notifikasi toast, serta memperbaiki hitungan statistik **Tidak lulus**.
- **Visibilitas `/status` Terkunci Tahapan Sistem + Konfeti + Pop-up Daftar Ulang (`StatusPage.tsx`, `ConfettiBurst.tsx`):**
  - *Pendaftaran Dibuka/Ditutup:* Tampil netral (*Pendaftaran diterima* & status dokumen *Tercatat*).
  - *Verifikasi Dokumen:* Status verifikasi (*Berkas disetujui / Menunggu / Ditolak*) & status per dokumen dibuka; kelulusan tetap tersembunyi.
  - *Pengumuman Kelulusan:* Box status verifikasi dihilangkan, diganti langsung oleh box **Pengumuman Kelulusan** di posisi teratas dilengkapi **animasi konfeti** (`src/components/ConfettiBurst.tsx`) untuk siswa yang lulus.
  - *Daftar Ulang / SPMB Selesai:* Muncul **pop-up Masa Daftar Ulang Dibuka**, banner kelulusan versi ringkas (*Selamat, Anda dinyatakan lulus seleksi*), diikuti box **Nomor Antrian (`001`, `002`, ...)** beserta **Hari & Tanggal** format Indonesia lengkap.
- **Generate Antrian Otomatis + Kuota Daftar Ulang per Hari (`src/lib/queueSync.ts`, `SystemStatePage.tsx`, `QueueManagementPage.tsx`):**
  - Membuat `syncLulusQueue()` untuk menomori seluruh siswa lulus secara berurutan (`001`, `002`, ...) berdasarkan waktu pendaftaran online (`submitted_at` / `created_at` ASC) dan membagi hari daftar ulang otomatis sesuai **Kuota daftar ulang per hari** (`system_settings.re_registration_daily_quota`, melewati hari Minggu).
  - Sinkronisasi berjalan otomatis saat panitia memindahkan status sistem ke **Daftar Ulang** atau mengubah jadwal di `/admin/sistem`, serta dapat diatur ulang kapan saja melalui panel **Atur jadwal & sinkronkan antrian** di `/admin/antrian`.
  - Menambahkan **filter antrian per hari** di `/admin/antrian` dan sinkronisasi status `hadir`/`selesai` ke `daftar_ulang.status_kehadiran`.

---

## [2.0.0] — 2026-11-30

### 1. Perombakan Kerangka (v1 → v2: Tanpa Login Siswa)
- **Duplikasi Bersih:** Proyek diduplikasi dari `SPMB` ke workspace terpisah `SPMB-v2` tanpa `.env.local` dan `node_modules` agar setup Supabase & GAS baru terisolasi penuh.
- **Hapus Auth Siswa:** Menghapus halaman `WelcomePage`, `LoginPage`, `RegisterPage`, `Dashboard` peserta, `KelulusanPage`, `DaftarUlangPage`, `AkunPage` admin, `AuthProvider`, `src/lib/auth.ts`, serta tabel `public.users`.
- **Akses Admin via PIN Sederhana:** Menambahkan `AdminPinPage` (`/admin/login`), `src/lib/adminAuth.ts`, `useAdminAuthStore` (`sessionStorage`), tabel `public.admin_config` (terproteksi tanpa GRANT publik), RPC `verify_admin_pin` & `change_admin_pin`, serta form **Ganti PIN Admin** di `/admin/sistem`.
- **Cek Status Terpadu (`/status`):** Pencarian tanpa login memakai **Nomor Pendaftaran**, **NISN**, atau **No. HP** melalui RPC `lookup_registration_status`, menampilkan verifikasi berkas, dokumen, pengumuman kelulusan, dan antrian daftar ulang live (mendukung >1 anak dengan No. HP orang tua sama).
- **Perbaikan Bug Warisan v1:**
  - Metadata dokumen hasil upload GAS kini disimpan di `useWizardStore.uploadedDocs` dan disimpan atomik bersama data pendaftaran di `StepSubmit` via RPC `submit_registration`.
  - Nomor pendaftaran (`SPMB-2027-0001`, dst.) memakai `SEQUENCE` Postgres (`registration_seq`) sehingga aman dari bentrok + validasi `UNIQUE (nisn, academic_year)`.
  - Penambahan `GRANT` eksplisit pada tabel & sequence untuk `anon, authenticated` di `migration.sql` guna mengatasi HTTP `401 (42501)` pada Supabase project baru, plus dukungan `VITE_SUPABASE_PUBLISHABLE_KEY` di `src/lib/supabase.ts`.

### 2. UI/UX Halaman Depan, Tipografi, & Navigasi Mobile
- **Halaman Menu Awal (`HomePage.tsx` di `/`):** Muncul setelah preloader (`SplashScreen`) menampilkan pilihan **Daftar**, **Cek Status Pendaftaran**, **Info Pendaftaran**, dan tautan **Panitia / Admin** — diadaptasi langsung dari desain Google Stitch dengan latar pola `public/BG.svg` dan logo sekolah `public/logo.png`.
- **Perbaikan Tipografi & Tailwind v4 (`index.html`, `src/index.css`):** Memasang font pairing `Plus Jakarta Sans` + `Inter`, menghapus aturan global `p` yang merusak kontras warna tombol, dan membungkus base reset CSS di dalam `@layer base` agar seluruh utility class Tailwind v4 tampil presisi.
- **Navigasi Mobile Bersih:** Menyembunyikan bottom navigation bar pada layar mobile di `PesertaLayout.tsx` dan menambahkan tombol **Back (`←`)** pada header `WizardPage`, `StatusPage`, dan `InfoPage`.
- **Halaman Info Dinamis (`InfoPage.tsx`):** Menghapus daftar dokumen wajib statis agar seluruh informasi sepenuhnya dikelola admin lewat menu **Pengumuman**.

### 3. In-Web Document Scanner (ala CamScanner) + Upload File
- **Engine Scanner Murni Canvas 2D (`src/lib/docScanner.ts`):** Deteksi tepi dokumen otomatis, rotasi 90°, projective homography perspective warp + bilinear interpolation, serta 4 filter live (**Magic Color**, **Asli**, **Abu Tajam**, **Hitam Putih / Adaptive Threshold**).
- **Modal Scanner Interaktif (`src/components/DocumentScannerModal.tsx`):** Live kamera belakang/depan + opsi pilih foto dari Galeri, crop 4 sudut interaktif dengan **kaca pembesar (*magnifier loupe*)**, serta pratinjau filter sebelum upload.
- **Dual Opsi di `StepDokumen.tsx`:** Setiap slot dokumen kini menyediakan tombol **Scan** dan tombol **File**.

### 4. Penyempurnaan Form Orang Tua & Peta Pinpoint Jalur Domisili
- **Data Orang Tua (`StepDataOrangTua.tsx`):**
  - Memilih **`Tidak Bekerja`** otomatis menyembunyikan kolom **Penghasilan/Bulan** dan menyimpannya sebagai `"Tidak Berpenghasilan"`.
  - Memilih **`Lainnya`** memunculkan input teks wajib untuk menuliskan pekerjaan secara bebas.
- **Jalur Domisili (`StepJalur.tsx` & `DomisiliMapPicker.tsx`):**
  - Menambahkan 2 metode penentuan jarak: **Pinpoint Maps** (Leaflet, pin **SMPN 2 Kusan Hilir** terkunci di `-3.609, 115.9203`, klik/geser pin rumah atau **Gunakan Lokasi Saya (GPS)**, toggle **Peta ↔ Satelit**, hitung jarak otomatis Haversine) dan **Tulis Manual**.
  - Menambahkan **pop-up kecil panduan** (*Cara Menentukan Jarak*) yang tampil saat memilih jalur Domisili dan bisa dibuka ulang lewat tombol `? Panduan`.
  - Memperbaiki bentrok field `peringkat_prestasi` vs `jenis_prestasi` di Jalur Prestasi.

### 5. Jenis Dokumen Dinamis & Toggle Buka/Tutup per Jalur Masuk
- **Tab Khusus Admin → Dokumen (`/admin/dokumen`):**
  - Menambahkan tabel `public.document_types`, melepas constraint `dokumen_type_check`, dan membuat hook `useDocumentTypes.ts`.
  - Bagian 1: Tambah jenis dokumen baru, ubah sifat **Wajib ↔ Opsional**, atau hapus jenis dokumen.
  - Bagian 2: 4 tab terpisah per jalur (**Domisili**, **Prestasi**, **Afirmasi**, **Mutasi**) yang menampilkan seluruh jenis dokumen dengan switch toggle aktif/nonaktif instan per jalur.
  - Terhubung otomatis ke `StepDokumen`, `StepReview`, dan `StatusPage`.
- **Toggle Buka/Tutup Jalur Masuk (`system_settings.active_jalur`):**
  - Kartu **Jalur Pendaftaran Aktif** di **Admin → Sistem** (`/admin/sistem`) dengan switch ON/OFF per jalur.
  - Tersinkronisasi real-time via `SystemProvider.tsx`; jalur tertutup otomatis terkunci di `StepJalur`, tampil statusnya di `InfoPage`, dan divalidasi server-side pada RPC `submit_registration`.

### 6. Peningkatan Keandalan Google Apps Script (`gas/Upload.gs` & `src/lib/gas.ts`)
- **Folder Drive Anti-Bentrok:** Struktur diubah menjadi `Siswa Baru / [Tahun Ajaran] / [Nama Lengkap] - [NISN]/` agar siswa bernama sama tidak pernah tercampur atau saling menghapus.
- **Replace Lintas Ekstensi:** Mengganti dokumen (misal `.pdf` → `.jpg`) otomatis memindahkan file lama ke Trash apapun ekstensinya.
- **Batas Ukuran PDF:** Validasi maksimal **5 MB** untuk file PDF di `StepDokumen.tsx`.
- **Pembersihan Saat Ganti Jalur:** `StepReview` & `StepSubmit` hanya memproses dokumen yang aktif pada jalur terpilih dan membersihkan file sisa dari jalur lama di Google Drive.
