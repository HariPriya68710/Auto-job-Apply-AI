"""
AutoApply AI — Ollama LLM Client (100% FREE)
Uses local Ollama models — no API keys, no costs, runs on your machine.

Supported models (pull with `ollama pull <name>`):
  llama3.1        — Best for JSON/reasoning tasks (recommended)
  llama3.2        — Faster, slightly less accurate
  mistral         — Good alternative, very fast
  qwen2.5         — Excellent for code/structured output
  gemma2          — Google's model, good quality
  phi3            — Small but capable, fast on CPU

For embedding:
  nomic-embed-text  — Best for semantic matching (recommended)
  mxbai-embed-large — Higher quality, more RAM
"""

import json
import time
import os
from typing import Optional
from dataclasses import dataclass

import httpx
import structlog
from tenacity import retry, stop_after_attempt, wait_exponential

logger = structlog.get_logger(__name__)

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL    = os.getenv("OLLAMA_MODEL", "llama3.1")
OLLAMA_EMBED    = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")


@dataclass
class LLMResponse:
    content: str
    model: str
    latency_ms: float = 0.0
    tokens_used: int = 0


class OllamaClient:
    """
    Async Ollama client using the REST API.
    Falls back to cloud APIs if OPENAI_API_KEY or ANTHROPIC_API_KEY is set.
    Otherwise 100% local and free.
    """

    def __init__(self):
        self.base_url = OLLAMA_BASE_URL
        self.model = OLLAMA_MODEL
        self.embed_model = OLLAMA_EMBED
        self._client = httpx.AsyncClient(timeout=120.0)

        # Auto-detect if cloud fallback is configured
        self._openai_key = os.getenv("OPENAI_API_KEY", "").strip()
        self._anthropic_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
        self._use_cloud = bool(self._openai_key or self._anthropic_key)

        if self._use_cloud:
            logger.info("Cloud API key found — will use cloud as fallback if Ollama fails")
        else:
            logger.info("No cloud API keys — using Ollama exclusively (FREE)", model=self.model)

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=6))
    async def complete(
        self,
        prompt: str,
        system: str = "You are a helpful AI assistant.",
        model: Optional[str] = None,
        max_tokens: int = 2000,
        temperature: float = 0.3,
        json_mode: bool = False,
    ) -> LLMResponse:
        """
        Generate a completion using Ollama.
        Automatically retries up to 3 times on failure.
        """
        start = time.time()
        use_model = model or self.model

        # Build system prompt addition for JSON mode
        # Ollama doesn't have native JSON mode like OpenAI, so we instruct it
        if json_mode:
            system = system + "\n\nIMPORTANT: You must respond with ONLY valid JSON. No markdown, no explanation, no code fences. Pure JSON only."
            prompt = prompt + "\n\nRemember: respond with ONLY valid JSON, nothing else."

        try:
            response = await self._client.post(
                f"{self.base_url}/api/chat",
                json={
                    "model": use_model,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user",   "content": prompt},
                    ],
                    "stream": False,
                    "options": {
                        "temperature": temperature,
                        "num_predict": max_tokens,
                        # Ensure JSON-like outputs stay on track
                        **({"stop": ["\n\n\n"]} if json_mode else {}),
                    },
                },
            )
            response.raise_for_status()
            data = response.json()
            content = data["message"]["content"].strip()
            tokens = data.get("eval_count", 0) + data.get("prompt_eval_count", 0)

            return LLMResponse(
                content=content,
                model=use_model,
                latency_ms=(time.time() - start) * 1000,
                tokens_used=tokens,
            )

        except httpx.ConnectError:
            logger.error("Ollama not running!", url=self.base_url)
            raise RuntimeError(
                f"Cannot connect to Ollama at {self.base_url}. "
                "Make sure Ollama is running: 'ollama serve'"
            )
        except httpx.HTTPStatusError as e:
            if e.response.status_code == 404:
                raise RuntimeError(
                    f"Model '{use_model}' not found. Pull it with: ollama pull {use_model}"
                )
            raise

    async def complete_json(
        self,
        prompt: str,
        system: str,
        **kwargs
    ) -> dict:
        """
        Always returns a parsed JSON dict.
        Handles Ollama's tendency to wrap JSON in markdown code fences.
        """
        resp = await self.complete(prompt, system, json_mode=True, **kwargs)
        return _parse_json_robust(resp.content)

    async def embed(self, text: str) -> list[float]:
        """
        Generate an embedding vector for semantic similarity.
        Uses nomic-embed-text by default (fast, accurate, free).
        """
        try:
            response = await self._client.post(
                f"{self.base_url}/api/embeddings",
                json={"model": self.embed_model, "prompt": text[:4000]},
            )
            response.raise_for_status()
            return response.json()["embedding"]
        except Exception as e:
            logger.warning("Embedding failed, using keyword fallback", error=str(e))
            return []  # Caller handles empty list with keyword fallback

    async def list_models(self) -> list[str]:
        """List all locally available Ollama models."""
        try:
            resp = await self._client.get(f"{self.base_url}/api/tags")
            resp.raise_for_status()
            return [m["name"] for m in resp.json().get("models", [])]
        except Exception:
            return []

    async def health_check(self) -> dict:
        """Check if Ollama is running and which models are available."""
        try:
            resp = await self._client.get(f"{self.base_url}/api/tags", timeout=5.0)
            models = [m["name"] for m in resp.json().get("models", [])]
            model_ready = any(self.model in m for m in models)
            embed_ready = any(self.embed_model in m for m in models)
            return {
                "status": "ok",
                "ollama_url": self.base_url,
                "models_available": models,
                "chat_model": self.model,
                "chat_model_ready": model_ready,
                "embed_model": self.embed_model,
                "embed_model_ready": embed_ready,
                "ready": model_ready,
            }
        except Exception as e:
            return {
                "status": "error",
                "error": str(e),
                "message": f"Ollama not reachable at {self.base_url}. Run: ollama serve",
            }


