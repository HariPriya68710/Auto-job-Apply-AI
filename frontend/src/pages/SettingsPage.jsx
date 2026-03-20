import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { authAPI } from '../utils/api.js'
import api from '../utils/api.js'
import { PageHeader, Toggle, Spinner, SectionTitle } from '../components/ui/index.jsx'
import { Shield, User, Globe, Bell, Cpu, CheckCircle, AlertCircle } from 'lucide-react'

const Field = ({ label, hint, children }) => (
  <div style={{ marginBottom:16 }}>
    <label style={{ display:'block', fontSize:11, fontWeight:700, color:'#3a3a5c', marginBottom:5, textTransform:'uppercase', letterSpacing:'0.06em' }}>{label}</label>
    {hint && <p style={{ fontSize:11.5, color:'#2a2a45', marginBottom:6 }}>{hint}</p>}
    {children}
  </div>
)

const Section = ({ icon: Icon, title, children }) => (
  <div className="card" style={{ padding:24, marginBottom:16 }}>
    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:20 }}>
      <Icon size={16} color="#6366f1" strokeWidth={1.8} />
      <div style={{ fontWeight:700, fontSize:15, color:'#c4c4e0' }}>{title}</div>
    </div>
    {children}
  </div>
)

const ToggleRow = ({ label, sub, value, onChange }) => (
  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16, gap:16 }}>
    <div>
      <div style={{ fontSize:13.5, fontWeight:500, color:'#c4c4e0' }}>{label}</div>
      {sub && <div style={{ fontSize:11.5, color:'#3a3a5c', marginTop:2 }}>{sub}</div>}
    </div>
    <Toggle value={value} onChange={onChange} />
  </div>
)

const POPULAR_MODELS = [
  { value:'llama3.1',   label:'Llama 3.1 (Recommended)',   note:'Best for JSON/reasoning, 4.7GB' },
  { value:'llama3.2',   label:'Llama 3.2',                  note:'Faster, 2GB' },
  { value:'mistral',    label:'Mistral 7B',                  note:'Fast & capable, 4.1GB' },
  { value:'qwen2.5',    label:'Qwen 2.5',                    note:'Excellent structured output, 4.7GB' },
  { value:'gemma2',     label:'Gemma 2',                     note:'Google model, 5.4GB' },
  { value:'phi3',       label:'Phi-3 Mini',                  note:'Small & fast, 2.3GB' },
]

const EMBED_MODELS = [
  { value:'nomic-embed-text', label:'nomic-embed-text (Recommended)', note:'Best semantic matching, 274MB' },
  { value:'mxbai-embed-large', label:'mxbai-embed-large', note:'Higher quality, 669MB' },
  { value:'all-minilm',       label:'all-minilm',         note:'Fastest, lightest, 46MB' },
]

