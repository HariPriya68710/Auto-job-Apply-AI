"""AutoApply AI — Jobs Router"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from services.decision_service import score_job

router = APIRouter()


class ScoreRequest(BaseModel):
    job: dict
    candidate: dict
    min_score: int = 65


class SearchRequest(BaseModel):
    query: str
    location: str
    platforms: list[str] = ["linkedin"]
    filters: dict = {}


@router.post("/score-job")
async def score_job_endpoint(req: ScoreRequest):
    return await score_job(req.job, req.candidate, req.min_score)


@router.post("/search-jobs")
async def search_jobs(req: SearchRequest):
    import asyncio

    all_jobs = []
    seen = set()

    # 🔥 FIX: normalize platform names
    platforms = [p.lower() for p in req.platforms]

    async def search_platform(platform: str):
        try:
            print(f"🔥 Searching platform: {platform}")

            if platform == "linkedin":
                from services.linkedin import search_jobs as li_search
                return await li_search(req.query, req.location, req.filters)

            elif platform == "naukri":
                from services.naukri import search_jobs as nk_search
                return await nk_search(req.query, req.location, req.filters)

            return []

        except Exception as e:
            print("❌ Platform error:", e)
            return []

    results = await asyncio.gather(*[search_platform(p) for p in platforms])

    for platform_jobs in results:
        for job in platform_jobs:
            key = f"{job.get('title','').lower()}_{job.get('company','').lower()}"
            if key not in seen:
                seen.add(key)
                all_jobs.append(job)

    return {"jobs": all_jobs, "total": len(all_jobs)}