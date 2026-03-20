"""
AutoApply AI — Application Q&A Engine (Ollama-powered, FREE)
Answers job application form questions using local LLM.
"""
import hashlib
from typing import Optional
from services.llm import llm

# In-memory Q&A cache — avoids re-asking same questions
_cache: dict[str, dict] = {}

# Instant static answers — no LLM needed for these
STATIC_ANSWERS = {
    "authorized to work":          {"answer": "Yes", "confidence": 95},
    "eligible to work":            {"answer": "Yes", "confidence": 95},
    "require visa sponsorship":    {"answer": "No",  "confidence": 90},
    "need sponsorship":            {"answer": "No",  "confidence": 90},
    "willing to relocate":         {"answer": "Yes", "confidence": 80},
    "available for full-time":     {"answer": "Yes", "confidence": 95},
    "available immediately":       {"answer": "Yes, with 2 weeks notice", "confidence": 85},
    "currently employed":          {"answer": "Yes", "confidence": 75},
    "have a disability":           {"answer": "I prefer not to disclose", "confidence": 90},
    "veteran status":              {"answer": "I am not a veteran", "confidence": 85},
    "gender":                      {"answer": "Prefer not to disclose", "confidence": 90},
    "ethnicity":                   {"answer": "Prefer not to disclose", "confidence": 90},
}

QA_PROMPT = """You are helping fill out a job application form for a candidate.

CANDIDATE RESUME:
{resume_text}

JOB: {job_title} at {company_name}
JOB DESCRIPTION: {job_description}

FORM QUESTION: {question}
QUESTION TYPE: {question_type}
{options_block}

Provide the best answer for this candidate. Return JSON only:
{{
  "answer": "<your answer here>",
  "confidence": <integer 0-100>,
  "reasoning": "<one sentence why>"
}}

Important rules:
- Only use information from the resume — never invent facts
- For dropdown/radio: answer MUST exactly match one of the options listed
- For salary questions: give a market-appropriate range for the role
- For "tell me about yourself": 2-3 sentences tailored to the role
- Keep text answers concise and professional
- If unsure, pick the most conservative/positive option

Output ONLY the JSON object."""


async def answer_question(
    question: str,
    question_type: str,
    resume_text: str,
    job_title: str,
    company_name: str,
    job_description: str,
    options: Optional[list[str]] = None,
) -> dict:
    q_lower = question.lower()

    # 1. Static answers (instant, no LLM)
    for key, val in STATIC_ANSWERS.items():
        if key in q_lower:
            return {**val, "source": "static"}

    # 2. Cache hit
    cache_key = hashlib.md5(f"{question}{job_title}".encode()).hexdigest()
    if cache_key in _cache:
        return {**_cache[cache_key], "source": "cache"}

    # 3. LLM answer
    options_block = ""
    if options:
        options_block = "AVAILABLE OPTIONS (answer must match one exactly):\n" + "\n".join(f"- {o}" for o in options)

    prompt = QA_PROMPT.format(
        resume_text=resume_text[:3000],
        job_title=job_title,
        company_name=company_name,
        job_description=job_description[:1500],
        question=question,
        question_type=question_type,
        options_block=options_block,
    )

    try:
        result = await llm.complete_json(
            prompt=prompt,
            system="You fill out job application forms for candidates. Return JSON only, no markdown.",
            temperature=0.2,
            max_tokens=200,
        )
        if "answer" not in result:
            result = {"answer": options[0] if options else "Yes", "confidence": 50, "reasoning": "Default answer"}
    except Exception:
        result = {"answer": options[0] if options else "Yes", "confidence": 40, "reasoning": "Fallback"}

    _cache[cache_key] = result
    return {**result, "source": "llm"}
