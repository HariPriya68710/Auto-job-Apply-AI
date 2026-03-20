import sys
if sys.platform.startswith("win"):
    import asyncio
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
"""
AutoApply AI — Python ML Service (Ollama-powered, FREE)
"""
import asyncio
import sys

# 🔥 FINAL FIX for Windows Playwright
if sys.platform.startswith("win"):
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
import os
from contextlib import asynccontextmanager
import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv('../.env')

from routers import resume, jobs, agent, qa
from routers.models import router as models_router
from services.llm import llm

logger = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    health = await llm.health_check()
    if health["status"] == "ok":
        models = health.get("models_available", [])
        logger.info("✅ Ollama connected", models_count=len(models), chat_model=health["chat_model"])
        if not health.get("ready"):
            logger.warning(f"⚠️  Model '{health['chat_model']}' not pulled!", hint=f"Run: ollama pull {health['chat_model']}")
        if not health.get("embed_model_ready"):
            logger.warning(f"⚠️  Embed model '{health['embed_model']}' not pulled!", hint=f"Run: ollama pull {health['embed_model']}")
    else:
        logger.error("❌ Ollama not reachable!", fix="Install from https://ollama.com/download then run: ollama serve")
    yield
    logger.info("ML Service shutting down...")


app = FastAPI(
    title="AutoApply AI — ML Service (FREE with Ollama)",
    description="Resume AI, job scoring, browser automation — 100% local, zero cost",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8000", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(resume.router,  tags=["Resume"])
app.include_router(jobs.router,    tags=["Jobs"])
app.include_router(agent.router,   tags=["Agent"])
app.include_router(qa.router,      tags=["Q&A"])
app.include_router(models_router,  tags=["Models"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "ml", "ai": await llm.health_check()}
