import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { analyticsAPI } from '../utils/api.js'
import { CheckCircle2, Eye, Clock, Gift, TrendingUp, Database, Target } from 'lucide-react'
import StatusPill from '../components/ui/StatusPill.jsx'
import ScoreBadge from '../components/ui/ScoreBadge.jsx'

const StatCard = ({ label, value, icon: Icon, color, delay }) => (
  <motion.div className="card" initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }}
    transition={{ delay, type:'spring', damping:22 }}
    style={{ padding:'20px 22px', display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}
  >
    <div>
      <div style={{ fontSize:30, fontWeight:800, color:'#f0f0ff', lineHeight:1 }}>{value ?? '—'}</div>
      <div style={{ fontSize:12, color:'#4a4a6a', fontWeight:600, marginTop:6, textTransform:'uppercase', letterSpacing:'0.05em' }}>{label}</div>
    </div>
    <div style={{ width:38, height:38, borderRadius:10, background:`${color}18`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
      <Icon size={18} color={color} strokeWidth={1.8} />
    </div>
  </motion.div>
)

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background:'#13132a', border:'1px solid #1e1e3a', borderRadius:8, padding:'8px 12px', fontSize:12 }}>
      <div style={{ color:'#a5b4fc', fontWeight:700 }}>{payload[0].value} applied</div>
      <div style={{ color:'#4a4a6a' }}>{payload[0].payload.day}</div>
    </div>
  )
}

const MOCK_RECENT = [
  { title:'Full Stack Developer', company:'Razorpay', status:'applied', score:91 },
  { title:'Software Engineer II', company:'Zepto', status:'interview', score:87 },
  { title:'Backend Engineer', company:'CRED', status:'manual_review', score:83 },
  { title:'SDE-1', company:'Swiggy', status:'applied', score:79 },
]

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['analytics-summary'],
    queryFn: () => analyticsAPI.summary().then(r => r.data),
  })

  const weekly = data?.applicationsThisWeek || Array.from({length:7},(_,i)=>({day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i], count:0}))
  const maxCount = Math.max(...weekly.map(w=>w.count), 1)

  const stats = [
    { label:'Total Applied',   value:data?.totalApplied,   icon:CheckCircle2, color:'#6366f1', delay:0.04 },
    { label:'Interviews',      value:data?.interviews,     icon:Eye,           color:'#22c55e', delay:0.08 },
    { label:'Pending Review',  value:data?.pendingReview,  icon:Clock,         color:'#f59e0b', delay:0.12 },
    { label:'Offers',          value:data?.offers,         icon:Gift,          color:'#ec4899', delay:0.16 },
  ]

  return (
    <div className="animate-fade-up">
      <div style={{ marginBottom:28 }}>
        <h1 style={{ fontSize:24, fontWeight:800, color:'#f0f0ff', letterSpacing:'-0.5px' }}>Dashboard</h1>
        <p style={{ color:'#4a4a6a', fontSize:13.5, marginTop:4 }}>
          {data?.pendingReview > 0
            ? `You have ${data.pendingReview} applications pending review.`
            : 'Everything up to date.'}
        </p>
      </div>

      {/* Stats grid */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:24 }}>
        {stats.map(s => <StatCard key={s.label} {...s} />)}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:20 }}>
        {/* Weekly bar chart */}
        <div className="card" style={{ padding:22 }}>
          <div style={{ fontWeight:700, fontSize:14, color:'#c4c4e0', marginBottom:18 }}>Applications This Week</div>
          <ResponsiveContainer width="100%" height={100}>
            <BarChart data={weekly} barSize={22}>
              <XAxis dataKey="day" tick={{ fill:'#3a3a5c', fontSize:11, fontFamily:'Sora' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill:'rgba(99,102,241,0.05)' }} />
              <Bar dataKey="count" radius={[4,4,2,2]}>
                {weekly.map((entry, i) => (
                  <Cell key={i} fill={entry.count === maxCount ? '#6366f1' : '#1e1e3a'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recent activity */}
        <div className="card" style={{ padding:22 }}>
          <div style={{ fontWeight:700, fontSize:14, color:'#c4c4e0', marginBottom:16 }}>Recent Activity</div>
          <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
            {MOCK_RECENT.map((item, i) => (
              <motion.div key={i} initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ delay:i*0.06 }}
                style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontSize:13, fontWeight:600, color:'#c4c4e0' }}>{item.title}</div>
                  <div style={{ fontSize:11.5, color:'#3a3a5c', marginTop:1 }}>{item.company}</div>
                </div>
                <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                  <ScoreBadge score={item.score} />
                  <StatusPill status={item.status} />
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* KPI row */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:14 }}>
        {[
          { label:'Success Rate', value:`${data?.successRate ?? 0}%`, sub:'Applications → Interviews', icon:TrendingUp },
          { label:'Jobs Analyzed', value:data?.totalJobsAnalyzed ?? 0, sub:'Across all platforms', icon:Database },
          { label:'Avg Match Score', value:'—', sub:'Based on AI scoring', icon:Target },
        ].map((m,i) => (
          <motion.div key={m.label} className="card"
            initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.3+i*0.07 }}
            style={{ padding:'18px 20px', background:'linear-gradient(135deg, #0f0f26, #13132a)' }}
          >
            <div style={{ fontSize:26, fontWeight:800, color:'#818cf8' }}>{m.value}</div>
            <div style={{ fontSize:13, fontWeight:600, color:'#c4c4e0', marginTop:3 }}>{m.label}</div>
            <div style={{ fontSize:11.5, color:'#3a3a5c', marginTop:2 }}>{m.sub}</div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
