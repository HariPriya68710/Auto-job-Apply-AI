// ── ScoreBadge.jsx ────────────────────────────────────────────────────────────
export default function ScoreBadge({ score }) {
  const cls = score >= 80 ? 'score-high' : score >= 60 ? 'score-mid' : 'score-low'
  return (
    <span className={cls} style={{ fontSize:11.5, fontWeight:700, padding:'2px 8px', borderRadius:99, whiteSpace:'nowrap' }}>
      {score}%
    </span>
  )
}
