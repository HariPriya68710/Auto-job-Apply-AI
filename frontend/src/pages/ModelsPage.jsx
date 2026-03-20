import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import api from '../utils/api.js'
import { PageHeader, Spinner } from '../components/ui/index.jsx'
import {
  Download, Trash2, Zap, CheckCircle, Circle, Star,
  HardDrive, Cpu, Activity, RefreshCw, AlertTriangle
} from 'lucide-react'

const mlApi = {
  listModels:     () => api.get('/models/').then(r => r.data),
  deleteModel:    (name) => api.delete(`/models/${name}`).then(r => r.data),
  setChatModel:   (name) => api.post(`/models/set-chat/${name}`).then(r => r.data),
  setEmbedModel:  (name) => api.post(`/models/set-embed/${name}`).then(r => r.data),
  benchmark:      () => api.post('/models/benchmark').then(r => r.data),
}

function SpeedBar({ tps }) {
  const max = 60
  const pct = Math.min((tps / max) * 100, 100)
  const color = tps > 30 ? '#4ade80' : tps > 10 ? '#fbbf24' : '#f87171'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 5, background: '#1a1a32', borderRadius: 99, overflow: 'hidden' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          style={{ height: '100%', background: color, borderRadius: 99 }}
        />
      </div>
      <span style={{ fontSize: 12, color, fontWeight: 700, minWidth: 52 }}>{tps} t/s</span>
    </div>
  )
}

function QualityDots({ score, max = 5 }) {
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {Array.from({ length: max }, (_, i) => (
        <div key={i} style={{
          width: 7, height: 7, borderRadius: '50%',
          background: i < score ? '#6366f1' : '#1e1e3a',
        }} />
      ))}
    </div>
  )
}

function PullProgress({ modelName, onDone }) {
  const [progress, setProgress] = useState({ status: 'starting…', percent: 0 })
  const [done, setDone] = useState(false)
  const startedRef = useRef(false)

  if (!startedRef.current) {
    startedRef.current = true
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'
    // Use ML service directly for streaming
    const es = new EventSource(`http://localhost:8001/models/pull/${modelName}`)
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        if (data.error) {
          setProgress({ status: `Error: ${data.error}`, percent: 0 })
          es.close()
          return
        }
        setProgress({ status: data.status, percent: data.percent || 0 })
        if (data.done) {
          setDone(true)
          es.close()
          setTimeout(onDone, 1000)
        }
      } catch {}
    }
    es.onerror = () => {
      setProgress({ status: 'Connection error — is ML service running?', percent: 0 })
      es.close()
    }
  }

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontSize: 12, color: done ? '#4ade80' : '#a5b4fc' }}>
          {done ? '✓ Done!' : progress.status}
        </span>
        <span style={{ fontSize: 12, color: '#4a4a6a' }}>{progress.percent}%</span>
      </div>
      <div style={{ height: 4, background: '#1a1a32', borderRadius: 99, overflow: 'hidden' }}>
        <motion.div
          animate={{ width: `${progress.percent}%` }}
          transition={{ duration: 0.3 }}
          style={{ height: '100%', background: done ? '#4ade80' : '#6366f1', borderRadius: 99 }}
        />
      </div>
    </div>
  )
}

