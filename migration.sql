-- ============================================================
-- SPMB v2 SMPN 2 Kusan Hilir — Supabase Migration (Clean Setup)
-- Mode: Siswa Tanpa Login (Direct Form) + Admin PIN Sederhana
-- Jalankan SEKALI di: Supabase Dashboard → SQL Editor → New Query
-- ============================================================


-- ══════════════════════════════════════════════════════════════
-- 0. EXTENSIONS
-- ══════════════════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";


-- ══════════════════════════════════════════════════════════════
-- 1. KONFIGURASI PIN ADMIN (tidak bisa di-SELECT langsung dari client)
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.admin_config (
  id         INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pin        TEXT NOT NULL DEFAULT '123456',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- PIN default awal: 123456 (ganti lewat menu Admin → Sistem setelah setup)
INSERT INTO public.admin_config (id, pin)
VALUES (1, '123456')
ON CONFLICT (id) DO NOTHING;


-- ══════════════════════════════════════════════════════════════
-- 2. SYSTEM SETTINGS
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.system_settings (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  academic_year         TEXT NOT NULL DEFAULT '2027/2028',
  state                 TEXT NOT NULL DEFAULT 'pendaftaran_dibuka'
                          CHECK (state IN (
                            'pendaftaran_dibuka','pendaftaran_ditutup',
                            'verifikasi','pengumuman_kelulusan',
                            'daftar_ulang','spmb_selesai'
                          )),
  registration_quota          INTEGER NOT NULL DEFAULT 160,
  active_jalur                TEXT[] NOT NULL DEFAULT ARRAY['domisili','prestasi','afirmasi','mutasi'],
  student_upload_enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  verification_daily_quota    INTEGER NOT NULL DEFAULT 0,
  re_registration_daily_quota INTEGER NOT NULL DEFAULT 0,
  wa_auto_enabled             BOOLEAN NOT NULL DEFAULT FALSE,
  registration_start          TIMESTAMPTZ,
  registration_end            TIMESTAMPTZ,
  verification_start          TIMESTAMPTZ,
  verification_end            TIMESTAMPTZ,
  verification_hours          TEXT NOT NULL DEFAULT '08.00 - 12.00 WITA',
  re_registration_start       TIMESTAMPTZ,
  re_registration_end         TIMESTAMPTZ,
  re_registration_hours       TEXT NOT NULL DEFAULT '08.00 - 12.00 WITA',
  updated_at                  TIMESTAMPTZ DEFAULT NOW(),
  updated_by                  TEXT DEFAULT 'admin'
);

ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS active_jalur TEXT[] NOT NULL DEFAULT ARRAY['domisili','prestasi','afirmasi','mutasi'];
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS student_upload_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS verification_daily_quota INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS re_registration_daily_quota INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS wa_auto_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS verification_start TIMESTAMPTZ;
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS verification_end TIMESTAMPTZ;
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS verification_hours TEXT NOT NULL DEFAULT '08.00 - 12.00 WITA';
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS re_registration_hours TEXT NOT NULL DEFAULT '08.00 - 12.00 WITA';

-- Seed 1 baris awal hanya jika tabel masih kosong
INSERT INTO public.system_settings (academic_year, state, registration_quota)
SELECT '2027/2028', 'pendaftaran_dibuka', 160
WHERE NOT EXISTS (SELECT 1 FROM public.system_settings);


-- ══════════════════════════════════════════════════════════════
-- 3. REGISTRATIONS (tanpa user_id / tanpa login siswa)
-- ══════════════════════════════════════════════════════════════
CREATE SEQUENCE IF NOT EXISTS public.registration_seq START 1;

CREATE TABLE IF NOT EXISTS public.registrations (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  academic_year       TEXT NOT NULL DEFAULT '2027/2028',
  registration_number TEXT UNIQUE NOT NULL,
  nama_lengkap        TEXT NOT NULL,
  nisn                TEXT NOT NULL,
  no_hp               TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'submitted'
                        CHECK (status IN ('draft','submitted','verified','rejected')),

  -- Data formulir (JSONB)
  data_diri           JSONB NOT NULL,
  kondisi_keluarga    JSONB,
  data_orang_tua      JSONB,
  jalur_data          JSONB,

  -- Timestamps & audit
  submitted_at        TIMESTAMPTZ DEFAULT NOW(),
  verified_at         TIMESTAMPTZ,
  verified_by         TEXT,
  rejection_reason    TEXT,
  wa_log              JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW(),

  -- Cegah duplikasi NISN dalam satu tahun ajaran
  UNIQUE (nisn, academic_year)
);

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS wa_log JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_registrations_number ON public.registrations (registration_number);
CREATE INDEX IF NOT EXISTS idx_registrations_nisn   ON public.registrations (nisn);
CREATE INDEX IF NOT EXISTS idx_registrations_no_hp  ON public.registrations (no_hp);
CREATE INDEX IF NOT EXISTS idx_registrations_status ON public.registrations (status);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS registrations_updated_at ON public.registrations;
CREATE TRIGGER registrations_updated_at
  BEFORE UPDATE ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();


-- ══════════════════════════════════════════════════════════════
-- 4. JENIS DOKUMEN DINAMIS (diatur bebas dari Panel Admin)
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.document_types (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code          TEXT UNIQUE NOT NULL,
  label         TEXT NOT NULL,
  hint          TEXT DEFAULT '',
  is_required   BOOLEAN NOT NULL DEFAULT TRUE,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  jalur_allowed TEXT[] NOT NULL DEFAULT ARRAY['domisili','prestasi','afirmasi','mutasi'],
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Seed jenis dokumen bawaan (hanya jika belum ada)
INSERT INTO public.document_types (code, label, hint, is_required, is_active, jalur_allowed, sort_order)
VALUES
  ('pas_foto',            'Pas Foto',             '3x4 cm, latar merah/biru, format JPG/PNG',                   TRUE,  TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 1),
  ('kk',                  'Kartu Keluarga (KK)',  'Scan/foto jelas seluruh bagian',                             TRUE,  TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 2),
  ('akta_kelahiran',      'Akta Kelahiran',       'Scan/foto jelas',                                            TRUE,  TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 3),
  ('skl_ijazah',          'Ijazah / SKL SD/MI',   'Scan halaman depan & belakang',                              TRUE,  TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 4),
  ('rapor',               'Rapor Kelas 4, 5, 6',  'Halaman nilai semester ganjil & genap',                      TRUE,  TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 5),
  ('sertifikat_prestasi', 'Sertifikat Prestasi',  'Piagam/sertifikat kejuaraan jalur prestasi',                 FALSE, TRUE, ARRAY['prestasi'],                                6),
  ('dokumen_jalur',       'Dokumen Jalur Khusus', 'KIP/PKH/SKTM atau surat tugas pindah orang tua',             FALSE, TRUE, ARRAY['afirmasi','mutasi'],                       7),
  ('ktp_ayah',            'KTP Ayah',             'Jika ayah masih hidup',                                      FALSE, TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 8),
  ('ktp_ibu',             'KTP Ibu',              'Jika ibu masih hidup',                                       FALSE, TRUE, ARRAY['domisili','prestasi','afirmasi','mutasi'], 9)
ON CONFLICT (code) DO NOTHING;


-- ══════════════════════════════════════════════════════════════
-- 5. DOKUMEN (termasuk file_id Google Drive, mendukung tipe dinamis)
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.dokumen (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  type            TEXT NOT NULL,
  file_name       TEXT NOT NULL,
  file_id         TEXT,
  file_url        TEXT,
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','approved','rejected')),
  created_at      TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (registration_id, type)
);

-- Pastikan batasan CHECK lama dilepas jika tabel dokumen sudah ada sebelumnya
ALTER TABLE public.dokumen DROP CONSTRAINT IF EXISTS dokumen_type_check;

CREATE INDEX IF NOT EXISTS idx_dokumen_reg_id ON public.dokumen (registration_id);


-- ══════════════════════════════════════════════════════════════
-- 5. KELULUSAN
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kelulusan (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  registration_id     UUID NOT NULL UNIQUE REFERENCES public.registrations(id) ON DELETE CASCADE,
  status              TEXT NOT NULL DEFAULT 'belum_diumumkan'
                        CHECK (status IN ('lulus','tidak_lulus','belum_diumumkan')),
  jadwal_daftar_ulang TEXT,
  jam_kedatangan      TEXT,
  lokasi              TEXT,
  persyaratan         TEXT[],
  created_at          TIMESTAMPTZ DEFAULT NOW()
);


-- ══════════════════════════════════════════════════════════════
-- 6. DAFTAR ULANG
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.daftar_ulang (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  registration_id  UUID NOT NULL UNIQUE REFERENCES public.registrations(id) ON DELETE CASCADE,
  jadwal_tanggal   DATE,
  jam_kedatangan   TEXT,
  nomor_antrian    TEXT,
  status_kehadiran TEXT NOT NULL DEFAULT 'belum_hadir'
                     CHECK (status_kehadiran IN ('belum_hadir','hadir','selesai')),
  waktu_hadir      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);


-- ══════════════════════════════════════════════════════════════
-- 7. ANTRIAN (untuk Layar Display, Verifikasi Berkas & Daftar Ulang Realtime)
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.antrian (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  queue_type       TEXT NOT NULL DEFAULT 'daftar_ulang'
                     CHECK (queue_type IN ('verifikasi','daftar_ulang')),
  daftar_ulang_id  UUID REFERENCES public.daftar_ulang(id) ON DELETE CASCADE,
  registration_id  UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  nomor_antrian    TEXT NOT NULL,
  nama_peserta     TEXT NOT NULL,
  jadwal_tanggal   DATE,
  jam_kedatangan   TEXT,
  status           TEXT NOT NULL DEFAULT 'menunggu'
                     CHECK (status IN ('menunggu','dipanggil','hadir','selesai','lewat')),
  call_time        TIMESTAMPTZ,
  finish_time      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.antrian
  ADD COLUMN IF NOT EXISTS queue_type TEXT NOT NULL DEFAULT 'daftar_ulang';
ALTER TABLE public.antrian
  ADD COLUMN IF NOT EXISTS jadwal_tanggal DATE;
ALTER TABLE public.antrian
  ADD COLUMN IF NOT EXISTS jam_kedatangan TEXT;
ALTER TABLE public.antrian
  ALTER COLUMN daftar_ulang_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_antrian_type_reg ON public.antrian (queue_type, registration_id);


-- ══════════════════════════════════════════════════════════════
-- 8. PENGUMUMAN
-- ══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.announcements (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title        TEXT NOT NULL,
  content      TEXT NOT NULL,
  type         TEXT NOT NULL DEFAULT 'info'
                 CHECK (type IN ('info','warning','success','urgent')),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  scheduled_at TIMESTAMPTZ,
  expires_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  created_by   TEXT DEFAULT 'admin'
);


-- ══════════════════════════════════════════════════════════════
-- 9. FUNGSI RPC (SECURITY DEFINER)
-- ══════════════════════════════════════════════════════════════

-- 9a. Normalisasi nomor HP ke format lokal 08xxx
CREATE OR REPLACE FUNCTION public.normalize_local_phone(raw_phone TEXT)
RETURNS TEXT AS $$
DECLARE
  digits TEXT;
BEGIN
  digits := regexp_replace(COALESCE(raw_phone, ''), '\D', '', 'g');
  IF left(digits, 2) = '62' THEN
    RETURN '0' || substr(digits, 3);
  ELSIF left(digits, 1) = '8' THEN
    RETURN '0' || digits;
  END IF;
  RETURN digits;
END;
$$ LANGUAGE plpgsql IMMUTABLE;


-- 9b. Verifikasi PIN Admin
CREATE OR REPLACE FUNCTION public.verify_admin_pin(pin_input TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  stored_pin TEXT;
BEGIN
  SELECT pin INTO stored_pin FROM public.admin_config WHERE id = 1;
  RETURN stored_pin IS NOT NULL AND trim(COALESCE(pin_input, '')) = stored_pin;
END;
$$;


-- 9c. Ganti PIN Admin (dari menu Admin → Sistem)
CREATE OR REPLACE FUNCTION public.change_admin_pin(old_pin TEXT, new_pin TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  stored_pin TEXT;
  clean_new  TEXT;
BEGIN
  SELECT pin INTO stored_pin FROM public.admin_config WHERE id = 1;
  IF stored_pin IS NULL OR trim(COALESCE(old_pin, '')) <> stored_pin THEN
    RETURN json_build_object('success', false, 'error', 'PIN lama tidak sesuai');
  END IF;

  clean_new := trim(COALESCE(new_pin, ''));
  IF length(clean_new) < 4 THEN
    RETURN json_build_object('success', false, 'error', 'PIN baru minimal 4 karakter');
  END IF;

  UPDATE public.admin_config
  SET pin = clean_new, updated_at = NOW()
  WHERE id = 1;

  RETURN json_build_object('success', true);
END;
$$;


-- 9d. Submit Pendaftaran + Dokumen secara atomik (aman dari bentrok nomor urut)
CREATE OR REPLACE FUNCTION public.submit_registration(
  p_academic_year    TEXT,
  p_data_diri        JSONB,
  p_kondisi_keluarga JSONB,
  p_data_orang_tua   JSONB,
  p_jalur_data       JSONB,
  p_dokumen          JSONB DEFAULT '[]'::jsonb
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_state        TEXT;
  v_active_jalur TEXT[];
  v_jalur        TEXT;
  v_seq          BIGINT;
  v_nomor        TEXT;
  v_nama         TEXT;
  v_nisn         TEXT;
  v_no_hp        TEXT;
  v_reg_id       UUID;
  v_existing_no  TEXT;
  v_doc          JSONB;
BEGIN
  -- 1. Pastikan pendaftaran & jalur yang dipilih sedang dibuka
  SELECT state, active_jalur INTO v_state, v_active_jalur FROM public.system_settings LIMIT 1;
  IF v_state IS NOT NULL AND v_state <> 'pendaftaran_dibuka' THEN
    RETURN json_build_object('success', false, 'error', 'Pendaftaran saat ini sedang ditutup.');
  END IF;

  v_jalur := lower(trim(COALESCE(p_jalur_data ->> 'jalur', '')));
  IF v_active_jalur IS NOT NULL AND v_jalur <> '' AND NOT (v_jalur = ANY(v_active_jalur)) THEN
    RETURN json_build_object('success', false, 'error', 'Jalur ' || initcap(v_jalur) || ' saat ini sedang ditutup.');
  END IF;

  -- 2. Ekstrak identitas utama
  v_nama  := trim(COALESCE(p_data_diri ->> 'nama_lengkap', ''));
  v_nisn  := regexp_replace(COALESCE(p_data_diri ->> 'nisn', ''), '\D', '', 'g');
  v_no_hp := public.normalize_local_phone(p_data_diri ->> 'no_hp');

  IF v_nama = '' OR v_nisn = '' OR v_no_hp = '' THEN
    RETURN json_build_object('success', false, 'error', 'Nama lengkap, NISN, dan No. HP wajib diisi.');
  END IF;

  -- 3. Cek duplikasi NISN di tahun ajaran yang sama
  SELECT registration_number INTO v_existing_no
  FROM public.registrations
  WHERE nisn = v_nisn AND academic_year = p_academic_year
  LIMIT 1;

  IF v_existing_no IS NOT NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'NISN ' || v_nisn || ' sudah terdaftar dengan nomor ' || v_existing_no || '. Silakan cek di menu Cek Status.'
    );
  END IF;

  -- 4. Generate nomor pendaftaran atomik (SPMB-001, SPMB-002, dst.)
  v_seq   := nextval('public.registration_seq');
  v_nomor := 'SPMB-' || CASE
    WHEN v_seq < 1000 THEN lpad(v_seq::TEXT, 3, '0')
    ELSE v_seq::TEXT
  END;

  -- 5. Simpan data registrasi
  INSERT INTO public.registrations (
    academic_year,
    registration_number,
    nama_lengkap,
    nisn,
    no_hp,
    status,
    data_diri,
    kondisi_keluarga,
    data_orang_tua,
    jalur_data,
    submitted_at
  )
  VALUES (
    COALESCE(p_academic_year, '2027/2028'),
    v_nomor,
    v_nama,
    v_nisn,
    v_no_hp,
    'submitted',
    p_data_diri,
    p_kondisi_keluarga,
    p_data_orang_tua,
    p_jalur_data,
    NOW()
  )
  RETURNING id INTO v_reg_id;

  -- 6. Simpan seluruh dokumen yang sudah diunggah ke Google Drive
  IF p_dokumen IS NOT NULL AND jsonb_typeof(p_dokumen) = 'array' THEN
    FOR v_doc IN SELECT * FROM jsonb_array_elements(p_dokumen)
    LOOP
      INSERT INTO public.dokumen (
        registration_id,
        type,
        file_name,
        file_id,
        file_url,
        status
      )
      VALUES (
        v_reg_id,
        v_doc ->> 'type',
        COALESCE(v_doc ->> 'file_name', v_doc ->> 'type'),
        v_doc ->> 'file_id',
        v_doc ->> 'file_url',
        'pending'
      )
      ON CONFLICT (registration_id, type) DO UPDATE SET
        file_name = EXCLUDED.file_name,
        file_id   = EXCLUDED.file_id,
        file_url  = EXCLUDED.file_url,
        status    = 'pending';
    END LOOP;
  END IF;

  RETURN json_build_object(
    'success', true,
    'id', v_reg_id,
    'registration_number', v_nomor
  );
END;
$$;


-- 9e. Cek Status Siswa tanpa login (cari berdasarkan No. Pendaftaran / NISN / No. HP)
CREATE OR REPLACE FUNCTION public.lookup_registration_status(search_query TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean  TEXT;
  v_digits TEXT;
  v_phone  TEXT;
  v_result JSON;
BEGIN
  v_clean  := trim(COALESCE(search_query, ''));
  v_digits := regexp_replace(v_clean, '\D', '', 'g');
  v_phone  := public.normalize_local_phone(v_clean);

  IF v_clean = '' THEN
    RETURN '[]'::json;
  END IF;

  SELECT COALESCE(
    json_agg(
      json_build_object(
        'id',                  r.id,
        'academic_year',       r.academic_year,
        'registration_number', r.registration_number,
        'nama_lengkap',        r.nama_lengkap,
        'nisn',                r.nisn,
        'no_hp',               r.no_hp,
        'status',              r.status,
        'data_diri',           r.data_diri,
        'jalur_data',          r.jalur_data,
        'submitted_at',        r.submitted_at,
        'verified_at',         r.verified_at,
        'rejection_reason',    r.rejection_reason,
        'created_at',          r.created_at,
        'dokumen', COALESCE((
          SELECT json_agg(
            json_build_object(
              'id',        d.id,
              'type',      d.type,
              'file_name', d.file_name,
              'file_url',  d.file_url,
              'status',    d.status
            ) ORDER BY d.created_at ASC
          )
          FROM public.dokumen d
          WHERE d.registration_id = r.id
        ), '[]'::json),
        'kelulusan', (
          SELECT row_to_json(k.*)
          FROM public.kelulusan k
          WHERE k.registration_id = r.id
          LIMIT 1
        ),
        'daftar_ulang', (
          SELECT row_to_json(du.*)
          FROM public.daftar_ulang du
          WHERE du.registration_id = r.id
          LIMIT 1
        ),
        'antrian_verifikasi', (
          SELECT row_to_json(av.*)
          FROM public.antrian av
          WHERE av.registration_id = r.id
            AND av.queue_type = 'verifikasi'
          ORDER BY av.created_at DESC
          LIMIT 1
        ),
        'antrian', (
          SELECT row_to_json(a.*)
          FROM public.antrian a
          WHERE a.registration_id = r.id
            AND a.queue_type = 'daftar_ulang'
          ORDER BY a.created_at DESC
          LIMIT 1
        )
      ) ORDER BY r.created_at DESC
    ),
    '[]'::json
  ) INTO v_result
  FROM public.registrations r
  WHERE
    upper(r.registration_number) = upper(v_clean)
    OR (v_digits <> '' AND r.nisn = v_digits)
    OR (v_phone <> '' AND length(v_phone) >= 9 AND r.no_hp = v_phone);

  RETURN v_result;
END;
$$;


-- 9f. Reset counter nomor pendaftaran / antrian (dilindungi PIN Admin)
CREATE OR REPLACE FUNCTION public.reset_registration_counter(
  pin_input  TEXT,
  start_from INT DEFAULT 1,
  clear_data BOOLEAN DEFAULT FALSE
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start      INT := COALESCE(start_from, 1);
  v_next_nomor TEXT;
  v_conflict   BOOLEAN := FALSE;
BEGIN
  -- 1. Verifikasi PIN Admin
  IF NOT public.verify_admin_pin(pin_input) THEN
    RETURN json_build_object('success', false, 'error', 'PIN Admin tidak sesuai.');
  END IF;

  IF v_start < 1 THEN
    RETURN json_build_object('success', false, 'error', 'Nomor awal minimal 1.');
  END IF;

  v_next_nomor := 'SPMB-' || CASE
    WHEN v_start < 1000 THEN lpad(v_start::TEXT, 3, '0')
    ELSE v_start::TEXT
  END;

  -- 2. Hapus data simulasi jika diminta, atau cek bentrok jika hanya reset counter
  IF clear_data THEN
    TRUNCATE TABLE
      public.antrian,
      public.daftar_ulang,
      public.kelulusan,
      public.dokumen,
      public.registrations
    RESTART IDENTITY CASCADE;
  ELSE
    SELECT EXISTS(
      SELECT 1 FROM public.registrations WHERE registration_number = v_next_nomor
    ) INTO v_conflict;

    IF v_conflict THEN
      RETURN json_build_object(
        'success', false,
        'error', 'Nomor ' || v_next_nomor || ' sudah dipakai pendaftar yang ada. Gunakan nomor awal lebih besar atau pilih mode hapus data simulasi.'
      );
    END IF;
  END IF;

  -- 3. Set nilai sequence berikutnya (is_called = false agar nextval() langsung mengembalikan v_start)
  PERFORM setval('public.registration_seq', v_start, false);

  RETURN json_build_object(
    'success', true,
    'next_number', v_next_nomor,
    'cleared', clear_data
  );
END;
$$;


-- 9g. Input pendaftaran manual / offline oleh panitia (tetap memakai sequence SPMB-001, tidak terblokir status tutup)
CREATE OR REPLACE FUNCTION public.admin_create_registration(
  p_academic_year    TEXT,
  p_data_diri        JSONB,
  p_kondisi_keluarga JSONB DEFAULT NULL,
  p_data_orang_tua   JSONB DEFAULT NULL,
  p_jalur_data       JSONB DEFAULT NULL,
  p_status           TEXT  DEFAULT 'submitted'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq         BIGINT;
  v_nomor       TEXT;
  v_nama        TEXT;
  v_nisn        TEXT;
  v_no_hp       TEXT;
  v_status      TEXT;
  v_reg_id      UUID;
  v_existing_no TEXT;
BEGIN
  v_nama  := trim(COALESCE(p_data_diri ->> 'nama_lengkap', ''));
  v_nisn  := regexp_replace(COALESCE(p_data_diri ->> 'nisn', ''), '\D', '', 'g');
  v_no_hp := public.normalize_local_phone(p_data_diri ->> 'no_hp');
  v_status := CASE WHEN p_status = 'verified' THEN 'verified' ELSE 'submitted' END;

  IF v_nama = '' OR v_nisn = '' OR v_no_hp = '' THEN
    RETURN json_build_object('success', false, 'error', 'Nama lengkap, NISN, dan No. HP wajib diisi.');
  END IF;

  SELECT registration_number INTO v_existing_no
  FROM public.registrations
  WHERE nisn = v_nisn AND academic_year = COALESCE(p_academic_year, '2027/2028')
  LIMIT 1;

  IF v_existing_no IS NOT NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'NISN ' || v_nisn || ' sudah terdaftar dengan nomor ' || v_existing_no || '.'
    );
  END IF;

  v_seq   := nextval('public.registration_seq');
  v_nomor := 'SPMB-' || CASE
    WHEN v_seq < 1000 THEN lpad(v_seq::TEXT, 3, '0')
    ELSE v_seq::TEXT
  END;

  INSERT INTO public.registrations (
    academic_year,
    registration_number,
    nama_lengkap,
    nisn,
    no_hp,
    status,
    data_diri,
    kondisi_keluarga,
    data_orang_tua,
    jalur_data,
    submitted_at,
    verified_at,
    verified_by
  )
  VALUES (
    COALESCE(p_academic_year, '2027/2028'),
    v_nomor,
    v_nama,
    v_nisn,
    v_no_hp,
    v_status,
    p_data_diri,
    p_kondisi_keluarga,
    p_data_orang_tua,
    p_jalur_data,
    NOW(),
    CASE WHEN v_status = 'verified' THEN NOW() ELSE NULL END,
    CASE WHEN v_status = 'verified' THEN 'admin' ELSE NULL END
  )
  RETURNING id INTO v_reg_id;

  RETURN json_build_object(
    'success', true,
    'id', v_reg_id,
    'registration_number', v_nomor
  );
END;
$$;


-- Grant akses RPC & tabel operasional ke client (anon & authenticated)
-- (Tabel admin_config sengaja TIDAK diberi GRANT agar PIN hanya bisa dicek lewat RPC)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.system_settings,
  public.document_types,
  public.registrations,
  public.dokumen,
  public.kelulusan,
  public.daftar_ulang,
  public.antrian,
  public.announcements
TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.registration_seq TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.verify_admin_pin(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_admin_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_registration(TEXT, JSONB, JSONB, JSONB, JSONB, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_registration_status(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_registration_counter(TEXT, INT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_registration(TEXT, JSONB, JSONB, JSONB, JSONB, TEXT) TO anon, authenticated;


-- ══════════════════════════════════════════════════════════════
-- 10. ROW LEVEL SECURITY (RLS)
-- ══════════════════════════════════════════════════════════════

-- admin_config: blokir semua akses tabel langsung (hanya lewat RPC di atas)
ALTER TABLE public.admin_config ENABLE ROW LEVEL SECURITY;

-- Tabel operasional (UI admin dilindungi gerbang PIN)
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "system_settings: all access" ON public.system_settings;
CREATE POLICY "system_settings: all access" ON public.system_settings FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.document_types ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "document_types: all access" ON public.document_types;
CREATE POLICY "document_types: all access" ON public.document_types FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "registrations: all access" ON public.registrations;
CREATE POLICY "registrations: all access" ON public.registrations FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.dokumen ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dokumen: all access" ON public.dokumen;
CREATE POLICY "dokumen: all access" ON public.dokumen FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.kelulusan ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "kelulusan: all access" ON public.kelulusan;
CREATE POLICY "kelulusan: all access" ON public.kelulusan FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.daftar_ulang ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "daftar_ulang: all access" ON public.daftar_ulang;
CREATE POLICY "daftar_ulang: all access" ON public.daftar_ulang FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.antrian ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "antrian: all access" ON public.antrian;
CREATE POLICY "antrian: all access" ON public.antrian FOR ALL USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "announcements: all access" ON public.announcements;
CREATE POLICY "announcements: all access" ON public.announcements FOR ALL USING (TRUE) WITH CHECK (TRUE);


-- ══════════════════════════════════════════════════════════════
-- 11. REALTIME PUBLICATION (untuk Layar Antrian & Cek Status)
-- ══════════════════════════════════════════════════════════════
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.antrian;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.daftar_ulang;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END;
$$;
