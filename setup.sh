#!/bin/bash
# AutoApply AI — Setup Script (FREE with Ollama)
set -e
GREEN='\033[0;32m'; CYAN='\033[0;36m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'

echo -e "${CYAN}"
cat << 'ASCII'
    _         _            _               _      _    ___
   /_\  _  _ | |_ ___     /_\  _ __ _ __ | |_  _/_\  |_ _|
  / _ \| || ||  _/ _ \   / _ \| '_ \ '_ \| | || / _ \  | |
 /_/ \_\\_,_| \__\___/  /_/ \_\ .__/ .__/|_|\_, /_/ \_\|___|
    FREE with Ollama            |_|  |_|     |__/
ASCII
echo -e "${NC}"
echo -e "${GREEN}100% Free · No API keys · Runs locally with Ollama${NC}"
echo "================================================"

# Check prerequisites
echo -e "\n${YELLOW}[1/5] Checking prerequisites...${NC}"
for cmd in node npm python3; do
  if command -v $cmd &>/dev/null; then echo -e "${GREEN}✓ $cmd${NC}"
  else echo -e "${RED}✗ $cmd not found${NC}"; exit 1; fi
done

# Check Ollama
echo ""
if command -v ollama &>/dev/null; then
  echo -e "${GREEN}✓ Ollama found${NC}"
  MODELS=$(ollama list 2>/dev/null | tail -n +2 | awk '{print $1}' | tr '\n' ' ')
  if [ -n "$MODELS" ]; then
    echo -e "${GREEN}  Models: $MODELS${NC}"
  else
    echo -e "${YELLOW}  No models pulled yet.${NC}"
  fi
else
  echo -e "${YELLOW}⚠ Ollama not installed.${NC}"
  echo "  Download from: https://ollama.com/download"
  echo "  After install, run: ollama pull llama3.1 && ollama pull nomic-embed-text"
  echo ""
  read -p "  Continue anyway? [y/N] " yn
  [[ "$yn" == "y" || "$yn" == "Y" ]] || exit 0
fi

# Environment
echo -e "\n${YELLOW}[2/5] Environment setup...${NC}"
if [ ! -f ".env" ]; then
  cp .env.example .env
  echo -e "${GREEN}✓ .env created${NC}"
  echo -e "${YELLOW}  No API keys needed! Ollama runs everything locally.${NC}"
  echo -e "${YELLOW}  Add your LINKEDIN_EMAIL/PASSWORD if you want browser automation.${NC}"
else
  echo -e "${GREEN}✓ .env already exists${NC}"
fi

# Backend
echo -e "\n${YELLOW}[3/5] Backend (Node.js)...${NC}"
cd backend && npm install --silent
npx prisma generate --silent && npx prisma db push --skip-generate
mkdir -p uploads/resumes
echo -e "${GREEN}✓ Backend ready · SQLite DB created${NC}"
cd ..

# ML Service
echo -e "\n${YELLOW}[4/5] ML Service (Python)...${NC}"
cd ml-service
python3 -m venv venv
source venv/bin/activate 2>/dev/null || source venv/Scripts/activate 2>/dev/null
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt
playwright install chromium --with-deps --quiet
echo -e "${GREEN}✓ ML service ready${NC}"
deactivate; cd ..

# Frontend
echo -e "\n${YELLOW}[5/5] Frontend (React)...${NC}"
cd frontend && npm install --silent
echo -e "${GREEN}✓ Frontend ready${NC}"
cd ..

# Pull Ollama models
if command -v ollama &>/dev/null; then
  echo -e "\n${YELLOW}Pulling Ollama models...${NC}"
  echo "  Pulling llama3.1 (chat model, ~4.7GB)..."
  ollama pull llama3.1
  echo "  Pulling nomic-embed-text (embedding model, ~274MB)..."
  ollama pull nomic-embed-text
  echo -e "${GREEN}✓ Models ready${NC}"
fi

echo ""
echo -e "${GREEN}================================================"
echo "  ✅ Setup complete! Zero cost, fully local AI."
echo -e "================================================${NC}"
echo ""
echo "  Start in 3 terminals:"
echo ""
echo -e "  ${CYAN}Terminal 1 — ML Service${NC}"
echo "  cd ml-service && source venv/bin/activate"
echo "  uvicorn main:app --port 8001 --reload"
echo ""
echo -e "  ${CYAN}Terminal 2 — Backend${NC}"
echo "  cd backend && npm run dev"
echo ""
echo -e "  ${CYAN}Terminal 3 — Frontend${NC}"
echo "  cd frontend && npm run dev"
echo ""
echo "  Open: http://localhost:5173"
echo ""
