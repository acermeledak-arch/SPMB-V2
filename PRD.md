# PRD — SPMB Online v2 SMP Negeri 2 Kusan Hilir

> **Versi Dokumen:** 2.0  
> **Terakhir Diperbarui:** 30 November 2026  
> **Sekolah:** SMP Negeri 2 Kusan Hilir (NPSN: 30303623)  
> **Alamat:** Jl. Pangeran Antasari V / No. 78, Desa Batuah, Kec. Kusan Hilir, Kab. Tanah Bumbu, Kalimantan Selatan  
> **Koordinat Default Sekolah:** `-3.609, 115.9203`  
> **Tahun Ajaran Aktif:** 2027/2028  

---

## 1. Ringkasan Produk & Tujuan

**SPMB Online v2** adalah aplikasi web progresif (**PWA**) untuk Sistem Penerimaan Murid Baru SMP Negeri 2 Kusan Hilir yang dirancang ulang dari v1 menjadi arsitektur **tanpa login siswa** (*direct form* ala Google Form), sehingga calon peserta didik dan orang tua dapat langsung mendaftar, memindai/mengunggah berkas, dan memantau hasil seleksi tanpa hambatan lupa password atau registrasi akun.

### Prinsip Desain Utama
1. **Tanpa Akun untuk Siswa:** Buka situs → pilih menu → langsung daftar atau cek status cukup dengan Nomor Pendaftaran, NISN, atau No. HP.
2. **Akses Panitia Sederhana & Aman:** Panel admin dilindungi gerbang **PIN** yang diverifikasi server-side melalui Supabase RPC (`verify_admin_pin`) dan dapat diganti langsung dari dashboard.
3. **Fleksibel untuk Kebijakan Sekolah:** Admin bebas membuka/menutup **setiap jalur masuk** secara terpisah, serta menambah/menghapus **jenis dokumen** dan mengatur aktif/tidaknya dokumen di tiap jalur.
4. **Ramah Mobile & Low-Bandwidth:** Dilengkapi **In-Web Document Scanner (ala CamScanner)** murni Canvas 2D tanpa WASM berat, kompresi gambar otomatis, dan peta interaktif Leaflet dengan mode Satelit.

---

## 2. Tech Stack & Layanan

| Komponen | Teknologi |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Lucide React |
| **State Management** | Zustand (`persist` ke `localStorage` untuk draft siswa & `sessionStorage` untuk sesi PIN admin) |
| **Form & Validasi** | React Hook Form |
| **Peta Interaktif** | Leaflet (OpenStreetMap & ESRI World Imagery Satellite) + rumus Haversine |
| **In-Web Scanner** | HTML5 Camera (`getUserMedia`) + Pure TypeScript Homography Perspective Warp + Adaptive Filters |
| **Backend & Database** | Supabase (PostgreSQL, Row Level Security, `SECURITY DEFINER` RPC, Realtime) |
| **Penyimpanan Berkas** | Google Drive melalui Google Apps Script Web App (`gas/Upload.gs`) |
| **PWA** | `vite-plugin-pwa` (autoUpdate Service Worker + Web Manifest) |

---

## 3. Arsitektur Route & Alur Pengguna

### A. Portal Siswa & Publik (Tanpa Login)

| Route | Halaman | Deskripsi |
|---|---|---|
| `/` | `HomePage` | Halaman awal setelah preloader (`SplashScreen`). Desain berbasis Google Stitch dengan pola `BG.svg` & logo sekolah, menampilkan status live SPMB + 3 menu utama (**Daftar**, **Cek Status Pendaftaran**, **Info Pendaftaran**) + tautan kecil **Panitia / Admin**. |
| `/daftar` | `WizardPage` | Formulir pendaftaran 7 langkah dengan simpan draft otomatis di browser (`spmb-v2-wizard`) & tombol Back di header. |
| `/status` | `StatusPage` | Pencarian terpadu via **Nomor Pendaftaran**, **NISN**, atau **No. HP** (mendukung >1 anak dengan No. HP orang tua yang sama). Menampilkan status verifikasi, daftar dokumen, hasil kelulusan, dan status antrian daftar ulang secara live (Realtime). |
| `/info` | `InfoPage` | Menampilkan status tahapan SPMB, kuota, status buka/tutup tiap jalur masuk, jadwal, serta daftar pengumuman resmi yang dibuat admin. |
| `/display` | `DisplayScreen` | Layar monitor antrian daftar ulang publik (full-screen, Supabase Realtime, suara panggilan TTS, jam GMT+8, tanpa auth). |

