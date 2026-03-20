"""AutoApply AI — Q&A Router"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from services.qa_service import answer_question

router = APIRouter()


class QARequest(BaseModel):
    question: str
    question_type: str = "text"
    resume_text: str
    job_title: str
    company_name: str
    job_description: str
    options: Optional[list[str]] = None


@router.post("/answer-question")
async def answer(req: QARequest):
    return await answer_question(
        req.question, req.question_type, req.resume_text,
        req.job_title, req.company_name, req.job_description, req.options
    )
