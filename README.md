# ⚡ AutoApply AI — 100% FREE with Ollama

React + Node.js + Python — **No Docker. No API costs. Everything runs locally.**

AI powered by **Ollama** — your resume data never leaves your machine.

---

## 🆓 Why it's free

| Before (OpenAI) | Now (Ollama) |
|-----------------|--------------|
| $0.005–0.015 per 1K tokens | **$0 forever** |
| Data sent to OpenAI servers | **Stays on your machine** |
| Rate limited | **No limits** |
| Needs internet | **Works offline** |

---

## 🚀 Quick Start

### Step 1 — Install Ollama
Download from **https://ollama.com/download**

### Step 2 — Pull AI models (one-time, ~5GB total)
```bash
ollama pull llama3.1          # Main AI model (~4.7GB)
ollama pull nomic-embed-text  # Embedding model (~274MB)
```

### Step 3 — Setup & run
```bash
git clone <repo> && cd autoapply-ai-v3
chmod +x setup.sh && ./setup.sh
```

### Step 4 — Start (3 terminals)
```bash
# Terminal 1
cd ml-service && source venv/bin/activate && uvicorn main:app --port 8001 --reload

# Terminal 2
cd backend && npm run dev

# Terminal 3
cd frontend && npm run dev
```

Open **http://localhost:5173** 🎉

---

## 🧠 Recommended Ollama Models

### Chat models (pick one)
| Model | Size | Speed | Quality |
|-------|------|-------|---------|
| `llama3.1` | 4.7GB | Fast | ⭐⭐⭐⭐⭐ Recommended |
| `mistral` | 4.1GB | Faster | ⭐⭐⭐⭐ |
| `qwen2.5` | 4.7GB | Fast | ⭐⭐⭐⭐⭐ (best JSON) |
| `llama3.2` | 2GB | Fastest | ⭐⭐⭐ (low RAM) |
| `phi3` | 2.3GB | Fastest | ⭐⭐⭐ |

### Embedding models (pick one)
| Model | Size | Quality |
|-------|------|---------|
| `nomic-embed-text` | 274MB | ⭐⭐⭐⭐⭐ Recommended |
| `mxbai-embed-large` | 669MB | ⭐⭐⭐⭐⭐ Higher quality |
| `all-minilm` | 46MB | ⭐⭐⭐ Lightest |

### Switching models
Change in `.env`:
```
OLLAMA_MODEL=mistral
OLLAMA_EMBED_MODEL=nomic-embed-text
```
Or select from Settings → AI Model in the UI.

---

## 🏗️ Architecture

```
Browser (React + Vite)
    │
    ▼
Node.js Backend (port 8000)
Express · Prisma · SQLite · WebSocket
    │
    ▼
Python ML Service (port 8001)
FastAPI · Playwright · Resume AI
    │
    ▼
Ollama (port 11434)
llama3.1 · nomic-embed-text
(runs on YOUR machine, 100% free)
```

---

## ⚙️ Requirements
- Node.js 18+
- Python 3.11+
- Ollama (https://ollama.com/download)
- 8GB RAM minimum (16GB recommended for llama3.1)
- 10GB free disk space for models

---

## 🔐 Safety
- `MANUAL_APPROVAL_MODE=true` by default
- All AI runs locally — no data sent anywhere
- Max 10 applications/day enforced server-side
- Platform credentials stored only in your `.env` file
