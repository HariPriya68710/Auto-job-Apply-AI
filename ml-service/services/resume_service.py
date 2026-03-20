"""
AutoApply AI — Resume Parser & Optimizer (Ollama-powered, FREE)
"""
import re
import io
from dataclasses import dataclass, field
from typing import Optional

import fitz
from docx import Document

from services.llm import llm, keyword_similarity


@dataclass
class ParsedResume:
    raw_text: str
    name: str = ""
    email: str = ""
    phone: str = ""
    linkedin: str = ""
    github: str = ""
    skills: list[str] = field(default_factory=list)


def parse_pdf(content: bytes) -> ParsedResume:
    doc = fitz.open(stream=content, filetype="pdf")
    text = "".join(page.get_text() for page in doc)
    doc.close()
    return _extract(text)


def parse_docx(content: bytes) -> ParsedResume:
    doc = Document(io.BytesIO(content))
    text = "\n".join(p.text for p in doc.paragraphs)
    return _extract(text)


def _extract(text: str) -> ParsedResume:
    r = ParsedResume(raw_text=text)
    m = re.search(r'[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}', text)
    if m: r.email = m.group()
    m = re.search(r'(\+91[\s-]?)?[6-9]\d{9}', text)
    if m: r.phone = m.group().strip()
    m = re.search(r'linkedin\.com/in/[\w-]+', text, re.I)
    if m: r.linkedin = m.group()
    m = re.search(r'github\.com/[\w-]+', text, re.I)
    if m: r.github = m.group()
    lines = [l.strip() for l in text.split('\n') if l.strip()]
    if lines and len(lines[0].split()) <= 5 and '@' not in lines[0]:
        r.name = lines[0]
    r.skills = _extract_skills(text)
    return r


def _extract_skills(text: str) -> list[str]:
    pattern = re.compile(r'SKILLS?\s*\n(.*?)(?=\n[A-Z][A-Z\s]{3,}\n|\Z)', re.DOTALL | re.I)
    m = pattern.search(text)
    if not m:
        return []
    raw = re.split(r'[,|\n•·\-]', m.group(1))
    skills = []
    for s in raw:
        s = re.sub(r'^[^:]+:', '', s).strip()
        s = re.sub(r'^[-•·*\s]+', '', s).strip()
        if 2 < len(s) < 60:
            skills.append(s)
    return skills[:50]


# ── Prompts optimised for Llama/Mistral/Qwen ─────────────────────────────────
# These are more explicit than the OpenAI versions because local models
# need clearer instructions to reliably output valid JSON.

TAILOR_PROMPT = """You are an ATS resume expert. Analyze the resume against the job description.

RESUME:
{resume_text}

JOB DESCRIPTION:
{job_description}

Return a JSON object with EXACTLY these keys:
{{
  "match_score": <integer 0-100>,
  "missing_skills": ["skill1", "skill2"],
  "matching_skills": ["skill1", "skill2"],
  "required_skills": ["skill1", "skill2"],
  "tailored_summary": "2-sentence professional summary for this specific role",
  "tailored_bullets": ["achievement bullet 1", "achievement bullet 2", "achievement bullet 3"],
  "ats_keywords": ["keyword1", "keyword2", "keyword3"],
  "gap_analysis": "one sentence about main gaps",
  "recommendation": "apply"
}}

For recommendation use: "apply" if score >= 65, "maybe" if 45-64, "skip" if below 45.
Output ONLY the JSON object, nothing else."""


ATS_PROMPT = """Rate this resume's ATS match for the job on a scale of 0-100.

Resume snippet: {resume_text}

Job description: {job_description}

Return JSON only:
{{
  "score": <integer 0-100>,
  "grade": "<A+, A, B+, B, C, or D>",
  "top_keywords": ["kw1", "kw2", "kw3"],
  "missing": ["missing1", "missing2"]
}}"""


COVER_LETTER_PROMPT = """Write a professional cover letter for this job application.

Candidate: {candidate_name}
Role: {job_title} at {company_name}
Resume highlights: {resume_text}
Job description: {job_description}

Requirements:
- 3 paragraphs, 200-250 words total
- First line must NOT start with "I am applying for"
- Connect 2 specific experiences from the resume to the job requirements
- Be authentic and professional
- End with a clear call to action

Return ONLY the cover letter text, no JSON, no explanation."""


async def analyze_match(resume_text: str, job_description: str, job_title: str, company: str) -> dict:
    prompt = TAILOR_PROMPT.format(
        resume_text=resume_text[:5000],
        job_description=job_description[:3000],
    )
    result = await llm.complete_json(
        prompt=prompt,
        system="You are an expert ATS resume optimizer. Output only valid JSON, no markdown.",
        temperature=0.1,
        max_tokens=1500,
    )
    # Fallback values if LLM returns malformed JSON
    return {
        "match_score": result.get("match_score", 50),
        "missing_skills": result.get("missing_skills", []),
        "matching_skills": result.get("matching_skills", []),
        "required_skills": result.get("required_skills", []),
        "tailored_summary": result.get("tailored_summary", ""),
        "tailored_bullets": result.get("tailored_bullets", []),
        "ats_keywords": result.get("ats_keywords", []),
        "gap_analysis": result.get("gap_analysis", ""),
        "recommendation": result.get("recommendation", "maybe"),
    }


async def calculate_ats_score(resume_text: str, job_description: str) -> dict:
    # Fast keyword score (instant, no LLM)
    keyword_score = int(keyword_similarity(resume_text, job_description) * 200)
    keyword_score = min(keyword_score, 100)

    # LLM score for better accuracy
    prompt = ATS_PROMPT.format(
        resume_text=resume_text[:2000],
        job_description=job_description[:2000],
    )
    try:
        result = await llm.complete_json(
            prompt=prompt,
            system="You are an ATS expert. Return JSON only.",
            temperature=0.1,
            max_tokens=200,
        )
        score = result.get("score", keyword_score)
        grade = result.get("grade", _score_to_grade(score))
        return {
            "total_score": score,
            "keyword_score": keyword_score,
            "semantic_score": score,
            "grade": grade,
            "top_keywords": result.get("top_keywords", []),
            "missing": result.get("missing", []),
        }
    except Exception:
        return {
            "total_score": keyword_score,
            "keyword_score": keyword_score,
            "semantic_score": keyword_score,
            "grade": _score_to_grade(keyword_score),
            "top_keywords": [],
            "missing": [],
        }


async def generate_cover_letter(
    resume_text: str, candidate_name: str, job_title: str,
    company_name: str, job_description: str
) -> str:
    prompt = COVER_LETTER_PROMPT.format(
        candidate_name=candidate_name,
        job_title=job_title,
        company_name=company_name,
        resume_text=resume_text[:2500],
        job_description=job_description[:1500],
    )
    resp = await llm.complete(
        prompt=prompt,
        system="You are an expert career coach writing authentic cover letters.",
        temperature=0.6,
        max_tokens=500,
    )
    return resp.content


def _score_to_grade(score: int) -> str:
    if score >= 85: return "A+"
    if score >= 75: return "A"
    if score >= 65: return "B+"
    if score >= 55: return "B"
    if score >= 45: return "C"
    return "D"
