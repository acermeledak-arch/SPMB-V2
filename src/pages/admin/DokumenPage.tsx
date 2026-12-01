import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle, AlertCircle } from 'lucide-react'
import DocumentTypesManager from '@/components/admin/DocumentTypesManager'

function Toast({ msg, type, onClose }: { msg: string; type: 'success' | 'error'; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      onClick={onClose}
      style={{
        position: 'fixed',
        bottom: 84,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 300,
        background: type === 'success' ? '#15803d' : '#dc2626',
        color: '#ffffff',
        padding: '10px 16px',
        borderRadius: 10,
        fontSize: '0.8125rem',
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.18)',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
    >
      {type === 'success' ? <CheckCircle size={15} strokeWidth={1.75} /> : <AlertCircle size={15} strokeWidth={1.75} />}
      {msg}
    </motion.div>
  )
}

export default function DokumenPage() {
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc' }}>
      {/* Institutional Header */}
      <header className="spmb-header">
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '24px 20px' }}>
          <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 500 }}>
            Panel Panitia
          </p>
          <h1 style={{ color: '#ffffff', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
            Pengaturan dokumen
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.8125rem', marginTop: 4 }}>
            Kelola daftar jenis dokumen pendaftaran dan atur kelengkapannya pada setiap jalur masuk.
          </p>
        </div>
      </header>

      {/* Content */}
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 96px' }}>
        <DocumentTypesManager onToast={showToast} />
      </div>

      <AnimatePresence>
        {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      </AnimatePresence>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
