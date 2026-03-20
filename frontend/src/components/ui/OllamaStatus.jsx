import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import api from '../../utils/api.js'
import { Cpu, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react'

export default function OllamaStatus() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['ollama-status'],
    queryFn: () => api.get('/analytics/ai-status').then(r => r.data),
    refetchInterval: 30000,
    retry: false,
  })

  const ai = data?.ai || {}
  const ready = ai.ready === true
  const error = data?.status === 'error' || ai.status === 'error'

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '7px 12px', borderRadius: 8,
        background: ready ? 'rgba(74,222,128,0.08)' : error ? 'rgba(248,113,113,0.08)' : 'rgba(251,191,36,0.08)',
        border: `1px solid ${ready ? 'rgba(74,222,128,0.2)' : error ? 'rgba(248,113,113,0.2)' : 'rgba(251,191,36,0.2)'}`,
        fontSize: 12.5, fontWeight: 500, cursor: 'pointer',
      }}
      onClick={() => refetch()}
      title="Click to refresh Ollama status"
    >
      {isLoading ? (
        <RefreshCw size={13} color="#fbbf24" className="spinner" />
      ) : ready ? (
        <CheckCircle size={13} color="#4ade80" />
      ) : (
        <AlertCircle size={13} color={error ? '#f87171' : '#fbbf24'} />
      )}
      <Cpu size={13} color={ready ? '#4ade80' : error ? '#f87171' : '#fbbf24'} />
      <span style={{ color: ready ? '#4ade80' : error ? '#f87171' : '#fbbf24' }}>
        {isLoading ? 'Checking…' :
         ready    ? `Ollama · ${ai.chat_model || 'ready'}` :
         error    ? 'Ollama offline' :
                    `Pull: ollama pull ${ai.chat_model || 'llama3.1'}`}
      </span>
    </motion.div>
  )
}
