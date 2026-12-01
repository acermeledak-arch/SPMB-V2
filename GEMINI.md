# Project Rules & Unslop Guardrails — SPMB v2 SMPN 2 Kusan Hilir

Aturan ini **selalu berlaku** di workspace `SPMB-v2`, khususnya saat menggunakan skill `unslop` (`.agents/skills/unslop/SKILL.md`) atau melakukan revisi UI/UX.

---

## 1. Protokol Backup WAJIB Sebelum Mengubah File

Setiap kali akan memodifikasi file apa pun saat melakukan audit/polish UI (`unslop`) atau refactoring:

1. **Buat backup terlebih dahulu** sebelum satu baris kode pun diedit, dengan menjalankan:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\backup-files.ps1 -Label "<nama-sesi>" -Files @("src/path/file1.tsx", "src/path/file2.tsx")
   ```
2. Backup otomatis tersimpan di `_backups/<YYYYMMDD-HHmmss>_<nama-sesi>/` dengan struktur folder asli + file `MANIFEST.md`.
3. **Laporkan path folder backup** dan perintah restore (`.\scripts\restore-backup.ps1 -BackupDir "_backups/..."`) di ringkasan akhir kepada user agar setiap perubahan bisa dikembalikan kapan saja dalam 1 perintah.

---

## 2. Batasan (Guardrails) Khusus untuk Skill `unslop`

Saat menjalankan `unslop` pada proyek ini, **aturan berikut mengalahkan instruksi umum di `unslop/SKILL.md` jika terjadi konflik**:

1. **Pertahankan Identitas & Tema Warna Sekolah (Biru–Putih):**
   - Tetap gunakan aksen biru resmi sekolah (`#1a56db`, `#1e40af`, `#0284c7`) dengan latar putih / slate sangat terang (`#f8fafc`, `#f4f8ff`).
   - **DILARANG** mengganti palet ke dark mode, krem/oranye/cokelat, atau warna brand lain tanpa persetujuan eksplisit user.
2. **File yang Dilindungi (Jangan Diubah Tanpa Izin Eksplisit):**
   - `src/pages/peserta/HomePage.tsx` (desain Google Stitch + `public/BG.svg`).
   - `src/components/SplashScreen.tsx` (animasi preloader).
   - `public/logo.png` dan `public/BG.svg`.
3. **Gunakan Mode Polish (`Light Slop`) secara Default:**
   - Fokuskan perbaikan pada:
     - **Spacing:** konsisten pada grid `4px` (hapus angka ganjil/acak).
     - **Tipografi:** pertahankan `Plus Jakarta Sans` (display) + `Inter` (UI/body), rapikan skala ukuran, kurangi bold berlebihan (`700–900` hanya untuk angka metrik/judul utama), gunakan *sentence case* yang rapi (kurangi `UPPERCASE` berjarak lebar).
     - **Ikon & Emoji:** ganti emoji dekoratif (`⚠️`, `🔔`, `🗑️`, `🔑`, dll.) di label UI menjadi ikon garis seragam dari `lucide-react`.
     - **Permukaan & Kontras:** kurangi shadow berlebihan, border warna mencolok, dan gradient ramai pada chrome; pastikan kontras teks minimal `4.5:1`.
     - **Copy:** tetap gunakan Bahasa Indonesia yang jelas, ramah, resmi, tanpa tanda seru berlebihan.
4. **Dilarang Mengubah Logika Bisnis & Integrasi:**
   - Jangan mengubah kontrak data, query/RPC Supabase (`src/lib/supabase.ts`, `src/hooks/*`), Zustand store (`src/store/index.ts`), upload/hapus Google Drive (`src/lib/gas.ts`, `gas/Upload.gs`), engine CamScanner (`src/lib/docScanner.ts`), peta Domisili (`src/components/DomisiliMapPicker.tsx`), atau route di `src/router/index.tsx`.
5. **Audit & Konfirmasi Dulu Sebelum Edit Besar:**
   - Tampilkan dulu daftar temuan audit (*slop audit*) + rencana singkat halaman yang akan dipoles dan tunggu konfirmasi user sebelum melakukan perubahan besar (kecuali user langsung memerintahkan eksekusi).
6. **Tanpa Tooling Tambahan / Berbayar:**
   - Jangan menginstal library UI baru, jangan memanggil layanan generate gambar berbayar, dan jangan membuat story video kecuali diminta langsung oleh user.
7. **Verifikasi Wajib Setelah Edit:**
   - Jalankan `npx tsc -b` (atau `npm run build`) setelah seluruh perubahan selesai dan pastikan 0 error.
