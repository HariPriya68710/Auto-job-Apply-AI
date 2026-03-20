import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useDropzone } from 'react-dropzone'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { resumeAPI } from '../utils/api.js'
import { PageHeader, Spinner, Card, SectionTitle } from '../components/ui/index.jsx'
import { Upload, FileText, Trash2, Star, Zap, ChevronRight } from 'lucide-react'

function UploadZone({ onUpload, uploading }) {
  const [name, setName] = useState('')
  const [file, setFile] = useState(null)

  const onDrop = useCallback(([f]) => { setFile(f); if (!name) setName(f.name.replace(/\.[^.]+$/, '')) }, [name])
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { 'application/pdf':['.pdf'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':['.docx'] }, maxFiles:1 })

  const submit = async () => {
    if (!file || !name.trim()) return toast.error('Provide a name for this resume version')
    const form = new FormData()
    form.append('file', file)
    form.append('name', name)
    await onUpload(form)
    setFile(null); setName('')
  }

  return (
    <div>
      <div {...getRootProps()} style={{
        border: `2px dashed ${isDragActive ? '#6366f1' : '#1e1e3a'}`,
        borderRadius:12, padding:'28px 20px', textAlign:'center', cursor:'pointer',
        background: isDragActive ? 'rgba(99,102,241,0.05)' : 'rgba(255,255,255,0.02)',
        transition:'all 0.2s', marginBottom:12,
      }}>
        <input {...getInputProps()} />
        <div style={{ width:44, height:44, borderRadius:12, background:'rgba(99,102,241,0.15)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 10px' }}>
          <Upload size={20} color="#6366f1" />
        </div>
        <div style={{ fontWeight:700, color:file ? '#a5b4fc' : '#4a4a6a', fontSize:14 }}>
          {file ? `✓ ${file.name}` : 'Drop your resume here'}
        </div>
        <div style={{ fontSize:12, color:'#2a2a45', marginTop:3 }}>PDF or DOCX • Max 10MB</div>
      </div>
      {file && (
        <div style={{ display:'flex', gap:8 }}>
          <input className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="Version name (e.g. Backend-focused v2)" />
          <motion.button className="btn btn-primary" style={{ flexShrink:0 }}
            onClick={submit} disabled={uploading} whileHover={{ scale:1.02 }} whileTap={{ scale:0.97 }}>
            {uploading ? <Spinner size={14} /> : <Upload size={14} />}
            Upload
          </motion.button>
        </div>
      )}
    </div>
  )
}

function ATSPanel({ resumes }) {
  const [resumeId, setResumeId] = useState('')
  const [jd, setJd] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const run = async () => {
    if (!resumeId || !jd.trim()) return toast.error('Select a resume and paste the job description')
    setLoading(true)
    try {
      const res = await resumeAPI.atsScore(resumeId, jd)
      setResult(res.data)
    } catch { toast.error('ATS scoring failed — is the ML service running?') }
    finally { setLoading(false) }
  }

  return (
    <Card>
      <SectionTitle>ATS Score Analyzer</SectionTitle>
      <div style={{ display:'flex', gap:10, marginBottom:12 }}>
        <select className="input" value={resumeId} onChange={e=>setResumeId(e.target.value)} style={{ flex:'0 0 200px' }}>
          <option value="">Select resume…</option>
          {resumes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <textarea className="input" value={jd} onChange={e=>setJd(e.target.value)}
          placeholder="Paste job description here…" rows={3} style={{ flex:1, resize:'vertical', lineHeight:1.5 }} />
        <motion.button className="btn btn-primary" style={{ alignSelf:'flex-start', flexShrink:0 }}
          onClick={run} disabled={loading} whileHover={{ scale:1.02 }} whileTap={{ scale:0.97 }}>
          {loading ? <Spinner size={14} /> : <Zap size={14} />}
          {loading ? 'Analyzing…' : 'Analyze'}
        </motion.button>
      </div>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }}
            style={{ background:'rgba(99,102,241,0.06)', borderRadius:10, padding:16, display:'flex', gap:24, flexWrap:'wrap', border:'1px solid rgba(99,102,241,0.15)' }}>
            {[
              { label:'ATS Score', value:`${result.total_score}/100`, color:'#818cf8' },
              { label:'Grade', value:result.grade, color:'#a78bfa' },
              { label:'Keywords', value:`${result.keyword_score}%`, color:'#4ade80' },
              { label:'Semantic', value:`${result.semantic_score}%`, color:'#38bdf8' },
            ].map(m => (
              <div key={m.label} style={{ textAlign:'center' }}>
                <div style={{ fontSize:22, fontWeight:800, color:m.color }}>{m.value}</div>
                <div style={{ fontSize:11, color:'#4a4a6a', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', marginTop:2 }}>{m.label}</div>
              </div>
            ))}
            {result.missing?.length > 0 && (
              <div style={{ width:'100%', borderTop:'1px solid rgba(255,255,255,0.06)', paddingTop:12 }}>
                <div style={{ fontSize:11.5, color:'#4a4a6a', marginBottom:7 }}>Missing keywords:</div>
                <div style={{ display:'flex', gap:5, flexWrap:'wrap' }}>
                  {result.missing.map(k => <span key={k} style={{ fontSize:11, background:'rgba(239,68,68,0.1)', color:'#f87171', padding:'2px 7px', borderRadius:4 }}>{k}</span>)}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

export default function ResumePage() {
  const qc = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['resumes'],
    queryFn: () => resumeAPI.list().then(r => r.data),
  })

  const uploadMutation = useMutation({
    mutationFn: (form) => resumeAPI.upload(form),
    onSuccess: () => { qc.invalidateQueries({ queryKey:['resumes'] }); toast.success('Resume uploaded and parsed!') },
    onError: (err) => toast.error(err?.response?.data?.error || 'Upload failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => resumeAPI.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey:['resumes'] }); toast.success('Resume deleted') },
    onError: (err) => toast.error(err?.response?.data?.error || 'Cannot delete default resume'),
  })

  const setDefaultMutation = useMutation({
    mutationFn: (id) => resumeAPI.setDefault(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey:['resumes'] }); toast.success('Default resume updated') },
  })

  const resumes = data?.resumes || []

  return (
    <div className="animate-fade-up">
      <PageHeader title="Resume Manager" subtitle="Upload, analyze, and AI-tailor your resume for each job." />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
        {/* Upload */}
        <Card>
          <SectionTitle>Upload New Version</SectionTitle>
          <UploadZone onUpload={uploadMutation.mutate} uploading={uploadMutation.isPending} />
        </Card>

        {/* Resume versions */}
        <Card>
          <SectionTitle>Your Resumes ({resumes.length})</SectionTitle>
          {isLoading ? <div style={{ display:'flex', justifyContent:'center', padding:24 }}><Spinner /></div> :
            resumes.length === 0 ? <div style={{ color:'#3a3a5c', fontSize:13.5, textAlign:'center', padding:24 }}>No resumes yet. Upload one above.</div> :
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {resumes.map(r => (
                <div key={r.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', background:'rgba(255,255,255,0.025)', borderRadius:8, border:'1px solid #1a1a32' }}>
                  <FileText size={16} color="#4a4a6a" style={{ flexShrink:0 }} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13.5, fontWeight:600, color:'#c4c4e0', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{r.name}</div>
                    <div style={{ fontSize:11, color:'#3a3a5c' }}>ATS: {r.atsScore || '—'} {r.isDefault && '• Default'}</div>
                  </div>
                  {!r.isDefault && (
                    <button onClick={() => setDefaultMutation.mutate(r.id)}
                      title="Set as default" style={{ background:'none', border:'none', cursor:'pointer', color:'#3a3a5c', padding:4 }}>
                      <Star size={14} />
                    </button>
                  )}
                  {r.isDefault && <Star size={14} color="#f59e0b" fill="#f59e0b" />}
                  {!r.isDefault && (
                    <button onClick={() => deleteMutation.mutate(r.id)}
                      style={{ background:'none', border:'none', cursor:'pointer', color:'#3a3a5c', padding:4 }}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          }
        </Card>
      </div>

      <ATSPanel resumes={resumes} />
    </div>
  )
}
