"""
AutoApply AI — Job Decision Engine (Fixed)
Handles llama3.1 JSON parsing issues with robust fallback scoring.
"""
from services.llm import llm, keyword_similarity
from config import settings

DECISION_PROMPT = """Score this job match. Respond with ONLY a JSON object, no other text.

Candidate skills: {skills}
Experience: {experience_years} years

Job title: {title}
Company: {company}
Description: {description}

Return exactly this JSON:
{{"total_score": 75, "skill_match_score": 30, "experience_match_score": 20, "company_score": 15, "salary_fit_score": 10, "decision": "apply", "decision_reason": "Good skill match", "red_flags": [], "strengths": ["React", "Node.js"]}}

Rules: total_score 0-100. decision is "apply" if total_score >= {min_score}, "manual_review" if 40-{min_score}, "skip" if below 40."""


async def score_job(job: dict, candidate: dict, min_score: int = 65) -> dict:
    """Score a job. Always returns a valid result — never crashes."""

    # Fast blacklist check
    blacklisted = [c.lower() for c in candidate.get("blacklisted_companies", [])]
    if job.get("company", "").lower() in blacklisted:
        return _make_score(0, "skip", "Blacklisted company", [], [])

    skills = candidate.get("skills", [])
    title = job.get("title", "")
    company = job.get("company", "")
    desc = job.get("description", "")
    full_text = f"{title} {desc}".lower()

    # ── Fast keyword score (always works, instant) ────────────────────────────
    matched = [s for s in skills if s.lower() in full_text]
    # Also check title keywords against candidate target roles
    target_roles = [r.lower() for r in candidate.get("target_roles", [])]
    title_match = any(role_word in title.lower() for role in target_roles for role_word in role.split())

    keyword_score = min(int((len(matched) / max(len(skills), 1)) * 80), 80)
    if title_match:
        keyword_score = min(keyword_score + 20, 100)

    fast_decision = "apply" if keyword_score >= min_score else "manual_review" if keyword_score >= 40 else "skip"

    # ── LLM score (better but may fail) ──────────────────────────────────────
    try:
        prompt = DECISION_PROMPT.format(
            skills=", ".join(skills[:15]) if skills else "Python, React, Node.js",
            experience_years=candidate.get("experience_years", 1),
            title=title,
            company=company,
            description=desc[:800],  # Keep short for faster response
            min_score=min_score,
        )

        result = await llm.complete_json(
            prompt=prompt,
            system="You are a job matching engine. Output ONLY a valid JSON object. No markdown, no explanation.",
            temperature=0.1,
            max_tokens=200,
        )

        # Validate the result has required fields and sensible values
        total = result.get("total_score", -1)
        decision = result.get("decision", "")

        if (isinstance(total, (int, float)) and 0 <= total <= 100
                and decision in ("apply", "skip", "manual_review")
                and "error" not in result):
            return {
                "total_score": int(total),
                "skill_match_score": result.get("skill_match_score", min(int(total * 0.4), 40)),
                "experience_match_score": result.get("experience_match_score", min(int(total * 0.25), 25)),
                "company_score": result.get("company_score", min(int(total * 0.2), 20)),
                "salary_fit_score": result.get("salary_fit_score", min(int(total * 0.15), 15)),
                "decision": decision,
                "decision_reason": result.get("decision_reason", "AI scored"),
                "red_flags": result.get("red_flags", []),
                "strengths": result.get("strengths", matched[:3]),
            }

        # LLM returned something but it's invalid — use keyword score
        import structlog
        structlog.get_logger().warning("LLM score invalid, using keyword fallback",
                                       total=total, decision=decision, raw=str(result)[:100])

    except Exception as e:
        import structlog
        structlog.get_logger().warning("LLM scoring failed, using keyword fallback", error=str(e)[:80])

    # ── Keyword fallback (always reliable) ───────────────────────────────────
    return _make_score(
        total=keyword_score,
        decision=fast_decision,
        reason=f"Keyword match: {len(matched)}/{len(skills)} skills ({', '.join(matched[:3])})" if matched else "No skill keywords matched in job description",
        red_flags=[] if matched else ["No matching skills found in description"],
        strengths=matched[:3],
    )


def _make_score(total: int, decision: str, reason: str, red_flags: list, strengths: list) -> dict:
    return {
        "total_score": total,
        "skill_match_score": min(int(total * 0.4), 40),
        "experience_match_score": min(int(total * 0.25), 25),
        "company_score": min(int(total * 0.2), 20),
        "salary_fit_score": min(int(total * 0.15), 15),
        "decision": decision,
        "decision_reason": reason,
        "red_flags": red_flags,
        "strengths": strengths,
    }