/** Reusable form field wrapper: label + input slot + error */
interface FormFieldProps {
  label: string
  error?: string
  children: React.ReactNode
  required?: boolean
}

export default function FormField({ label, error, children, required = true }: FormFieldProps) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label
        style={{
          display: 'block',
          fontSize: '0.8125rem',
          fontWeight: 500,
          color: '#334155',
          marginBottom: 6,
          lineHeight: 1.4,
        }}
      >
        {label}
        {required && <span style={{ color: '#dc2626', marginLeft: 4 }}>*</span>}
      </label>
      {children}
      {error && (
        <p style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: 4, fontWeight: 500, lineHeight: 1.4 }}>
          {error}
        </p>
      )}
    </div>
  )
}
