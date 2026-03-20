# ================================================
# AutoApply AI — Makefile (FREE with Ollama)
# Usage: make <target>
# ================================================

.PHONY: help setup dev start stop install pull-models test clean

CYAN  := \033[0;36m
GREEN := \033[0;32m
YELLOW := \033[1;33m
RESET := \033[0m

help: ## Show all commands
	@echo ""
	@echo "$(CYAN)⚡ AutoApply AI — Make Commands$(RESET)"
	@echo "======================================="
	@awk 'BEGIN {FS = ":.*##"} /^[a-zA-Z_-]+:.*?##/ { printf "  $(CYAN)%-22s$(RESET) %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@echo ""

# ── Setup ────────────────────────────────────────────────────────────────────

setup: ## Full one-time setup (installs everything)
	@chmod +x setup.sh && ./setup.sh

install: ## Install all dependencies without full setup
	@cd backend && npm install
	@cd ml-service && pip install -r requirements.txt
	@cd frontend && npm install
	@echo "$(GREEN)✓ All dependencies installed$(RESET)"

pull-models: ## Pull recommended Ollama models (llama3.1 + nomic-embed-text)
	@echo "$(CYAN)Pulling chat model: llama3.1 (~4.7GB)...$(RESET)"
	@ollama pull llama3.1
	@echo "$(CYAN)Pulling embed model: nomic-embed-text (~274MB)...$(RESET)"
	@ollama pull nomic-embed-text
	@echo "$(GREEN)✓ Models ready$(RESET)"

pull-fast: ## Pull smaller/faster models (llama3.2 3B, good for low RAM)
	@ollama pull llama3.2
	@ollama pull nomic-embed-text
	@echo "$(GREEN)✓ Fast models ready$(RESET)"

pull-best: ## Pull highest quality models (qwen2.5 + mxbai-embed-large)
	@ollama pull qwen2.5
	@ollama pull mxbai-embed-large
	@echo "$(GREEN)✓ High quality models ready$(RESET)"

db-reset: ## Reset SQLite database (DESTROYS ALL DATA)
	@read -p "Destroy all data? [y/N] " yn && [ "$$yn" = "y" ]
	@rm -f backend/dev.db
	@cd backend && npx prisma db push
	@echo "$(GREEN)✓ Database reset$(RESET)"

# ── Running ───────────────────────────────────────────────────────────────────

ml: ## Start ML service (Python FastAPI on port 8001)
	@cd ml-service && source venv/bin/activate && uvicorn main:app --port 8001 --reload

api: ## Start Node.js backend (port 8000)
	@cd backend && npm run dev

ui: ## Start React frontend (port 5173)
	@cd frontend && npm run dev

ollama: ## Start Ollama server
	@ollama serve

# ── Ollama model shortcuts ────────────────────────────────────────────────────

models: ## List installed Ollama models
	@ollama list

use-llama: ## Switch to llama3.1 (recommended)
	@curl -s -X POST http://localhost:8001/models/set-chat/llama3.1 | python3 -m json.tool

use-mistral: ## Switch to mistral (faster)
	@curl -s -X POST http://localhost:8001/models/set-chat/mistral | python3 -m json.tool

use-qwen: ## Switch to qwen2.5 (best JSON)
	@curl -s -X POST http://localhost:8001/models/set-chat/qwen2.5 | python3 -m json.tool

benchmark: ## Run speed benchmark on current model
	@curl -s -X POST http://localhost:8001/models/benchmark | python3 -m json.tool

# ── Testing ───────────────────────────────────────────────────────────────────

test-ollama: ## Test Ollama connection and model availability
	@echo "$(CYAN)Checking Ollama health...$(RESET)"
	@curl -s http://localhost:8001/health | python3 -m json.tool

test-api: ## Test backend health
	@curl -s http://localhost:8000/health | python3 -m json.tool

test-resume: ## Test resume parsing with sample text
	@echo "Testing resume parse..."
	@curl -s -X POST http://localhost:8001/parse-resume \
		-F "file=@$(shell ls ml-service/test_resume.pdf 2>/dev/null || echo 'no-file')"

# ── Maintenance ───────────────────────────────────────────────────────────────

clean: ## Remove build artifacts and node_modules
	@rm -rf frontend/node_modules frontend/dist
	@rm -rf backend/node_modules
	@rm -rf ml-service/venv ml-service/__pycache__
	@find . -name "*.pyc" -delete
	@echo "$(GREEN)✓ Cleaned$(RESET)"

logs-ml: ## Tail ML service logs
	@cd ml-service && source venv/bin/activate && uvicorn main:app --port 8001 2>&1

status: ## Show status of all services
	@echo "$(CYAN)Checking services...$(RESET)"
	@curl -s http://localhost:8001/health 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); print('ML Service: ✅' if d.get('status')=='ok' else 'ML Service: ❌')" 2>/dev/null || echo "ML Service: ❌ (not running)"
	@curl -s http://localhost:8000/health 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); print('Backend:    ✅' if d.get('status')=='ok' else 'Backend: ❌')" 2>/dev/null || echo "Backend:    ❌ (not running)"
	@curl -s http://localhost:11434/api/tags 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); n=len(d.get('models',[])); print(f'Ollama:     ✅ ({n} models)')" 2>/dev/null || echo "Ollama:     ❌ (not running)"
