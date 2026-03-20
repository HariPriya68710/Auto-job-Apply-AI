// ── ApplicationsPage.jsx ──────────────────────────────────────────────────────
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { applicationsAPI } from '../utils/api.js'
import { PageHeader, Spinner } from '../components/ui/index.jsx'
import ScoreBadge from '../components/ui/ScoreBadge.jsx'
import StatusPill from '../components/ui/StatusPill.jsx'

export function ApplicationsPage() {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const STATUSES = ['','applied','manual_review','interview','rejected','offer','skipped']

  const { data, isLoading } = useQuery({
    queryKey: ['applications', statusFilter],
    queryFn: () => applicationsAPI.list(statusFilter ? { status: statusFilter } : {}).then(r => r.data),
  })

  const updateStatus = useMutation({
    mutationFn: ({ id, status }) => applicationsAPI.updateStatus(id, status),
    onSuccess: () => { qc.invalidateQueries({ queryKey:['applications'] }); toast.success('Status updated') },
  })

  const apps = data?.applications || []

  return (
    <div className="animate-fade-up">
      <PageHeader title="Applications" subtitle={`${data?.total || 0} total applications`} />

      <div style={{ display:'flex', gap:7, marginBottom:16, flexWrap:'wrap' }}>
        {STATUSES.map(s => (
          <button key={s || 'all'} onClick={() => setStatusFilter(s)}
            style={{
              padding:'5px 14px', borderRadius:99, border:'1.5px solid', fontSize:12.5, fontWeight:600,
              cursor:'pointer', fontFamily:'Sora,sans-serif', transition:'all 0.15s',
              borderColor: statusFilter===s ? '#6366f1' : '#1e1e3a',
              background: statusFilter===s ? 'rgba(99,102,241,0.1)' : 'transparent',
              color: statusFilter===s ? '#a5b4fc' : '#4a4a6a',
            }}>
            {s || 'All'}
          </button>
        ))}
      </div>

      {isLoading ? <div style={{ display:'flex', justifyContent:'center', padding:60 }}><Spinner size={28} /></div> : (
        <div className="card" style={{ padding:0, overflow:'hidden' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }} className="table">
            <thead>
              <tr style={{ background:'#0a0a1a', borderBottom:'1px solid #1a1a32' }}>
                <th style={{ textAlign:'left' }}>Job</th>
                <th style={{ textAlign:'left' }}>Company</th>
                <th style={{ textAlign:'left' }}>Platform</th>
                <th style={{ textAlign:'left' }}>Score</th>
                <th style={{ textAlign:'left' }}>Status</th>
                <th style={{ textAlign:'left' }}>Date</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {apps.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign:'center', padding:40, color:'#3a3a5c', fontSize:13.5 }}>No applications yet</td></tr>
              ) : apps.map(app => (
                <tr key={app.id}>
                  <td style={{ fontWeight:600, color:'#c4c4e0' }}>{app.job?.title}</td>
                  <td style={{ color:'#6b6b8a' }}>{app.job?.company}</td>
                  <td><span style={{ fontSize:11, textTransform:'capitalize', color:'#4a4a6a' }}>{app.job?.platform}</span></td>
                  <td><ScoreBadge score={app.matchScore} /></td>
                  <td><StatusPill status={app.status} /></td>
                  <td style={{ color:'#3a3a5c', fontSize:12 }}>{app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : '—'}</td>
                  <td>
                    <select style={{ background:'#0a0a1a', border:'1px solid #1e1e3a', borderRadius:6, color:'#6b6b8a', fontSize:11.5, padding:'3px 8px', cursor:'pointer' }}
                      value={app.status} onChange={e => updateStatus.mutate({ id:app.id, status:e.target.value })}>
                      {['pending','applied','interview','offer','rejected','skipped'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default ApplicationsPage
