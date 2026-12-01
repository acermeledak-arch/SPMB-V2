import { Routes, Route, Navigate } from 'react-router-dom'
import { useAdminAuthStore } from '@/store'

// Layouts
import PesertaLayout from '@/layouts/PesertaLayout'
import AdminLayout   from '@/layouts/AdminLayout'

// Public / Peserta Pages (tanpa login)
import HomePage   from '@/pages/peserta/HomePage'
import WizardPage from '@/pages/peserta/WizardPage'
import StatusPage from '@/pages/peserta/StatusPage'
import InfoPage   from '@/pages/peserta/InfoPage'

// Admin Pages (akses via PIN)
import AdminPinPage        from '@/pages/admin/AdminPinPage'
import AdminDashboard      from '@/pages/admin/Dashboard'
import VerifikasiPage      from '@/pages/admin/VerifikasiPage'
import DokumenPage         from '@/pages/admin/DokumenPage'
import AnnouncementPage    from '@/pages/admin/AnnouncementPage'
import SystemStatePage     from '@/pages/admin/SystemStatePage'
import QueueManagementPage from '@/pages/admin/QueueManagementPage'
import LaporanPage         from '@/pages/admin/LaporanPage'

// Special Pages
import DisplayScreen from '@/pages/DisplayScreen'
import NotFoundPage  from '@/pages/NotFoundPage'

// ── Route Guard Admin (PIN) ──
function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAdminAuthStore()
  if (!isAdmin) return <Navigate to="/admin/login" replace />
  return <>{children}</>
}

export default function AppRoutes() {
  const { isAdmin } = useAdminAuthStore()

  return (
    <Routes>
      {/* ── Layar Antrian Publik (tanpa layout & tanpa auth) ── */}
      <Route path="/display" element={<DisplayScreen />} />

      {/* ── Gerbang PIN Admin ── */}
      <Route
        path="/admin/login"
        element={isAdmin ? <Navigate to="/admin" replace /> : <AdminPinPage />}
      />

      {/* ── Halaman Awal setelah Preloader (Pilih Menu Utama) ── */}
      <Route path="/" element={<HomePage />} />

      {/* ── Portal Siswa (tanpa login, dengan bottom navigation) ── */}
      <Route element={<PesertaLayout />}>
        <Route path="/daftar" element={<WizardPage />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/info"   element={<InfoPage />} />
      </Route>

      {/* ── Redirect link lama agar tidak 404 ── */}
      <Route path="/welcome"      element={<Navigate to="/" replace />} />
      <Route path="/beranda"      element={<Navigate to="/" replace />} />
      <Route path="/login"        element={<Navigate to="/admin/login" replace />} />
      <Route path="/register"     element={<Navigate to="/daftar" replace />} />
      <Route path="/kelulusan"    element={<Navigate to="/status" replace />} />
      <Route path="/daftar-ulang" element={<Navigate to="/status" replace />} />

      {/* ── Panel Admin (dilindungi PIN) ── */}
      <Route element={<AdminRoute><AdminLayout /></AdminRoute>}>
        <Route path="/admin"            element={<AdminDashboard />} />
        <Route path="/admin/verifikasi" element={<VerifikasiPage />} />
        <Route path="/admin/dokumen"    element={<DokumenPage />} />
        <Route path="/admin/pengumuman" element={<AnnouncementPage />} />
        <Route path="/admin/sistem"     element={<SystemStatePage />} />
        <Route path="/admin/antrian"    element={<QueueManagementPage />} />
        <Route path="/admin/laporan"    element={<LaporanPage />} />
      </Route>

      {/* ── 404 ── */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