*Catatan navigasi mobile:* Pada layar mobile (`< md`), bottom navigation di `PesertaLayout` disembunyikan agar layar bersih dan lapang; navigasi kembali ke menu utama menggunakan tombol **Back (`←`)** pada header masing-masing halaman.

### B. Panel Panitia / Admin (Akses PIN)

| Route | Halaman | Deskripsi |
|---|---|---|
| `/admin/login` | `AdminPinPage` | Gerbang masuk panitia menggunakan PIN (default `123456`, diverifikasi via RPC `verify_admin_pin`). |
| `/admin` | `Dashboard` | Ringkasan statistik total pendaftar, sudah submit, terverifikasi, menunggu, ditolak, breakdown per jalur, dan progress kuota. |
| `/admin/verifikasi` | `VerifikasiPage` | Daftar seluruh pendaftar, pencarian & filter (bottom sheet di mobile), preview dokumen Google Drive (gambar & PDF), aksi **Verifikasi**, **Tolak (dengan alasan)**, **Hapus Dokumen satuan**, dan **Hapus Data Pendaftar** (otomatis membersihkan folder/file di Google Drive). |
| `/admin/dokumen` | `DokumenPage` | **Manajemen Jenis Dokumen Dinamis:** (1) Tambah/hapus jenis dokumen & toggle sifat Wajib/Opsional, (2) 4 tab terpisah per jalur (**Domisili**, **Prestasi**, **Afirmasi**, **Mutasi**) menampilkan seluruh jenis dokumen dengan switch toggle aktif/nonaktif per jalur. |
| `/admin/antrian` | `QueueManagementPage` | Manajemen daftar ulang dan kontrol pemanggilan antrian (panggil, hadir, selesai, lewat) yang langsung terhubung ke `/display` dan `/status`. |
| `/admin/pengumuman` | `AnnouncementPage` | 2 tab: CRUD **Pengumuman Resmi** yang tampil di `/info`, serta pengelolaan status **Kelulusan** pendaftar. |
| `/admin/laporan` | `LaporanPage` | Rekap statistik gender, jalur, asal sekolah dengan toggle tampilan Card/Tabel untuk mobile. |
| `/admin/sistem` | `SystemStatePage` | Pengaturan tahapan periode SPMB (`pendaftaran_dibuka` s/d `spmb_selesai`), **Toggle ON/OFF per Jalur Masuk**, pengaturan kuota & jadwal, serta form **Ganti PIN Admin**. |

---

## 4. Spesifikasi Detail Formulir 7 Langkah (`/daftar`)

1. **Step 1 — Data Diri (`StepDataDiri.tsx`):**
   - Nama lengkap, NISN (10 digit), NIK (16 digit), No. KK (16 digit), tempat & tanggal lahir, jenis kelamin, agama, alamat lengkap (RT/RW/Desa/Kecamatan/Kabupaten/Provinsi), asal sekolah SD/MI, dan No. HP aktif (`08xxx`).
2. **Step 2 — Kondisi Keluarga (`StepKondisiKeluarga.tsx`):**
   - Status Ayah & Ibu (Hidup / Meninggal / Tidak Diketahui), tinggal bersama, dan apakah memiliki Wali.
