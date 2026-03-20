const MAP = {
  applied:       'Applied',
  pending:       'Pending',
  interview:     'Interview',
  offer:         'Offer',
  skipped:       'Skipped',
  manual_review: 'Review',
  failed:        'Failed',
  rejected:      'Rejected',
}

export default function StatusPill({ status }) {
  return (
    <span className={`status-${status}`} style={{ fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:99, textTransform:'uppercase', letterSpacing:'0.05em', whiteSpace:'nowrap' }}>
      {MAP[status] || status}
    </span>
  )
}