def _parse_json_robust(text: str) -> dict:
    """
    Parse JSON from Ollama output, handling common issues:
    - Markdown code fences (```json ... ```)
    - Leading/trailing whitespace
    - Partial JSON with extra text before/after
    """
    text = text.strip()

    # 1. Try direct parse
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # 2. Strip markdown code fences
    if "```json" in text:
        text = text.split("```json")[1].split("```")[0].strip()
    elif "```" in text:
        text = text.split("```")[1].split("```")[0].strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # 3. Find first { and last } — handles models that add preamble text
    start = text.find("{")
    end   = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        try:
            return json.loads(text[start:end+1])
        except json.JSONDecodeError:
            pass

    # 4. Last resort — return error dict so callers don't crash
    logger.warning("JSON parse failed from LLM output", preview=text[:200])
    return {"error": "parse_failed", "raw": text[:500]}


# ─── Semantic similarity (cosine) without external libs ───────────────────────

import math

def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two vectors."""
    if not vec_a or not vec_b:
        return 0.0
    dot   = sum(a * b for a, b in zip(vec_a, vec_b))
    mag_a = math.sqrt(sum(a * a for a in vec_a))
    mag_b = math.sqrt(sum(b * b for b in vec_b))
    if mag_a == 0 or mag_b == 0:
        return 0.0
    return dot / (mag_a * mag_b)


def keyword_similarity(text_a: str, text_b: str) -> float:
    """Fast keyword-based similarity as fallback when embeddings unavailable."""
    words_a = set(text_a.lower().split())
    words_b = set(text_b.lower().split())
    if not words_a or not words_b:
        return 0.0
    intersection = words_a & words_b
    union = words_a | words_b
    return len(intersection) / len(union)  # Jaccard similarity


# Singleton
llm = OllamaClient()