3. **Step 3 — Data Orang Tua (`StepDataOrangTua.tsx`):**
   - Tampil dinamis mengikuti Step 2 (Ayah / Ibu / Wali).
   - **Logika Pekerjaan & Penghasilan:**
     - Jika pekerjaan dipilih **`Tidak Bekerja`** → kolom **Penghasilan/Bulan** otomatis ditutup/disembunyikan dan disimpan sebagai `"Tidak Berpenghasilan"`.
     - Jika pekerjaan dipilih **`Lainnya`** → muncul kolom teks wajib (**Tuliskan Pekerjaan**) untuk diisi bebas oleh siswa.
4. **Step 4 — Pilih Jalur (`StepJalur.tsx`):**
   - Menampilkan 4 jalur (**Domisili**, **Prestasi**, **Afirmasi**, **Mutasi**) dengan status buka/tutup live dari `system_settings.active_jalur`. Jalur yang dimatikan admin otomatis terkunci (`Ditutup`).
   - **Jalur Domisili** memiliki 2 metode penentuan jarak + pop-up kecil panduan (*Cara Menentukan Jarak*):
     1. **Pinpoint Maps (`DomisiliMapPicker.tsx`):** Pin sekolah terkunci di peta; siswa tap peta / geser pin merah / klik **Gunakan Lokasi Saya (GPS)** (tersedia mode **Peta ↔ Satelit**); jarak dihitung otomatis dengan rumus Haversine beserta koordinat rumah.
     2. **Tulis Manual:** Input teks jarak rumah ke sekolah secara manual.
   - **Jalur Prestasi:** Jenis kejuaraan, peringkat, dan tingkat.
   - **Jalur Afirmasi:** Jenis bantuan sosial (KIP/PKH/SKTM) & nomor kartu.
   - **Jalur Mutasi:** Alasan pindah & daerah asal.
5. **Step 5 — Upload Dokumen (`StepDokumen.tsx`):**
   - Daftar dokumen dimuat dinamis dari tabel `document_types` sesuai **jalur yang dipilih siswa** di Step 4, dipisahkan otomatis menjadi **Dokumen Wajib** dan **Dokumen Pendukung (Opsional)**.
   - Setiap slot dokumen memiliki 2 tombol:
     - **Scan (`DocumentScannerModal.tsx` + `docScanner.ts`):** Kamera live (belakang/depan + opsi pilih dari Galeri), deteksi tepi awal & crop 4 sudut interaktif dengan **kaca pembesar (*magnifier loupe*)** + putar 90°, perspective warp (homografi 3×3 + bilinear interpolation), dan 4 filter CamScanner (**Magic Color**, **Asli**, **Abu Tajam**, **Hitam Putih**).
     - **File:** Unggah langsung gambar (otomatis kompres ≤ 2 MB) atau PDF (batas aman maksimal **5 MB**).
   - Metadata hasil upload (`file_id`, `file_url`, `file_name`) disimpan ke `useWizardStore.uploadedDocs`.
6. **Step 6 — Review (`StepReview.tsx`):**
   - Menampilkan ringkasan seluruh isian formulir dan daftar dokumen terunggah (hanya dokumen yang aktif pada jalur terpilih).
7. **Step 7 — Submit (`StepSubmit.tsx`):**
   - Mengirim seluruh data + dokumen secara **atomik** melalui RPC `submit_registration`.
   - Memfilter dokumen sesuai jalur aktif & membersihkan file sisa dari jalur lama di Drive (best-effort) jika siswa sempat berpindah jalur.
   - Menghasilkan nomor pendaftaran unik (`SPMB-2027-0001`, dst.) via Postgres `SEQUENCE`, menampilkan kartu nomor pendaftaran + tombol salin, menyimpan nomor terakhir agar menu **Cek Status** langsung terisi, dan menyediakan tombol **Daftar Peserta Lain**.

---

## 5. Skema Database & RPC Supabase (`migration.sql`)

