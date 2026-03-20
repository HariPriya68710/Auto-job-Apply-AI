// ── AnalyticsPage.jsx ─────────────────────────────────────────────────────────
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { analyticsAPI } from '../utils/api.js'
import { PageHeader, Spinner } from '../components/ui/index.jsx'

export function AnalyticsPage() {
  const { data, isLoading } = useQuery({ queryKey:['analytics'], queryFn:()=>analyticsAPI.summary().then(r=>r.data) })

  const funnel = [
    { label:'Applied',   count:data?.totalApplied||0, color:'#6366f1' },
    { label:'Interview', count:data?.interviews||0,   color:'#22c55e' },
    { label:'Offers',    count:data?.offers||0,       color:'#ec4899' },
  ]
  const maxFunnel = Math.max(...funnel.map(f=>f.count), 1)

  return (
    <div className="animate-fade-up">
      <PageHeader title="Analytics" subtitle="Track your application performance and trends." />
      {isLoading ? <div style={{display:'flex',justifyContent:'center',padding:60}}><Spinner size={28}/></div> : (
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
          {/* Funnel */}
          <div className="card" style={{ padding:22 }}>
            <div style={{ fontWeight:700, fontSize:14, color:'#c4c4e0', marginBottom:20 }}>Application Funnel</div>
            {funnel.map(f => (
              <div key={f.label} style={{ marginBottom:14 }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                  <span style={{ fontSize:13, color:'#8a8aaa' }}>{f.label}</span>
                  <span style={{ fontSize:14, fontWeight:700, color:f.color }}>{f.count}</span>
                </div>
                <div style={{ height:7, background:'#1a1a32', borderRadius:99 }}>
                  <motion.div initial={{ width:0 }} animate={{ width:`${(f.count/maxFunnel)*100}%`}}
                    transition={{ duration:0.7, delay:0.2, ease:'easeOut' }}
                    style={{ height:'100%', background:f.color, borderRadius:99 }} />
                </div>
              </div>
            ))}
          </div>
          {/* Stats */}
          <div className="card" style={{ padding:22 }}>
            <div style={{ fontWeight:700, fontSize:14, color:'#c4c4e0', marginBottom:20 }}>Key Metrics</div>
            {[
              { label:'Success Rate (→Interview)', value:`${data?.successRate||0}%` },
              { label:'Total Jobs Analyzed', value:data?.totalJobsAnalyzed||0 },
              { label:'Pending Review', value:data?.pendingReview||0 },
              { label:'Rejected', value:data?.rejected||0 },
            ].map(m => (
              <div key={m.label} style={{ display:'flex', justifyContent:'space-between', padding:'10px 0', borderBottom:'1px solid #14143a' }}>
                <span style={{ fontSize:13, color:'#6b6b8a' }}>{m.label}</span>
                <span style={{ fontSize:14, fontWeight:700, color:'#c4c4e0' }}>{m.value}</span>
              </div>
            ))}
          </div>
          {/* Weekly activity */}
          <div className="card" style={{ padding:22, gridColumn:'1/-1' }}>
            <div style={{ fontWeight:700, fontSize:14, color:'#c4c4e0', marginBottom:16 }}>Weekly Activity</div>
            <div style={{ display:'flex', gap:10, alignItems:'flex-end', height:80 }}>
              {(data?.applicationsThisWeek||[]).map((w,i) => {
                const max = Math.max(...(data?.applicationsThisWeek||[]).map(x=>x.count), 1)
                return (
                  <div key={i} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:5 }}>
                    <motion.div initial={{ height:0 }} animate={{ height:`${(w.count/max)*64}px` }}
                      transition={{ delay:i*0.06, type:'spring', damping:18 }}
                      style={{ width:'100%', background:w.count===max?'#6366f1':'#1e1e3a', borderRadius:'4px 4px 2px 2px', minHeight:3 }} />
                    <span style={{ fontSize:10, color:'#3a3a5c', fontWeight:600 }}>{w.day}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AnalyticsPage
