// Toggle.jsx
export function Toggle({ value, onChange }) {
  return (
    <div className={`toggle-track ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
      <div className="toggle-thumb" />
    </div>
  )
}

// Spinner.jsx
export function Spinner({ size = 16 }) {
  return (
    <div className="spinner" style={{
      width: size, height: size, borderRadius: '50%',
      border: `2px solid rgba(255,255,255,0.15)`,
      borderTopColor: '#a5b4fc', flexShrink: 0,
    }} />
  )
}

// PageHeader.jsx
export function PageHeader({ title, subtitle, action }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:24 }}>
      <div>
        <h1 style={{ fontSize:22, fontWeight:800, color:'#f0f0ff', letterSpacing:'-0.4px', margin:0 }}>{title}</h1>
        {subtitle && <p style={{ color:'#4a4a6a', fontSize:13.5, marginTop:4 }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

// Card.jsx
export function Card({ children, style = {}, className = '' }) {
  return <div className={`card ${className}`} style={{ padding:22, ...style }}>{children}</div>
}

// SectionTitle.jsx
export function SectionTitle({ children }) {
  return <div style={{ fontSize:11.5, fontWeight:700, color:'#3a3a5c', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:14 }}>{children}</div>
}
