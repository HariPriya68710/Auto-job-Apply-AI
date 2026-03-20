import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { jobsAPI, resumeAPI } from '../utils/api.js'
import ScoreBadge from '../components/ui/ScoreBadge.jsx'
import StatusPill from '../components/ui/StatusPill.jsx'
import { Spinner, PageHeader } from '../components/ui/index.jsx'
import { Search, Zap, FileText, BarChart2, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react'

const PLATFORMS = ['linkedin','naukri','indeed']
const FILTERS = ['all','pending','applied','interview','skipped','manual_review']

function JobCard({ job, onApply, onScore, onTailor }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <motion.div
      layout
      className="card"
      style={{ padding:'16px 20px', cursor:'pointer' }}
      onClick={() => setExpanded(v => !v)}
    >
      {/* Header row */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12 }}>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', marginBottom:4 }}>
            <span style={{ fontSize:15, fontWeight:700, color:'#e8e8f0' }}>{job.title}</span>
            {job.easyApply && (
              <span style={{ fontSize:10, fontWeight:700, background:'rgba(99,102,241,0.2)', color:'#a5b4fc', padding:'2px 7px', borderRadius:4, letterSpacing:'0.05em', border:'1px solid rgba(99,102,241,0.2)' }}>
                EASY APPLY
              </span>
            )}
          </div>
          <div style={{ fontSize:13, color:'#4a4a6a', display:'flex', gap:14, flexWrap:'wrap' }}>
            <span style={{ color:'#8a8aaa', fontWeight:600 }}>{job.company}</span>
            <span>{job.location}</span>
            {job.salary && <span style={{ color:'#6366f1' }}>{job.salary}</span>}
            <span style={{ textTransform:'capitalize', fontSize:11, background:'rgba(255,255,255,0.05)', padding:'1px 7px', borderRadius:4 }}>{job.platform}</span>
          </div>
        </div>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:7, flexShrink:0 }}>
          <ScoreBadge score={job.relevanceScore} />
          <StatusPill status={job.decision || 'pending'} />
        </div>
        <div style={{ color:'#3a3a5c', marginLeft:4 }}>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </div>
      </div>

      {/* Expanded */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height:0, opacity:0 }} animate={{ height:'auto', opacity:1 }}
            exit={{ height:0, opacity:0 }} transition={{ duration:0.2 }}
            style={{ overflow:'hidden' }}
            onClick={e => e.stopPropagation()}
          >
            {job.description && (
              <p style={{ fontSize:12.5, color:'#4a4a6a', marginTop:12, lineHeight:1.6, borderTop:'1px solid #1a1a32', paddingTop:12 }}>
                {job.description.substring(0, 300)}…
              </p>
            )}
            <div style={{ display:'flex', gap:8, marginTop:14, flexWrap:'wrap' }}>
              <button className="btn btn-primary btn-sm" onClick={() => onApply(job)}>
                <Zap size={13} /> Apply
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => onTailor(job)}>
                <FileText size={13} /> Tailor Resume
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => onScore(job.id)}>
                <BarChart2 size={13} /> Rescore
              </button>
              {job.jobUrl && (
                <a href={job.jobUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm" onClick={e => e.stopPropagation()}>
                  <ExternalLink size={13} /> View Job
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default function JobsPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState({ query:'', location:'Bangalore', platforms:['linkedin','naukri'] })
  const [activeFilter, setActiveFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [taskId, setTaskId] = useState(null)
  const [searching, setSearching] = useState(false)

  const params = { page, perPage:20, ...(activeFilter !== 'all' ? { decision:activeFilter } : {}) }
  const { data, isLoading } = useQuery({
    queryKey: ['jobs', params],
    queryFn: () => jobsAPI.list(params).then(r => r.data),
  })

  const applyMutation = useMutation({
    mutationFn: (job) => jobsAPI.apply(job.id, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey:['jobs'] })
      if (res.data.manualApprovalRequired) toast('Added to review queue', { icon:'📋' })
      else toast.success('Application queued!')
    },
    onError: (err) => toast.error(err?.response?.data?.error || 'Apply failed'),
  })

  const scoreMutation = useMutation({
    mutationFn: (id) => jobsAPI.score(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey:['jobs'] }); toast.success('Rescored!') },
  })

  const handleSearch = async () => {
    if (!search.query.trim()) return toast.error('Enter a job title or keywords')
    setSearching(true)
    try {
      const res = await jobsAPI.search(search)
      setTaskId(res.data.taskId)
      toast.success('Search started! Jobs will appear shortly.')
      setTimeout(() => { qc.invalidateQueries({ queryKey:['jobs'] }); setSearching(false) }, 5000)
    } catch {
      toast.error('Search failed')
      setSearching(false)
    }
  }

  const togglePlatform = (p) => setSearch(s => ({
    ...s, platforms: s.platforms.includes(p) ? s.platforms.filter(x=>x!==p) : [...s.platforms, p]
  }))

  return (
    <div className="animate-fade-up">
      <PageHeader title="Job Board" subtitle="Search, analyze, and apply to jobs across platforms." />

      {/* Search bar */}
      <div className="card" style={{ padding:20, marginBottom:18 }}>
        <div style={{ display:'flex', gap:10, marginBottom:12 }}>
          <input
            className="input" style={{ flex:2 }}
            value={search.query}
            onChange={e => setSearch(s => ({...s, query:e.target.value}))}
            placeholder="Full Stack Developer, Backend Engineer…"
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
          />
          <input
            className="input" style={{ flex:1 }}
            value={search.location}
            onChange={e => setSearch(s => ({...s, location:e.target.value}))}
            placeholder="Bangalore"
          />
          <motion.button
            className="btn btn-primary" style={{ flexShrink:0, paddingLeft:22, paddingRight:22 }}
            onClick={handleSearch} disabled={searching}
            whileHover={{ scale:1.02 }} whileTap={{ scale:0.97 }}
          >
            {searching ? <Spinner size={15} /> : <Search size={15} />}
            {searching ? 'Searching…' : 'Search'}
          </motion.button>
        </div>
        <div style={{ display:'flex', gap:14, alignItems:'center' }}>
          <span style={{ fontSize:12, color:'#3a3a5c', fontWeight:600 }}>Platforms:</span>
          {PLATFORMS.map(p => (
            <label key={p} style={{ display:'flex', alignItems:'center', gap:5, fontSize:12.5, color: search.platforms.includes(p) ? '#a5b4fc' : '#4a4a6a', cursor:'pointer', textTransform:'capitalize' }}>
              <input type="checkbox" checked={search.platforms.includes(p)} onChange={() => togglePlatform(p)}
                style={{ accentColor:'#6366f1', width:13, height:13 }} />
              {p}
            </label>
          ))}
        </div>
      </div>

      {/* Filter pills */}
      <div style={{ display:'flex', gap:7, marginBottom:14, flexWrap:'wrap' }}>
        {FILTERS.map(f => (
          <button key={f} onClick={() => { setActiveFilter(f); setPage(1) }}
            style={{
              padding:'5px 14px', borderRadius:99, border:'1.5px solid', fontSize:12.5, fontWeight:600, cursor:'pointer', fontFamily:'Sora,sans-serif', transition:'all 0.15s',
              borderColor: activeFilter===f ? '#6366f1' : '#1e1e3a',
              background: activeFilter===f ? 'rgba(99,102,241,0.1)' : 'transparent',
              color: activeFilter===f ? '#a5b4fc' : '#4a4a6a',
            }}>
            {f === 'all' ? 'All Jobs' : f.replace('_',' ').replace(/^\w/, c=>c.toUpperCase())}
          </button>
        ))}
        {data?.total > 0 && <span style={{ fontSize:12, color:'#3a3a5c', marginLeft:4, alignSelf:'center' }}>{data.total} jobs</span>}
      </div>

      {/* Jobs list */}
      {isLoading ? (
        <div style={{ display:'flex', justifyContent:'center', padding:60 }}><Spinner size={28} /></div>
      ) : (
        <motion.div style={{ display:'flex', flexDirection:'column', gap:10 }} className="stagger">
          {(data?.jobs || []).length === 0 ? (
            <div className="card" style={{ padding:48, textAlign:'center' }}>
              <div style={{ fontSize:36, marginBottom:12 }}>🔍</div>
              <div style={{ color:'#4a4a6a', fontSize:14 }}>No jobs yet. Search above to get started.</div>
            </div>
          ) : (
            (data?.jobs || []).map(job => (
              <JobCard key={job.id} job={job}
                onApply={(j) => applyMutation.mutate(j)}
                onScore={(id) => scoreMutation.mutate(id)}
                onTailor={(j) => toast('Opening resume tailor…', { icon:'📝' })}
              />
            ))
          )}
        </motion.div>
      )}

      {/* Pagination */}
      {data?.pages > 1 && (
        <div style={{ display:'flex', gap:8, justifyContent:'center', marginTop:20 }}>
          {Array.from({ length: data.pages }, (_, i) => i + 1).map(p => (
            <button key={p} onClick={() => setPage(p)}
              className={`btn btn-sm ${page===p ? 'btn-primary' : 'btn-secondary'}`}>{p}</button>
          ))}
        </div>
      )}
    </div>
  )
}
