import { useNavigate } from 'react-router-dom'
import {
  FileText,
  ArrowRight,
  SearchCheck,
  ChevronRight,
  Megaphone,
  Shield,
  Lock,
} from 'lucide-react'
import { useSystemStore, useWizardStore } from '@/store'

const STATE_PILL: Record<string, { label: string; wrap: string; dot: string }> = {
  pendaftaran_dibuka: {
    label: 'Pendaftaran Dibuka',
    wrap: 'bg-emerald-100/90 border-emerald-200/80 text-emerald-800',
    dot: 'bg-emerald-500 animate-pulse',
  },
  pendaftaran_ditutup: {
    label: 'Pendaftaran Ditutup',
    wrap: 'bg-amber-100/90 border-amber-200/80 text-amber-800',
    dot: 'bg-amber-500',
  },
  verifikasi: {
    label: 'Tahap Verifikasi',
    wrap: 'bg-blue-100/90 border-blue-200/80 text-blue-800',
    dot: 'bg-blue-500 animate-pulse',
  },
  pengumuman_kelulusan: {
    label: 'Pengumuman Kelulusan',
    wrap: 'bg-purple-100/90 border-purple-200/80 text-purple-800',
    dot: 'bg-purple-500 animate-pulse',
  },
  daftar_ulang: {
    label: 'Daftar Ulang',
    wrap: 'bg-sky-100/90 border-sky-200/80 text-sky-800',
    dot: 'bg-sky-500 animate-pulse',
  },
  spmb_selesai: {
    label: 'SPMB Selesai',
    wrap: 'bg-slate-200/90 border-slate-300/80 text-slate-700',
    dot: 'bg-slate-500',
  },
}

export default function HomePage() {
  const navigate = useNavigate()
  const { state, academicYear } = useSystemStore()
  const { completedSteps } = useWizardStore()

  const pill = STATE_PILL[state] ?? STATE_PILL.pendaftaran_dibuka
  const isOpen = state === 'pendaftaran_dibuka'
  const hasDraft = completedSteps.length > 0

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-between px-4 py-10 text-slate-800 antialiased selection:bg-blue-600 selection:text-white"
      style={{
        backgroundColor: '#e0f2fe',
        backgroundImage:
          'url("/BG.svg"), radial-gradient(circle at 50% 0%, #bae6fd 0%, #e0f2fe 45%, #f8fafc 100%)',
        backgroundRepeat: 'repeat, no-repeat',
        backgroundSize: '240px 240px, cover',
      }}
    >
      {/* Bagian Atas: Status Pill, Logo Sekolah, dan Judul */}
      <header className="w-full max-w-md flex flex-col items-center text-center mt-2">
        {/* Status Pill */}
        <div
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs font-semibold mb-6 shadow-xs backdrop-blur-xs ${pill.wrap}`}
        >
          <span className={`w-2 h-2 rounded-full ${pill.dot}`} />
          <span>
            {pill.label} • TA {academicYear}
          </span>
        </div>

        {/* Logo Sekolah */}
        <div className="w-20 h-20 rounded-2xl bg-white/95 shadow-md shadow-slate-900/5 border border-slate-200/70 flex items-center justify-center p-2.5 mb-5 overflow-hidden">
          <img
            src="/logo.png"
            alt="Logo SMP Negeri 2 Kusan Hilir"
            className="w-full h-full object-contain"
          />
        </div>

        {/* Judul Utama & Tagline */}
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          SPMB Online
        </h1>
        <p className="text-base font-semibold text-blue-700 mt-1">
          SMP Negeri 2 Kusan Hilir
        </p>
        <p className="text-sm text-slate-600 mt-2.5 max-w-xs leading-relaxed">
          Sistem Penerimaan Murid Baru — cepat, aman, dan tanpa biaya.
        </p>
      </header>

      {/* Bagian Tengah: 3 Kartu Menu Utama */}
      <main className="w-full max-w-md flex flex-col gap-3.5 my-8">
        {/* Card 1: Daftar (Primary) */}
        <button
          type="button"
          onClick={() => navigate('/daftar')}
          className={`group w-full text-left flex items-center justify-between p-5 rounded-2xl transition-all cursor-pointer active:scale-[0.99] ${
            isOpen
              ? 'bg-gradient-to-r from-blue-800 to-blue-600 text-white shadow-lg shadow-blue-900/15 hover:brightness-105'
              : 'bg-white/95 backdrop-blur-xs border border-slate-200/80 text-slate-800 shadow-xs hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                isOpen ? 'bg-white/15' : 'bg-red-50'
              }`}
            >
              {isOpen ? (
                <FileText className="w-6 h-6 text-white" />
              ) : (
                <Lock className="w-6 h-6 text-red-600" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  className={`text-base font-bold leading-snug ${
                    isOpen ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {hasDraft && isOpen ? 'Lanjutkan Pendaftaran' : 'Daftar'}
                </h2>
                {hasDraft && isOpen && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold text-white">
                    Draft
                  </span>
                )}
              </div>
              <p
                className={`text-xs mt-0.5 leading-normal ${
                  isOpen ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                {isOpen
                  ? 'Isi formulir data diri & unggah berkas pendaftaran'
                  : 'Formulir pendaftaran saat ini sedang ditutup'}
              </p>
            </div>
          </div>
          <ArrowRight
            className={`w-5 h-5 group-hover:translate-x-1 transition-transform shrink-0 ml-2 ${
              isOpen ? 'text-blue-100' : 'text-slate-400'
            }`}
          />
        </button>

        {/* Card 2: Cek Status Pendaftaran */}
        <button
          type="button"
          onClick={() => navigate('/status')}
          className="group w-full text-left flex items-center justify-between p-5 rounded-2xl bg-white/95 backdrop-blur-xs border border-slate-200/80 shadow-xs hover:border-blue-300 hover:shadow-md active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
              <SearchCheck className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                Cek Status Pendaftaran
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-normal">
                Cari via Nomor Pendaftaran, NISN, atau No. HP
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
        </button>

        {/* Card 3: Info Pendaftaran */}
        <button
          type="button"
          onClick={() => navigate('/info')}
          className="group w-full text-left flex items-center justify-between p-5 rounded-2xl bg-white/95 backdrop-blur-xs border border-slate-200/80 shadow-xs hover:border-purple-300 hover:shadow-md active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center shrink-0">
              <Megaphone className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                Info Pendaftaran
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-normal">
                Pengumuman resmi, jadwal, kuota, &amp; syarat dokumen
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
        </button>
      </main>

      {/* Bagian Bawah: Akses Panitia / Admin */}
      <footer className="text-center">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Panitia / Admin? Masuk di sini</span>
        </button>
      </footer>
    </div>
  )
}
