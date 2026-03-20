"""AutoApply AI — Agent Router"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional

router = APIRouter()


class ApplyRequest(BaseModel):
    job_id: str
    platform: str
    resume_text: Optional[str] = ""
    resume_file_path: Optional[str] = None
    application_id: Optional[str] = None
    resume_id: Optional[str] = None


@router.post("/apply-job")
async def apply_job(req: ApplyRequest):
    try:
        if req.platform == "linkedin":
            from services.linkedin import easy_apply
            # Would normally load job from DB; using placeholder here
            job = {"platform_job_id": req.job_id, "easy_apply": True, "job_url": f"https://linkedin.com/jobs/view/{req.job_id}",
                   "title": "Job", "company": "Company", "description": ""}
            return await easy_apply(job, req.resume_text or "", req.resume_file_path)
        elif req.platform == "naukri":
            from services.naukri import apply
            job = {"platform_job_id": req.job_id, "job_url": f"https://naukri.com/job/{req.job_id}", "title": "Job", "company": "Company"}
            return await apply(job, req.resume_text or "")
        else:
            return {"status": "skipped", "reason": f"Platform {req.platform} not supported for automation yet"}
    except Exception as e:
        return {"status": "failed", "reason": str(e)}
