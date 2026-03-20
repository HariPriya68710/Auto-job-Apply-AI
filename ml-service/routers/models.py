"""
AutoApply AI — Model Manager Router
Handles Ollama model pull, delete, list, and benchmark endpoints.
"""
import asyncio
import time
import os
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import httpx
import json

from services.llm import llm, OLLAMA_BASE_URL

router = APIRouter(prefix="/models")

RECOMMENDED = [
    {
        "name": "llama3.1",
        "label": "Llama 3.1 8B",
        "size_gb": 4.7,
        "speed": "fast",
        "quality": 5,
        "best_for": "Resume analysis, job scoring, Q&A",
        "recommended": True,
        "min_ram_gb": 8,
    },
    {
        "name": "llama3.2",
        "label": "Llama 3.2 3B",
        "size_gb": 2.0,
        "speed": "very fast",
        "quality": 3,
        "best_for": "Low RAM machines, quick decisions",
        "recommended": False,
        "min_ram_gb": 4,
    },
    {
        "name": "mistral",
        "label": "Mistral 7B",
        "size_gb": 4.1,
        "speed": "fast",
        "quality": 4,
        "best_for": "General tasks, good JSON output",
        "recommended": False,
        "min_ram_gb": 8,
    },
    {
        "name": "qwen2.5",
        "label": "Qwen 2.5 7B",
        "size_gb": 4.7,
        "speed": "fast",
        "quality": 5,
        "best_for": "Best structured JSON output",
        "recommended": False,
        "min_ram_gb": 8,
    },
    {
        "name": "gemma2",
        "label": "Gemma 2 9B",
        "size_gb": 5.4,
        "speed": "medium",
        "quality": 5,
        "best_for": "High quality, Google model",
        "recommended": False,
        "min_ram_gb": 12,
    },
    {
        "name": "phi3",
        "label": "Phi-3 Mini 3.8B",
        "size_gb": 2.3,
        "speed": "very fast",
        "quality": 3,
        "best_for": "CPU-only machines",
        "recommended": False,
        "min_ram_gb": 4,
    },
    {
        "name": "nomic-embed-text",
        "label": "nomic-embed-text",
        "size_gb": 0.27,
        "speed": "very fast",
        "quality": 5,
        "best_for": "Semantic job matching (embed only)",
        "recommended": True,
        "min_ram_gb": 2,
        "type": "embed",
    },
    {
        "name": "mxbai-embed-large",
        "label": "mxbai-embed-large",
        "size_gb": 0.67,
        "speed": "fast",
        "quality": 5,
        "best_for": "Higher quality embeddings",
        "recommended": False,
        "min_ram_gb": 2,
        "type": "embed",
    },
    {
        "name": "all-minilm",
        "label": "all-minilm",
        "size_gb": 0.046,
        "speed": "instant",
        "quality": 3,
        "best_for": "Minimal RAM, lightest embed",
        "recommended": False,
        "min_ram_gb": 1,
        "type": "embed",
    },
]


@router.get("/")
async def list_models():
    """List all locally available Ollama models with metadata."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            resp.raise_for_status()
            local = resp.json().get("models", [])
            local_names = {m["name"].split(":")[0] for m in local}

        enriched = []
        for m in local:
            name = m["name"].split(":")[0]
            meta = next((r for r in RECOMMENDED if r["name"] == name), {})
            enriched.append({
                "name": m["name"],
                "short_name": name,
                "size": m.get("size", 0),
                "size_gb": round(m.get("size", 0) / 1e9, 2),
                "modified": m.get("modified_at", ""),
                "is_current_chat": name == llm.model or m["name"] == llm.model,
                "is_current_embed": name == llm.embed_model,
                **{k: v for k, v in meta.items()},
            })

        # Add not-yet-pulled recommended models
        available = [
            {**r, "installed": r["name"] in local_names}
            for r in RECOMMENDED
        ]

        return {
            "installed": enriched,
            "current_chat": llm.model,
            "current_embed": llm.embed_model,
            "recommended": available,
        }
    except Exception as e:
        return {"error": str(e), "installed": [], "recommended": RECOMMENDED}


@router.get("/pull/{model_name}")
async def pull_model_stream(model_name: str):
    """
    Pull a model from Ollama hub with streaming progress.
    Frontend receives Server-Sent Events with download progress.
    """
    async def stream():
        try:
            async with httpx.AsyncClient(timeout=None) as client:
                async with client.stream(
                    "POST",
                    f"{OLLAMA_BASE_URL}/api/pull",
                    json={"name": model_name, "stream": True},
                ) as resp:
                    async for line in resp.aiter_lines():
                        if line:
                            try:
                                data = json.loads(line)
                                status = data.get("status", "")
                                total = data.get("total", 0)
                                completed = data.get("completed", 0)
                                pct = round((completed / total * 100) if total > 0 else 0, 1)

                                event = json.dumps({
                                    "status": status,
                                    "total": total,
                                    "completed": completed,
                                    "percent": pct,
                                    "done": status == "success",
                                })
                                yield f"data: {event}\n\n"

                                if status == "success":
                                    break
                            except json.JSONDecodeError:
                                pass
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream")


@router.delete("/{model_name}")
async def delete_model(model_name: str):
    """Delete a locally installed Ollama model to free disk space."""
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.delete(
                f"{OLLAMA_BASE_URL}/api/delete",
                json={"name": model_name},
            )
            resp.raise_for_status()
        return {"deleted": model_name, "success": True}
    except Exception as e:
        return {"error": str(e), "success": False}


@router.post("/set-chat/{model_name}")
async def set_chat_model(model_name: str):
    """Switch the active chat model at runtime (no restart needed)."""
    # Verify model exists locally first
    models = await llm.list_models()
    if not any(model_name in m for m in models):
        return {
            "success": False,
            "error": f"Model '{model_name}' not installed. Pull it first.",
        }
    llm.model = model_name
    os.environ["OLLAMA_MODEL"] = model_name
    return {"success": True, "model": model_name, "message": f"Switched to {model_name}"}


@router.post("/set-embed/{model_name}")
async def set_embed_model(model_name: str):
    """Switch the active embedding model at runtime."""
    models = await llm.list_models()
    if not any(model_name in m for m in models):
        return {
            "success": False,
            "error": f"Model '{model_name}' not installed. Pull it first.",
        }
    llm.embed_model = model_name
    os.environ["OLLAMA_EMBED_MODEL"] = model_name
    return {"success": True, "model": model_name}


@router.post("/benchmark")
async def benchmark_model():
    """
    Quick benchmark: tests current model speed with a simple prompt.
    Returns tokens/sec and quality score.
    """
    test_prompt = 'Return this JSON: {"score": 85, "decision": "apply", "reason": "Good match"}'

    start = time.time()
    try:
        resp = await llm.complete(
            prompt=test_prompt,
            system="Return valid JSON only.",
            max_tokens=100,
            temperature=0.1,
        )
        elapsed = time.time() - start
        tokens = resp.tokens_used or 50  # fallback estimate
        tps = round(tokens / elapsed, 1)

        # Validate JSON output
        from services.llm import _parse_json_robust
        parsed = _parse_json_robust(resp.content)
        json_ok = "score" in parsed and "error" not in parsed

        return {
            "model": llm.model,
            "latency_ms": round(elapsed * 1000),
            "tokens_per_sec": tps,
            "tokens_used": tokens,
            "json_output_ok": json_ok,
            "sample_output": resp.content[:200],
            "rating": "fast" if tps > 30 else "medium" if tps > 10 else "slow",
        }
    except Exception as e:
        return {"error": str(e), "model": llm.model}
