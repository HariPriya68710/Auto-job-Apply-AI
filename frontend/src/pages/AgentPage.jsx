import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { agentAPI } from '../utils/api.js'
import { useStore } from '../store/index.js'
import { PageHeader, Spinner, Toggle, SectionTitle } from '../components/ui/index.jsx'
import { Play, Square, Terminal, AlertTriangle } from 'lucide-react'

const LOG_COLORS = {
  info:    '#818cf8',
  success: '#4ade80',
  warning: '#fbbf24',
  error:   '#f87171',
}

export default function AgentPage() {
  const { user } = useStore()
  const [running, setRunning] = useState(false)
  const [logs, setLogs] = useState([])
  const [ws, setWs] = useState(null)
  const logRef = useRef(null)

  const [config, setConfig] = useState({
    query: 'Full Stack Developer',
    location: 'Bangalore',
    platforms: ['linkedin', 'naukri'],
    maxApplications: 5,
    minScore: 70,
  })

  // Auto-scroll logs
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  // WebSocket connection
  useEffect(() => {
    if (!user?.id) return
    const socket = new WebSocket(`ws://localhost:8000/ws?userId=${user.id}`)
    socket.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.event === 'log') {
          setLogs(prev => [...prev.slice(-300), {
            type: msg.data.type || 'info',
            msg: msg.data.message || '',
            ts: new Date().toLocaleTimeString(),
          }])
        } else if (msg.event === 'agent_complete') {
          setRunning(false)
          toast.success(`Agent done: ${msg.data.applied} applied, ${msg.data.pendingReview} pending review`)
        } else if (msg.event === 'agent_stopped') {
          setRunning(false)
        }
      } catch { /* ignore */ }
    }
    // Heartbeat
    const hb = setInterval(() => socket.readyState === 1 && socket.send(JSON.stringify({ type:'ping' })), 25000)
    setWs(socket)
    return () => { clearInterval(hb); socket.close() }
  }, [user?.id])

  const start = async () => {
    setLogs([])
    setRunning(true)
    try {
      await agentAPI.start(config)
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to start agent')
      setRunning(false)
    }
  }

  const stop = async () => {
    try { await agentAPI.stop() } catch { /* ignore */ }
    setRunning(false)
  }

  const togglePlatform = (p) => setConfig(c => ({
    ...c,
    platforms: c.platforms.includes(p) ? c.platforms.filter(x=>x!==p) : [...c.platforms, p]
  }))

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="AI Agent Mode"
        subtitle="Fully autonomous: Search → Score → Tailor → Apply → Track"
        action={
          <div style={{ display:'flex', alignItems:'center', gap:7 }}>
            <div style={{ width:8, height:8, borderRadius:'50%', background:running ? '#4ade80' : '#2a2a45', boxShadow:running?'0 0 8px #4ade80':'none' }} />
            <span style={{ fontSize:13, color:running?'#4ade80':'#4a4a6a', fontWeight:600 }}>{running?'Running':'Idle'}</span>
          </div>
        }
      />

      <div style={{ display:'grid', gridTemplateColumns:'300px 1fr', gap:16 }}>
        {/* Config panel */}
        <div>
          <div className="card" style={{ padding:22 }}>
            <SectionTitle>Configuration</SectionTitle>

            {/* Safety warning */}
            <div style={{ background:'rgba(245,158,11,0.08)', border:'1px solid rgba(245,158,11,0.2)', borderRadius:8, padding:'10px 12px', marginBottom:16, display:'flex', gap:8, alignItems:'flex-start' }}>
              <AlertTriangle size={14} color="#fbbf24" style={{ flexShrink:0, marginTop:1 }} />
              <span style={{ fontSize:12, color:'#fbbf24', lineHeight:1.5 }}>Manual approval mode is ON. Applications go to review queue.</span>
            </div>

            {[
              { label:'Job Query', key:'query', type:'text', placeholder:'Full Stack Developer' },
              { label:'Location', key:'location', type:'text', placeholder:'Bangalore, Remote' },
              { label:'Max Applications', key:'maxApplications', type:'number', min:1, max:10 },
              { label:'Min Match Score', key:'minScore', type:'number', min:0, max:100 },
            ].map(f => (
              <div key={f.key} style={{ marginBottom:13 }}>
                <label style={{ display:'block', fontSize:11, fontWeight:700, color:'#3a3a5c', marginBottom:5, textTransform:'uppercase', letterSpacing:'0.06em' }}>{f.label}</label>
                <input className="input" type={f.type} value={config[f.key]}
                  onChange={e => setConfig(c => ({...c, [f.key]: f.type==='number' ? Number(e.target.value) : e.target.value}))}
                  placeholder={f.placeholder} min={f.min} max={f.max} />
              </div>
            ))}

            <div style={{ marginBottom:16 }}>
              <label style={{ display:'block', fontSize:11, fontWeight:700, color:'#3a3a5c', marginBottom:8, textTransform:'uppercase', letterSpacing:'0.06em' }}>Platforms</label>
              {['linkedin','naukri','indeed'].map(p => (
                <label key={p} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:7, cursor:'pointer' }}>
                  <input type="checkbox" checked={config.platforms.includes(p)} onChange={() => togglePlatform(p)}
                    style={{ accentColor:'#6366f1', width:14, height:14 }} />
                  <span style={{ fontSize:13.5, color:config.platforms.includes(p)?'#c4c4e0':'#4a4a6a', textTransform:'capitalize' }}>{p}</span>
                </label>
              ))}
            </div>

            <motion.button
              className={`btn btn-lg ${running ? 'btn-danger' : 'btn-primary'}`}
              style={{ width:'100%', boxShadow:running?'none':'0 4px 16px rgba(99,102,241,0.25)' }}
              onClick={running ? stop : start}
              whileHover={{ scale:1.02 }} whileTap={{ scale:0.97 }}
            >
              {running ? <><Square size={15} /> Stop Agent</> : <><Play size={15} /> Start Agent</>}
            </motion.button>
          </div>
        </div>

        {/* Terminal */}
        <div className="card" style={{ padding:0, overflow:'hidden', display:'flex', flexDirection:'column' }}>
          {/* Terminal header */}
          <div style={{ display:'flex', alignItems:'center', gap:8, padding:'12px 16px', borderBottom:'1px solid #1a1a32' }}>
            <div style={{ display:'flex', gap:5 }}>
              <div style={{ width:11, height:11, borderRadius:'50%', background:'#ff5f57' }} />
              <div style={{ width:11, height:11, borderRadius:'50%', background:'#ffbd2e' }} />
              <div style={{ width:11, height:11, borderRadius:'50%', background:'#28c840' }} />
            </div>
            <span style={{ fontSize:12, color:'#3a3a5c', fontFamily:'JetBrains Mono,monospace', flex:1 }}>agent.log</span>
            {running && (
              <motion.span animate={{ opacity:[1,0.3,1] }} transition={{ repeat:Infinity, duration:1.2 }}
                style={{ fontSize:11, color:'#4ade80', fontWeight:700 }}>● LIVE</motion.span>
            )}
            <button onClick={() => setLogs([])}
              style={{ background:'none', border:'none', cursor:'pointer', color:'#3a3a5c', fontSize:11 }}>clear</button>
          </div>

          {/* Log output */}
          <div ref={logRef} className="terminal" style={{ flex:1, padding:'14px 16px', minHeight:400, maxHeight:520 }}>
            {logs.length === 0 && (
              <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:10 }}>
                <Terminal size={28} color="#1e1e3a" />
                <span style={{ color:'#2a2a45', fontSize:13 }}>Start the agent to see live logs</span>
              </div>
            )}
            {logs.map((log, i) => (
              <motion.div key={i} initial={{ opacity:0, x:-4 }} animate={{ opacity:1, x:0 }}
                style={{ marginBottom:5, display:'flex', gap:12, alignItems:'flex-start' }}>
                <span style={{ color:'#2a2a45', flexShrink:0, fontSize:11, fontFamily:'JetBrains Mono,monospace', marginTop:1 }}>{log.ts}</span>
                <span style={{ color:LOG_COLORS[log.type] || '#c4c4e0', fontSize:12.5, lineHeight:1.5 }}>{log.msg}</span>
              </motion.div>
            ))}
            {running && (
              <span className="blink" style={{ color:'#6366f1', fontFamily:'JetBrains Mono,monospace' }}>█</span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
