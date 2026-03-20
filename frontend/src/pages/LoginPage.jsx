import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { Zap, Loader2 } from 'lucide-react'
import { authAPI } from '../utils/api.js'
import { useStore } from '../store/index.js'

export default function LoginPage() {
  const navigate = useNavigate()
  const setAuth = useStore((s) => s.setAuth)
  const [mode, setMode] = useState('login')
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = mode === 'register'
        ? await authAPI.register(form.name, form.email, form.password)
        : await authAPI.login(form.email, form.password)
      const { token, user } = res.data
      setAuth(user, token)
      toast.success(`Welcome${user.name ? `, ${user.name}` : ''}! ⚡`)
      navigate('/')
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'radial-gradient(ellipse at 30% 20%, #1a0f3a 0%, #0d0d1a 60%)',
      position: 'relative', overflow: 'hidden',
    }}>
      {/* Background orbs */}
      <div style={{ position:'absolute', width:400, height:400, borderRadius:'50%', background:'rgba(99,102,241,0.06)', filter:'blur(80px)', top:'10%', left:'15%', pointerEvents:'none' }} />
      <div style={{ position:'absolute', width:300, height:300, borderRadius:'50%', background:'rgba(139,92,246,0.05)', filter:'blur(60px)', bottom:'15%', right:'20%', pointerEvents:'none' }} />

      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: 400, position: 'relative', zIndex: 1 }}
      >
        <div className="glass" style={{ borderRadius: 20, padding: '36px 36px 32px' }}>
          {/* Logo */}
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, type: 'spring', damping: 15 }}
              style={{
                width: 56, height: 56, borderRadius: 16, margin: '0 auto 14px',
                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 8px 32px rgba(99,102,241,0.4)',
              }}
            >
              <Zap size={26} color="#fff" strokeWidth={2.5} />
            </motion.div>
            <h1 style={{ color: '#f0f0ff', fontWeight: 800, fontSize: 22, letterSpacing: '-0.5px' }}>AutoApply AI</h1>
            <p style={{ color: '#4a4a6a', fontSize: 13, marginTop: 5 }}>
              {mode === 'login' ? 'Sign in to your account' : 'Create your account'}
            </p>
          </div>

          {/* Mode toggle */}
          <div style={{ display:'flex', background:'rgba(255,255,255,0.04)', borderRadius:10, padding:3, marginBottom:24, gap:3 }}>
            {['login','register'].map((m) => (
              <button key={m} onClick={() => setMode(m)} style={{
                flex:1, padding:'8px', border:'none', cursor:'pointer', borderRadius:8,
                background: mode===m ? 'rgba(99,102,241,0.85)' : 'transparent',
                color: mode===m ? '#fff' : '#4a4a6a',
                fontWeight:600, fontSize:13, fontFamily:'Sora,sans-serif', transition:'all 0.2s',
              }}>
                {m === 'login' ? 'Sign In' : 'Sign Up'}
              </button>
            ))}
          </div>

          <form onSubmit={submit}>
            {mode === 'register' && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display:'block', fontSize:11.5, fontWeight:600, color:'#4a4a6a', marginBottom:5, letterSpacing:'0.04em', textTransform:'uppercase' }}>Full Name</label>
                <input className="input" type="text" value={form.name} onChange={update('name')}
                  placeholder="Priyadarshi Prince" required />
              </div>
            )}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display:'block', fontSize:11.5, fontWeight:600, color:'#4a4a6a', marginBottom:5, letterSpacing:'0.04em', textTransform:'uppercase' }}>Email</label>
              <input className="input" type="email" value={form.email} onChange={update('email')}
                placeholder="you@example.com" required />
            </div>
            <div style={{ marginBottom: 26 }}>
              <label style={{ display:'block', fontSize:11.5, fontWeight:600, color:'#4a4a6a', marginBottom:5, letterSpacing:'0.04em', textTransform:'uppercase' }}>Password</label>
              <input className="input" type="password" value={form.password} onChange={update('password')}
                placeholder="••••••••" required minLength={6} />
            </div>
            <motion.button
              type="submit" disabled={loading}
              whileHover={{ scale: loading ? 1 : 1.02 }} whileTap={{ scale: 0.97 }}
              className="btn btn-primary btn-lg" style={{ width: '100%', boxShadow:'0 4px 20px rgba(99,102,241,0.3)' }}
            >
              {loading ? <Loader2 size={17} className="spinner" /> : null}
              {loading ? (mode==='login' ? 'Signing in…' : 'Creating account…') : (mode==='login' ? 'Sign In →' : 'Create Account →')}
            </motion.button>
          </form>

          <p style={{ textAlign:'center', fontSize:11.5, color:'#2a2a45', marginTop:18 }}>
            Requires backend running at localhost:8000
          </p>
        </div>
      </motion.div>
    </div>
  )
}