### Tabel Utama
| Tabel | Fungsi |
|---|---|
| `public.admin_config` | Menyimpan PIN admin (`id = 1`, default `'123456'`). **Tidak diberi GRANT/policy publik** agar tidak bisa di-SELECT langsung dari client. |
| `public.system_settings` | Pengaturan tahun ajaran, tahapan (`state`), kuota (`registration_quota`), `active_jalur` (`TEXT[]`), serta jadwal pendaftaran & daftar ulang. |
| `public.document_types` | Master jenis dokumen dinamis (`code`, `label`, `hint`, `is_required`, `is_active`, `jalur_allowed TEXT[]`, `sort_order`). |
| `public.registrations` | Data pendaftar (`registration_number`, `nama_lengkap`, `nisn`, `no_hp`, `status`, JSONB data formulir). Constraint `UNIQUE (nisn, academic_year)` mencegah duplikasi pendaftaran. |
| `public.dokumen` | Daftar berkas per pendaftar (`registration_id`, `type`, `file_name`, `file_id`, `file_url`, `status`). Bebas constraint `CHECK` statis sehingga mendukung tipe dokumen dinamis. |
| `public.kelulusan` | Status kelulusan (`lulus` / `tidak_lulus` / `belum_diumumkan`), jadwal, lokasi, dan persyaratan daftar ulang. |
| `public.daftar_ulang` | Jadwal tanggal, jam kedatangan, nomor antrian, dan status kehadiran daftar ulang. |
| `public.antrian` | Antrian live untuk layar display (`/display`) & halaman cek status (`/status`). |
| `public.announcements` | Pengumuman resmi sekolah yang ditampilkan pada halaman `/info`. |

### Fungsi RPC (`SECURITY DEFINER`)
- `verify_admin_pin(pin_input TEXT) → BOOLEAN`
- `change_admin_pin(old_pin TEXT, new_pin TEXT) → JSON`
- `submit_registration(p_academic_year, p_data_diri, p_kondisi_keluarga, p_data_orang_tua, p_jalur_data, p_dokumen) → JSON` — Validasi status sistem & `active_jalur`, cek duplikasi NISN, generate nomor urut atomik via `public.registration_seq`, insert `registrations` + `dokumen` dalam 1 transaksi.
- `lookup_registration_status(search_query TEXT) → JSON` — Pencarian tepat berdasarkan Nomor Pendaftaran, NISN, atau No. HP lokal (otomatis normalisasi `628...` / `08...`), mengembalikan data pendaftaran, dokumen, kelulusan, daftar ulang, dan antrian.

---

## 6. Integrasi Google Apps Script (`gas/Upload.gs`)

- **Endpoint:** Web App GAS (*Execute as: Me*, *Who has access: Anyone*) diakses via `POST` dengan body `text/plain` untuk menghindari CORS preflight.
- **Struktur Folder Google Drive:**
  ```text
  Siswa Baru/
  └── 2027-2028/
      └── [Nama Lengkap] - [NISN]/
          └── NamaLengkap_kode_dokumen.jpg
  ```
- **Aksi yang didukung:**
  - Upload default (otomatis menimpa/trash file lama dengan `kode_dokumen` yang sama apapun ekstensinya `.jpg`/`.png`/`.pdf`).
  - `action: 'delete'` — hapus 1 file berdasarkan `fileId`.
  - `action: 'deleteFolder'` — hapus seluruh folder siswa berdasarkan `namaLengkap`, `nisn`, dan `academicYear`.

---

## 7. Struktur Direktori Proyek

