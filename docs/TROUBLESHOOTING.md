# AutoApply AI — Troubleshooting Guide

## Common Issues

---

### ❌ "Cannot connect to Ollama at http://localhost:11434"

**Cause:** Ollama isn't running.

**Fix:**
```bash
# Start Ollama
ollama serve

# Verify it's running
curl http://localhost:11434/api/tags
```

If `ollama serve` gives an error, try reinstalling from https://ollama.com/download.

---

### ❌ "Model 'llama3.1' not found"

**Cause:** Model hasn't been pulled yet.

**Fix:**
```bash
ollama pull llama3.1
ollama pull nomic-embed-text   # also needed for job matching
```

**Check what's installed:**
```bash
ollama list
```

---

### ❌ LLM responses are slow (> 30 seconds per request)

**Cause:** Model too large for your hardware, or running on CPU only.

**Solutions:**

1. **Switch to a smaller model:**
   ```bash
   ollama pull llama3.2       # 2GB, much faster
   # Then in .env:
   OLLAMA_MODEL=llama3.2
   ```

2. **Check if GPU is being used:**
   ```bash
   # Should show GPU usage while model is running
   # macOS:
   sudo powermetrics --samplers gpu_power -n 1
   # Linux:
   nvidia-smi
   ```

3. **Increase Ollama context limit (reduces memory pressure):**
   ```bash
   OLLAMA_NUM_PARALLEL=1 ollama serve
   ```

4. **For CPU-only machines (no GPU):**
   ```bash
   ollama pull phi3            # 2.3GB, optimized for CPU
   # In .env:
   OLLAMA_MODEL=phi3
   ```

---

### ❌ JSON parse errors from LLM responses

**Cause:** Some smaller models struggle to consistently output valid JSON.

**Solutions:**

1. **Switch to qwen2.5** — best JSON output of all local models:
   ```bash
   ollama pull qwen2.5
   # In .env:
   OLLAMA_MODEL=qwen2.5
   ```

2. **Increase temperature slightly** — paradoxically helps some models follow instructions:
   ```bash
   # In ml-service/.env or main .env
   OLLAMA_TEMPERATURE=0.2
   ```

3. The system has built-in fallbacks — even if JSON fails, keyword scoring still works.

---

### ❌ "Out of memory" or system freezing

**Cause:** Model too large for available RAM.

**RAM requirements:**
| Model | Min RAM |
|-------|---------|
| phi3 | 4GB |
| llama3.2 | 4GB |
| mistral | 8GB |
| llama3.1 | 8GB |
| qwen2.5 | 8GB |
| gemma2 | 12GB |

**Fix — use a smaller model:**
```bash
ollama pull llama3.2   # Only 2GB RAM needed
# In .env:
OLLAMA_MODEL=llama3.2
```

---

### ❌ Frontend shows "Ollama offline" in sidebar

**Cause:** Either Ollama isn't running, or the ML service can't reach it.

**Check in order:**
```bash
# 1. Is Ollama running?
curl http://localhost:11434/api/tags

# 2. Is ML service running?
curl http://localhost:8001/health

# 3. Is backend running?
curl http://localhost:8000/health
```

---

### ❌ "ML service unreachable" in backend logs

**Cause:** Python ML service not running.

**Fix:**
```bash
cd ml-service
source venv/bin/activate    # or: venv\Scripts\activate (Windows)
uvicorn main:app --port 8001 --reload
```

---

### ❌ SQLite database errors

**Cause:** Database migration hasn't run, or DB is corrupted.

**Fix:**
```bash
cd backend
npx prisma db push          # Creates/updates schema

# If corrupted, reset (DESTROYS DATA):
rm dev.db && npx prisma db push
```

---

### ❌ Playwright/browser automation fails

**Cause:** Chromium not installed for Playwright.

**Fix:**
```bash
cd ml-service
source venv/bin/activate
playwright install chromium --with-deps
```

---

### ❌ LinkedIn/Naukri login fails

**Causes:**
- Wrong credentials in `.env`
- Platform showing CAPTCHA (common after many logins)
- Session expired

**Fix:**
1. Set `HEADLESS=false` in `.env` to see the browser
2. Restart ML service and try again
3. Log in manually once, then let the system use saved cookies

---

### ⚡ Performance Tips

**For best speed:**
```bash
# Use GPU acceleration (if available)
# On macOS M1/M2/M3: automatic, just use llama3.1

# On Linux with NVIDIA GPU:
# Make sure CUDA is installed, then:
ollama pull llama3.1  # Will auto-detect GPU

# Check GPU is being used:
ollama ps  # Shows model + hardware being used
```

**For low-end hardware (< 8GB RAM):**
```bash
# Use these settings in .env:
OLLAMA_MODEL=llama3.2        # 2GB model
OLLAMA_EMBED_MODEL=all-minilm # 46MB embed model
```

**Speed benchmark:**
```bash
make benchmark
# Or:
curl -s -X POST http://localhost:8001/models/benchmark | python3 -m json.tool
```

---

### 📊 Model Comparison

| Model | RAM | Speed | JSON Quality | Best For |
|-------|-----|-------|-------------|----------|
| llama3.1 | 8GB | 20-40 t/s | ⭐⭐⭐⭐⭐ | Best overall (recommended) |
| qwen2.5 | 8GB | 20-35 t/s | ⭐⭐⭐⭐⭐ | Best for JSON output |
| mistral | 8GB | 25-45 t/s | ⭐⭐⭐⭐ | Fast general purpose |
| llama3.2 | 4GB | 40-80 t/s | ⭐⭐⭐ | Low RAM / speed priority |
| phi3 | 4GB | 50-100 t/s | ⭐⭐⭐ | CPU-only machines |

---

### Getting Help

1. Check Ollama logs: `ollama serve 2>&1 | tail -50`
2. Check ML service: http://localhost:8001/docs (Swagger UI)
3. Check backend: http://localhost:8000/health
4. Run health check: `make test-ollama`
