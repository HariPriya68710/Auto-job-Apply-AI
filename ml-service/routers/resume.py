"""
AutoApply AI — ML Service Routers (resume, jobs, agent, qa)
All in one file for clarity.
"""
# ── routers/resume.py ──────────────────────────────────────────────────────────
from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from typing import Optional
from services.resume_service import parse_pdf, parse_docx, analyze_match, calculate_ats_score, generate_cover_letter

router = APIRouter()


class ATSRequest(BaseModel):
    resume_text: str
    job_description: str


class TailorRequest(BaseModel):
    resume_text: str
    job_title: str
    company_name: str
    job_description: str


class CoverLetterRequest(BaseModel):
    resume_text: str
    candidate_name: str
    job_title: str
    company_name: str
    job_description: str


@router.post("/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    content = await file.read()
    filename = file.filename or ""
    if filename.endswith(".pdf"):
        parsed = parse_pdf(content)
    elif filename.endswith((".docx", ".doc")):
        parsed = parse_docx(content)
    else:
        raise HTTPException(400, "Only PDF and DOCX supported")
    return {
        "raw_text": parsed.raw_text,
        "name": parsed.name,
        "email": parsed.email,
        "phone": parsed.phone,
        "linkedin": parsed.linkedin,
        "github": parsed.github,
        "skills": parsed.skills,
    }


@router.post("/ats-score")
async def ats_score(req: ATSRequest):
    return await calculate_ats_score(req.resume_text, req.job_description)


@router.post("/tailor-resume")
async def tailor_resume(req: TailorRequest):
    return await analyze_match(req.resume_text, req.job_description, req.job_title, req.company_name)


@router.post("/cover-letter")
async def cover_letter(req: CoverLetterRequest):
    text = await generate_cover_letter(
        req.resume_text, req.candidate_name, req.job_title, req.company_name, req.job_description
    )
    return {"cover_letter": text}