```text
SPMB-v2/
├── gas/Upload.gs                      # Script Google Apps Script (Google Drive)
├── public/
│   ├── BG.svg                         # Pola background edukasi halaman depan
│   └── logo.png                       # Logo SMPN 2 Kusan Hilir
├── src/
│   ├── components/
│   │   ├── SplashScreen.tsx           # Animasi preloader
│   │   ├── DocumentScannerModal.tsx   # Modal In-Web Scanner (Kamera, 4-Corner Crop, Filter)
│   │   ├── DomisiliMapPicker.tsx      # Peta Leaflet Pinpoint Rumah vs Sekolah (Haversine)
│   │   └── admin/
│   │       └── DocumentTypesManager.tsx # CRUD jenis dokumen & tab toggle per jalur
│   ├── hooks/
│   │   ├── useAdminData.ts            # Stats, settings, registrations, delete doc/reg
│   │   └── useDocumentTypes.ts        # CRUD & filter jenis dokumen dinamis
│   ├── layouts/
│   │   ├── PesertaLayout.tsx          # Layout portal siswa (bottom nav hidden di mobile)
│   │   └── AdminLayout.tsx            # Layout panel admin (Sidebar desktop / Bottom nav mobile)
│   ├── lib/
│   │   ├── supabase.ts                # Client Supabase (mendukung Publishable & Anon Key)
│   │   ├── adminAuth.ts               # Verifikasi & ganti PIN admin
│   │   ├── gas.ts                     # Upload, delete file, delete folder ke GAS
│   │   ├── docScanner.ts              # Homography perspective warp & 4 filter CamScanner
│   │   └── utils.ts                   # Kompresi gambar & helper format
│   ├── pages/
│   │   ├── DisplayScreen.tsx          # Layar antrian publik (/display)
│   │   ├── NotFoundPage.tsx           # 404
│   │   ├── peserta/
│   │   │   ├── HomePage.tsx           # Halaman menu utama setelah preloader (Google Stitch UI)
│   │   │   ├── WizardPage.tsx         # Container wizard 7 langkah
│   │   │   ├── StatusPage.tsx         # Cek status terpadu (No. Daftar / NISN / No. HP)
│   │   │   ├── InfoPage.tsx           # Info SPMB, status jalur, & pengumuman dinamis
│   │   │   └── wizard/                # StepDataDiri, StepKondisiKeluarga, StepDataOrangTua,
│   │   │                              # StepJalur, StepDokumen, StepReview, StepSubmit
│   │   └── admin/
│   │       ├── AdminPinPage.tsx       # Gerbang PIN admin (/admin/login)
│   │       ├── Dashboard.tsx          # Dashboard statistik (/admin)
│   │       ├── VerifikasiPage.tsx     # Verifikasi berkas & hapus data (/admin/verifikasi)
│   │       ├── DokumenPage.tsx        # Tab pengaturan dokumen (/admin/dokumen)
│   │       ├── QueueManagementPage.tsx# Manajemen antrian (/admin/antrian)
│   │       ├── AnnouncementPage.tsx   # Pengumuman & kelulusan (/admin/pengumuman)
│   │       ├── LaporanPage.tsx        # Rekap statistik (/admin/laporan)
│   │       └── SystemStatePage.tsx    # Status sistem, toggle jalur, kuota, & ganti PIN (/admin/sistem)
│   ├── providers/SystemProvider.tsx   # Sync realtime system_settings & active_jalur
│   ├── router/index.tsx               # Definisi seluruh route
│   ├── store/index.ts                 # Zustand stores (admin, system, wizard)
│   └── types/index.ts                 # TypeScript interfaces
├── migration.sql                      # Skema SQL lengkap Supabase v2 (1 file utuh)
├── SETUP_GUIDE.md                     # Panduan setup Supabase, GAS, dan .env.local
├── PRD.md                             # Dokumen spesifikasi produk ini
├── CHANGELOG.md                       # Riwayat kronologis seluruh perubahan
└── .env.example                       # Template environment variables
```

---

## 8. Environment Variables (`.env.local`)

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # atau VITE_SUPABASE_ANON_KEY
VITE_GAS_UPLOAD_URL=https://script.google.com/macros/s/.../exec

# Opsional: override koordinat sekolah (default Dapodik: -3.609, 115.9203)
# VITE_SCHOOL_LAT=-3.609
# VITE_SCHOOL_LNG=115.9203

# Opsional: PIN fallback lokal jika Supabase belum diisi
# VITE_ADMIN_PIN=123456
```