function InstalledModelCard({ model, onDelete, onSetChat, onSetEmbed }) {
  const isChat = model.is_current_chat
  const isEmbed = model.is_current_embed

  return (
    <motion.div
      layout
      className="card"
      style={{ padding: '14px 18px', borderColor: (isChat || isEmbed) ? 'rgba(99,102,241,0.3)' : undefined }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#e8e8f0' }}>{model.short_name || model.name}</span>
            {isChat  && <span style={{ fontSize: 10, fontWeight: 700, background: 'rgba(99,102,241,0.2)', color: '#a5b4fc', padding: '1px 7px', borderRadius: 4, border: '1px solid rgba(99,102,241,0.3)' }}>CHAT</span>}
            {isEmbed && <span style={{ fontSize: 10, fontWeight: 700, background: 'rgba(74,222,128,0.15)', color: '#4ade80', padding: '1px 7px', borderRadius: 4, border: '1px solid rgba(74,222,128,0.2)' }}>EMBED</span>}
            {model.recommended && <Star size={12} color="#fbbf24" fill="#fbbf24" />}
          </div>
          <div style={{ display: 'flex', gap: 14, fontSize: 12, color: '#4a4a6a' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <HardDrive size={11} /> {model.size_gb}GB
            </span>
            {model.quality && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                Quality <QualityDots score={model.quality} />
              </span>
            )}
            {model.speed && <span>{model.speed}</span>}
          </div>
          {model.best_for && (
            <div style={{ fontSize: 11.5, color: '#3a3a5c', marginTop: 4 }}>{model.best_for}</div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexShrink: 0, marginLeft: 12 }}>
          {!isChat && (
            <button className="btn btn-secondary btn-sm" onClick={() => onSetChat(model.name)}
              title="Use as chat model" style={{ gap: 4 }}>
              <Cpu size={11} /> Use Chat
            </button>
          )}
          {!isEmbed && (
            <button className="btn btn-secondary btn-sm" onClick={() => onSetEmbed(model.name)}
              title="Use as embed model" style={{ gap: 4 }}>
              <Activity size={11} /> Use Embed
            </button>
          )}
          {!isChat && !isEmbed && (
            <button className="btn btn-danger btn-sm" onClick={() => onDelete(model.name)}
              title="Delete model">
              <Trash2 size={11} />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}

function AvailableModelCard({ model, onPull, pulling }) {
  const [showProgress, setShowProgress] = useState(false)

  const handlePull = () => {
    setShowProgress(true)
    onPull(model.name)
  }

  return (
    <motion.div className="card" style={{ padding: '14px 18px', opacity: model.installed ? 0.5 : 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: '#e8e8f0' }}>{model.label}</span>
            {model.recommended && <Star size={12} color="#fbbf24" fill="#fbbf24" />}
            {model.type === 'embed' && (
              <span style={{ fontSize: 10, background: 'rgba(56,189,248,0.1)', color: '#38bdf8', padding: '1px 6px', borderRadius: 4, border: '1px solid rgba(56,189,248,0.2)' }}>EMBED</span>
            )}
            {model.installed && (
              <span style={{ fontSize: 10, background: 'rgba(74,222,128,0.1)', color: '#4ade80', padding: '1px 6px', borderRadius: 4 }}>INSTALLED</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#4a4a6a' }}>
            <span>{model.size_gb}GB download</span>
            <span>{model.speed} speed</span>
            <span>Min RAM: {model.min_ram_gb}GB</span>
          </div>
          <div style={{ fontSize: 11.5, color: '#3a3a5c', marginTop: 3 }}>{model.best_for}</div>
        </div>
        {!model.installed && (
          <button
            className="btn btn-primary btn-sm"
            style={{ flexShrink: 0, marginLeft: 12 }}
            onClick={handlePull}
            disabled={pulling}
          >
            {pulling ? <Spinner size={12} /> : <Download size={12} />}
            {pulling ? 'Pulling…' : 'Pull'}
          </button>
        )}
      </div>

      {showProgress && !model.installed && (
        <PullProgress
          modelName={model.name}
          onDone={() => setShowProgress(false)}
        />
      )}
    </motion.div>
  )
}

export default function ModelsPage() {
  const qc = useQueryClient()
  const [pullingModel, setPullingModel] = useState(null)
  const [benchResult, setBenchResult] = useState(null)
  const [benching, setBenching] = useState(false)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['ollama-models'],
    queryFn: mlApi.listModels,
    refetchInterval: 10000,
  })

  const deleteMut = useMutation({
    mutationFn: mlApi.deleteModel,
    onSuccess: (_, name) => { toast.success(`${name} deleted`); refetch() },
    onError: (err) => toast.error(err?.response?.data?.error || 'Delete failed'),
  })

  const setChatMut = useMutation({
    mutationFn: mlApi.setChatModel,
    onSuccess: (res) => { toast.success(`Chat model → ${res.model}`); refetch() },
    onError: () => toast.error('Failed to switch model'),
  })

  const setEmbedMut = useMutation({
    mutationFn: mlApi.setEmbedModel,
    onSuccess: (res) => { toast.success(`Embed model → ${res.model}`); refetch() },
  })

  const runBenchmark = async () => {
    setBenching(true)
    setBenchResult(null)
    try {
      const result = await mlApi.benchmark()
      setBenchResult(result)
    } catch {
      toast.error('Benchmark failed — is ML service running?')
    } finally {
      setBenching(false)
    }
  }

  const installed = data?.installed || []
  const recommended = data?.recommended || []
  const currentChat = data?.current_chat || 'llama3.1'
  const currentEmbed = data?.current_embed || 'nomic-embed-text'

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Model Manager"
        subtitle="Download, switch, and benchmark your local Ollama AI models."
        action={
          <button className="btn btn-secondary btn-sm" onClick={() => refetch()}>
            <RefreshCw size={13} /> Refresh
          </button>
        }
      />

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <Spinner size={28} />
        </div>
      ) : (
        <>
          {/* Status bar */}
          <div className="card" style={{ padding: '14px 20px', marginBottom: 20, display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: installed.length > 0 ? '#4ade80' : '#f87171', boxShadow: installed.length > 0 ? '0 0 6px #4ade80' : 'none' }} />
              <span style={{ fontSize: 13, color: '#c4c4e0', fontWeight: 600 }}>
                Ollama — {installed.length} model{installed.length !== 1 ? 's' : ''} installed
              </span>
            </div>
            <div style={{ fontSize: 12.5, color: '#4a4a6a' }}>
              Chat: <span style={{ color: '#a5b4fc', fontWeight: 600 }}>{currentChat}</span>
            </div>
            <div style={{ fontSize: 12.5, color: '#4a4a6a' }}>
              Embed: <span style={{ color: '#4ade80', fontWeight: 600 }}>{currentEmbed}</span>
            </div>

            {/* Benchmark */}
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
              {benchResult && !benchResult.error && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <SpeedBar tps={benchResult.tokens_per_sec} />
                  <span style={{ fontSize: 11.5, color: '#4a4a6a' }}>{benchResult.latency_ms}ms</span>
                  {benchResult.json_output_ok
                    ? <CheckCircle size={13} color="#4ade80" title="JSON output OK" />
                    : <AlertTriangle size={13} color="#f87171" title="JSON output issues" />
                  }
                </div>
              )}
              <motion.button
                className="btn btn-secondary btn-sm"
                onClick={runBenchmark}
                disabled={benching}
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
              >
                {benching ? <Spinner size={12} /> : <Activity size={12} />}
                {benching ? 'Benchmarking…' : 'Benchmark'}
              </motion.button>
            </div>
          </div>

          {/* Installed models */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#3a3a5c', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
              Installed Models ({installed.length})
            </div>
            {installed.length === 0 ? (
              <div className="card" style={{ padding: 36, textAlign: 'center' }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>📦</div>
                <div style={{ color: '#4a4a6a', fontSize: 14, marginBottom: 8 }}>No models installed yet</div>
                <div style={{ color: '#3a3a5c', fontSize: 12.5 }}>
                  Pull <code style={{ color: '#a5b4fc', fontFamily: 'JetBrains Mono,monospace' }}>llama3.1</code> and <code style={{ color: '#a5b4fc', fontFamily: 'JetBrains Mono,monospace' }}>nomic-embed-text</code> to get started
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {installed.map(m => (
                  <InstalledModelCard
                    key={m.name}
                    model={m}
                    onDelete={(name) => deleteMut.mutate(name)}
                    onSetChat={(name) => setChatMut.mutate(name)}
                    onSetEmbed={(name) => setEmbedMut.mutate(name)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Available to download */}
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#3a3a5c', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
              Available Models
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {recommended.map(m => (
                <AvailableModelCard
                  key={m.name}
                  model={m}
                  onPull={(name) => setPullingModel(name)}
                  pulling={pullingModel === m.name}
                />
              ))}
            </div>
          </div>

          {/* Pull CLI fallback */}
          <div className="card" style={{ padding: 18, marginTop: 20, background: '#07071a' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#6366f1', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Pull from terminal (faster)
            </div>
            <div style={{ fontFamily: 'JetBrains Mono,monospace', fontSize: 12.5, lineHeight: 2.2, color: '#c4c4e0' }}>
              {[
                'ollama pull llama3.1        # Recommended chat model',
                'ollama pull mistral         # Alternative chat model',
                'ollama pull qwen2.5         # Best for JSON output',
                'ollama pull nomic-embed-text # Required for job matching',
              ].map((cmd, i) => (
                <div key={i}>
                  <span style={{ color: '#6366f1', userSelect: 'none' }}>$ </span>
                  <span>{cmd}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