export default function SettingsPage() {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [safety, setSafety] = useState({ manualApproval:true, autoApplyEnabled:false, maxAppsPerDay:10, minMatchScore:65 })
  const [profile, setProfile] = useState({ targetRoles:'Full Stack Developer, Backend Engineer', skills:'Python, React, Node.js, FastAPI, Docker, MongoDB, PostgreSQL, TypeScript', experienceYears:1, targetLocations:'Bangalore, Remote, Mumbai', minSalary:'', maxSalary:'' })
  const [creds, setCreds] = useState({ linkedinEmail:'', linkedinPassword:'', naukriEmail:'', naukriPassword:'' })
  const [notifs, setNotifs] = useState({ emailNotifications:false, notifyEmail:'', dailyDigest:true })
  const [aiModel, setAiModel] = useState('llama3.1')
  const [embedModel, setEmbedModel] = useState('nomic-embed-text')

  // Fetch Ollama status
  const { data: ollamaData, refetch: recheckOllama } = useQuery({
    queryKey: ['settings-ollama'],
    queryFn: () => api.get('/analytics/ai-status').then(r => r.data),
    retry: false,
  })

  const ollamaOk = ollamaData?.ai?.status === 'ok'
  const pulledModels = ollamaData?.ai?.models_available || []

  const save = async () => {
    setSaving(true)
    try {
      await authAPI.prefs({
        ...safety,
        targetRoles: profile.targetRoles.split(',').map(s=>s.trim()).filter(Boolean),
        skills: profile.skills.split(',').map(s=>s.trim()).filter(Boolean),
        targetLocations: profile.targetLocations.split(',').map(s=>s.trim()).filter(Boolean),
        experienceYears: Number(profile.experienceYears),
        minSalary: profile.minSalary ? Number(profile.minSalary) : null,
        maxSalary: profile.maxSalary ? Number(profile.maxSalary) : null,
        ...notifs,
      })
      setSaved(true)
      toast.success('Settings saved!')
      setTimeout(() => setSaved(false), 2500)
    } catch { toast.error('Failed to save') }
    finally { setSaving(false) }
  }

  return (
    <div className="animate-fade-up" style={{ maxWidth:700 }}>
      <PageHeader title="Settings" subtitle="Configure AI models, preferences, safety limits, and integrations." />

      {/* Ollama AI Section */}
      <Section icon={Cpu} title="AI Model — Ollama (FREE)">
        {/* Status */}
        <div style={{
          display:'flex', alignItems:'center', gap:10, padding:'10px 14px',
          borderRadius:8, marginBottom:18, border:'1px solid',
          borderColor: ollamaOk ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)',
          background: ollamaOk ? 'rgba(74,222,128,0.06)' : 'rgba(248,113,113,0.06)',
        }}>
          {ollamaOk
            ? <CheckCircle size={15} color="#4ade80" />
            : <AlertCircle size={15} color="#f87171" />}
          <div style={{ flex:1 }}>
            <div style={{ fontSize:13, fontWeight:600, color: ollamaOk ? '#4ade80' : '#f87171' }}>
              {ollamaOk ? `Ollama running · ${pulledModels.length} models available` : 'Ollama not running'}
            </div>
            {!ollamaOk && (
              <div style={{ fontSize:11.5, color:'#6b6b8a', marginTop:2 }}>
                Install from ollama.com/download then run: <code style={{ color:'#a5b4fc', fontFamily:'JetBrains Mono,monospace' }}>ollama serve</code>
              </div>
            )}
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => recheckOllama()}>Recheck</button>
        </div>

        {/* Install guide */}
        <div style={{ background:'#07071a', borderRadius:10, padding:'14px 16px', marginBottom:18, border:'1px solid #1a1a32' }}>
          <div style={{ fontSize:11.5, fontWeight:700, color:'#6366f1', marginBottom:10, textTransform:'uppercase', letterSpacing:'0.06em' }}>Quick Setup (one-time)</div>
          <div style={{ fontFamily:'JetBrains Mono,monospace', fontSize:12, lineHeight:2 }}>
            {[
              { comment:'# 1. Install Ollama', cmd:null },
              { comment:'#    Download from: https://ollama.com/download', cmd:null },
              { comment:'', cmd:null },
              { comment:'# 2. Pull the chat model (choose one):', cmd:null },
              { comment:null, cmd:'ollama pull llama3.1        # Recommended (4.7GB)' },
              { comment:null, cmd:'ollama pull mistral         # Faster (4.1GB)' },
              { comment:'', cmd:null },
              { comment:'# 3. Pull the embedding model:', cmd:null },
              { comment:null, cmd:'ollama pull nomic-embed-text' },
            ].map((line, i) => (
              <div key={i} style={{ color: line.cmd ? '#c4c4e0' : '#3a3a5c' }}>
                {line.cmd ? (
                  <span>
                    <span style={{ color:'#6366f1', userSelect:'none' }}>$ </span>
                    {line.cmd}
                  </span>
                ) : line.comment}
              </div>
            ))}
          </div>
        </div>

        {/* Model selection */}
        <Field label="Chat Model" hint="Used for resume analysis, job scoring, Q&A. Must be pulled first.">
          <select className="input" value={aiModel} onChange={e => setAiModel(e.target.value)}>
            {POPULAR_MODELS.map(m => (
              <option key={m.value} value={m.value}>
                {m.label} — {m.note}
                {pulledModels.some(p => p.includes(m.value)) ? ' ✓' : ' (not pulled)'}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Embedding Model" hint="Used for semantic job matching. nomic-embed-text is recommended.">
          <select className="input" value={embedModel} onChange={e => setEmbedModel(e.target.value)}>
            {EMBED_MODELS.map(m => (
              <option key={m.value} value={m.value}>
                {m.label} — {m.note}
                {pulledModels.some(p => p.includes(m.value)) ? ' ✓' : ' (not pulled)'}
              </option>
            ))}
          </select>
        </Field>

        <div style={{ background:'rgba(99,102,241,0.07)', border:'1px solid rgba(99,102,241,0.15)', borderRadius:8, padding:'10px 14px', fontSize:12.5, color:'#818cf8', lineHeight:1.6 }}>
          💡 <strong>Tip:</strong> Ollama runs locally — your resume data never leaves your machine. No API costs, no rate limits.
        </div>
      </Section>

      {/* Safety */}
      <Section icon={Shield} title="Safety & Rate Limiting">
        <div style={{ background:'rgba(245,158,11,0.07)', border:'1px solid rgba(245,158,11,0.15)', borderRadius:8, padding:'10px 14px', marginBottom:18, fontSize:12.5, color:'#fbbf24', lineHeight:1.5 }}>
          ⚠️ Keep Manual Approval Mode ON to review every application before submission.
        </div>
        <ToggleRow label="Manual Approval Mode" sub="Review each application before submission" value={safety.manualApproval} onChange={v=>setSafety(s=>({...s,manualApproval:v}))} />
        <ToggleRow label="Auto-Apply Mode" sub="Apply automatically — use carefully" value={safety.autoApplyEnabled} onChange={v=>setSafety(s=>({...s,autoApplyEnabled:v}))} />
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
          <Field label="Max Applications / Day">
            <input className="input" type="number" min={1} max={50} value={safety.maxAppsPerDay} onChange={e=>setSafety(s=>({...s,maxAppsPerDay:Number(e.target.value)}))} />
          </Field>
          <Field label="Min Match Score (0–100)">
            <input className="input" type="number" min={0} max={100} value={safety.minMatchScore} onChange={e=>setSafety(s=>({...s,minMatchScore:Number(e.target.value)}))} />
          </Field>
        </div>
      </Section>

      {/* Profile */}
      <Section icon={User} title="Candidate Profile">
        <Field label="Target Roles">
          <input className="input" value={profile.targetRoles} onChange={e=>setProfile(p=>({...p,targetRoles:e.target.value}))} />
        </Field>
        <Field label="Your Skills" hint="Comma-separated — used for AI job matching">
          <textarea className="input" rows={3} value={profile.skills} onChange={e=>setProfile(p=>({...p,skills:e.target.value}))} style={{ resize:'vertical', lineHeight:1.6 }} />
        </Field>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
          <Field label="Years of Experience"><input className="input" type="number" min={0} value={profile.experienceYears} onChange={e=>setProfile(p=>({...p,experienceYears:e.target.value}))} /></Field>
          <Field label="Target Locations"><input className="input" value={profile.targetLocations} onChange={e=>setProfile(p=>({...p,targetLocations:e.target.value}))} /></Field>
          <Field label="Min Salary (₹/year)"><input className="input" type="number" value={profile.minSalary} onChange={e=>setProfile(p=>({...p,minSalary:e.target.value}))} placeholder="1200000" /></Field>
          <Field label="Max Salary (₹/year)"><input className="input" type="number" value={profile.maxSalary} onChange={e=>setProfile(p=>({...p,maxSalary:e.target.value}))} placeholder="3000000" /></Field>
        </div>
      </Section>

      {/* Credentials */}
      <Section icon={Globe} title="Platform Credentials">
        <p style={{ fontSize:12.5, color:'#3a3a5c', marginBottom:14 }}>Stored in .env file. Never sent to any third party.</p>
        {[['LinkedIn','linkedin'],['Naukri','naukri']].map(([name, key]) => (
          <div key={key} style={{ display:'flex', gap:8, marginBottom:10, alignItems:'center' }}>
            <span style={{ fontSize:13, fontWeight:600, color:'#6b6b8a', width:68, flexShrink:0 }}>{name}</span>
            <input className="input" placeholder="Email" value={creds[`${key}Email`]} onChange={e=>setCreds(c=>({...c,[`${key}Email`]:e.target.value}))} />
            <input className="input" type="password" placeholder="Password" value={creds[`${key}Password`]} onChange={e=>setCreds(c=>({...c,[`${key}Password`]:e.target.value}))} />
            <div style={{ width:8, height:8, borderRadius:'50%', background:creds[`${key}Email`]?'#4ade80':'#1e1e3a', flexShrink:0 }} />
          </div>
        ))}
      </Section>

      {/* Notifications */}
      <Section icon={Bell} title="Notifications">
        <ToggleRow label="Email Notifications" sub="Get application updates via email" value={notifs.emailNotifications} onChange={v=>setNotifs(n=>({...n,emailNotifications:v}))} />
        <ToggleRow label="Daily Digest" sub="Daily summary at 8 PM" value={notifs.dailyDigest} onChange={v=>setNotifs(n=>({...n,dailyDigest:v}))} />
        {notifs.emailNotifications && (
          <Field label="Notification Email">
            <input className="input" type="email" value={notifs.notifyEmail} onChange={e=>setNotifs(n=>({...n,notifyEmail:e.target.value}))} placeholder="your@email.com" />
          </Field>
        )}
      </Section>

      <motion.button className={`btn btn-lg ${saved?'btn-success':'btn-primary'}`}
        onClick={save} disabled={saving}
        whileHover={{ scale:1.02 }} whileTap={{ scale:0.97 }}
        style={{ boxShadow:saved?'none':'0 4px 16px rgba(99,102,241,0.25)' }}>
        {saving ? <Spinner size={15} /> : null}
        {saving ? 'Saving…' : saved ? '✓ Saved!' : 'Save Settings'}
      </motion.button>
    </div>
  )
}
