import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from '../../store/index.js'
import OllamaStatus from '../ui/OllamaStatus.jsx'
import {
  LayoutDashboard, Briefcase, FileText, Bot, BarChart3,
  Settings, ClipboardList, LogOut, Menu, Zap, ChevronLeft, Boxes
} from 'lucide-react'

const NAV = [
  { to: '/',             icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/jobs',         icon: Briefcase,       label: 'Job Board' },
  { to: '/resume',       icon: FileText,        label: 'Resume AI' },
  { to: '/agent',        icon: Bot,             label: 'AI Agent' },
  { to: '/applications', icon: ClipboardList,   label: 'Applications' },
  { to: '/analytics',    icon: BarChart3,       label: 'Analytics' },
  { to: '/models',       icon: Boxes,           label: 'AI Models' },
  { to: '/settings',     icon: Settings,        label: 'Settings' },
]

export default function Layout() {
  const { user, logout, sidebarOpen, setSidebarOpen } = useStore()
  const navigate = useNavigate()

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#0d0d1a' }}>
      <motion.aside
        animate={{ width: sidebarOpen ? 224 : 64 }}
        transition={{ type: 'spring', damping: 28, stiffness: 260 }}
        style={{
          background: '#09091a', borderRight: '1px solid #14143a',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden', flexShrink: 0,
        }}
      >
        {/* Logo */}
        <div style={{ padding: '20px 14px 16px', borderBottom: '1px solid #14143a', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 9, flexShrink: 0,
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(99,102,241,0.35)',
          }}>
            <Zap size={17} color="#fff" strokeWidth={2.5} />
          </div>
          <AnimatePresence>
            {sidebarOpen && (
              <motion.div initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} exit={{ opacity:0, x:-8 }} transition={{ duration:0.15 }}>
                <div style={{ color:'#f0f0ff', fontWeight:800, fontSize:15, letterSpacing:'-0.3px', whiteSpace:'nowrap' }}>AutoApply</div>
                <div style={{ color:'#4ade80', fontSize:10, fontWeight:600, letterSpacing:'0.1em', textTransform:'uppercase' }}>Free · Ollama</div>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button onClick={() => setSidebarOpen(!sidebarOpen)} whileHover={{ scale:1.1 }} whileTap={{ scale:0.9 }}
            style={{ marginLeft:'auto', background:'none', border:'none', cursor:'pointer', color:'#3a3a5c', padding:4 }}>
            {sidebarOpen ? <ChevronLeft size={16} /> : <Menu size={16} />}
          </motion.button>
        </div>

        {/* Nav */}
        <nav style={{ flex:1, padding:'12px 8px', display:'flex', flexDirection:'column', gap:2 }}>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'}
              style={({ isActive }) => ({
                display:'flex', alignItems:'center', gap:10,
                padding:'9px 10px', borderRadius:8, textDecoration:'none',
                background: isActive ? 'rgba(99,102,241,0.12)' : 'transparent',
                color: isActive ? '#a5b4fc' : '#4a4a6a',
                fontWeight: isActive ? 600 : 400,
                fontSize:13.5, position:'relative', transition:'all 0.15s', whiteSpace:'nowrap',
              })}
              className={({ isActive }) => `sidebar-item ${isActive?'active':''}`}
            >
              {({ isActive }) => (
                <>
                  <Icon size={17} strokeWidth={isActive?2.2:1.8} style={{ flexShrink:0 }} />
                  <AnimatePresence>
                    {sidebarOpen && (
                      <motion.span initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }} transition={{ duration:0.12 }}>
                        {label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Ollama status */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }} style={{ padding:'0 10px 10px' }}>
              <OllamaStatus />
            </motion.div>
          )}
        </AnimatePresence>

        {/* User */}
        <div style={{ padding:'12px 10px', borderTop:'1px solid #14143a', display:'flex', alignItems:'center', gap:10 }}>
          <div style={{
            width:32, height:32, borderRadius:'50%', flexShrink:0,
            background:'linear-gradient(135deg, #6366f1, #a78bfa)',
            display:'flex', alignItems:'center', justifyContent:'center',
            fontSize:13, fontWeight:700, color:'#fff',
          }}>
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <AnimatePresence>
            {sidebarOpen && (
              <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }} style={{ flex:1, minWidth:0 }}>
                <div style={{ color:'#c4c4e0', fontSize:12.5, fontWeight:600, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{user?.name}</div>
                <div style={{ color:'#3a3a5c', fontSize:11, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{user?.email}</div>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button onClick={() => { logout(); navigate('/login') }} whileHover={{ scale:1.1 }}
            style={{ background:'none', border:'none', cursor:'pointer', color:'#3a3a5c', padding:4, flexShrink:0 }}>
            <LogOut size={15} />
          </motion.button>
        </div>
      </motion.aside>

      <main style={{ flex:1, overflow:'auto', minWidth:0 }}>
        <div style={{ maxWidth:1200, margin:'0 auto', padding:'28px 24px' }}>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
