import sys
if sys.platform.startswith("win"):
    import asyncio
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
"""
AutoApply AI — LinkedIn Automation
Handles login, job search, Easy Apply with AI Q&A.
"""
import asyncio
import random
from typing import Optional
from dataclasses import dataclass

import structlog
from bs4 import BeautifulSoup

from services import browser as b
from services.qa_service import answer_question
from config import settings

logger = structlog.get_logger(__name__)

_session_cookies: list = []


# ─────────────────────────────────────────────
# DATA MODEL
# ─────────────────────────────────────────────
@dataclass
class LinkedInJob:
    job_id: str
    title: str
    company: str
    location: str
    description: str
    job_url: str
    easy_apply: bool = False
    salary: str = ""
    applicant_count: str = ""
    posted_date: str = ""


# ─────────────────────────────────────────────
# LOGIN
# ─────────────────────────────────────────────
async def login(ctx) -> bool:
    global _session_cookies
    page = await ctx.new_page()
    try:
        await page.goto("https://www.linkedin.com/feed", wait_until="domcontentloaded")
        await asyncio.sleep(2)

        if "feed" in page.url:
            logger.info("✅ Already logged in")
            return True

        await page.goto("https://www.linkedin.com/login", wait_until="networkidle")

        await b.human_type(page, "#username", settings.LINKEDIN_EMAIL)
        await b.human_type(page, "#password", settings.LINKEDIN_PASSWORD)

        await page.click("[type='submit']")
        await page.wait_for_url("**/feed**", timeout=15000)

        global _session_cookies
        _session_cookies = await ctx.cookies()

        logger.info("✅ Login successful")
        return True

    except Exception as e:
        logger.error("❌ Login failed", error=str(e))
        return False

    finally:
        await page.close()


# ─────────────────────────────────────────────
# JOB SEARCH (FAST API MODE)
# ─────────────────────────────────────────────
async def search_jobs(query: str, location: str, filters: dict, max_results: int = 25) -> list[dict]:
    jobs = []

    url = f"https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords={query}&location={location}&start=0"

    async with b.new_context() as ctx:
        page = await ctx.new_page()

        try:
            await page.goto(url, wait_until="networkidle")

            content = await page.content()
            soup = BeautifulSoup(content, "html.parser")

            cards = soup.select(".base-card")
            logger.info(f"🔥 Found {len(cards)} jobs (API mode)")

            for card in cards[:max_results]:
                try:
                    title = card.select_one(".base-search-card__title")
                    company = card.select_one(".base-search-card__subtitle")
                    loc = card.select_one(".job-search-card__location")
                    link = card.select_one("a")

                    jobs.append({
                        "platform": "linkedin",
                        "platform_job_id": str(random.randint(10000, 99999)),
                        "title": title.text.strip() if title else "",
                        "company": company.text.strip() if company else "",
                        "location": loc.text.strip() if loc else "",
                        "job_url": link["href"] if link else "",
                        "description": "",
                        "easy_apply": True,   # TEMP (real check later)
                    })

                except Exception as e:
                    logger.debug("Parse error", error=str(e))

        finally:
            await page.close()

    logger.info(f"✅ Scraped {len(jobs)} jobs")
    return jobs


# ─────────────────────────────────────────────
# EASY APPLY (REAL LOGIC)
# ─────────────────────────────────────────────
async def easy_apply(job: dict, resume_text: str, resume_file_path: Optional[str] = None) -> dict:
    global _session_cookies   
    if settings.MANUAL_APPROVAL_MODE:
        return {
            "status": "pending_review",
            "job_id": job.get("platform_job_id"),
            "reason": "Manual approval ON"
        }

    async with b.new_context(cookies=_session_cookies) as ctx:

        if not _session_cookies:
            await login(ctx)

        page = await ctx.new_page()

        try:
            logger.info(f"🚀 Applying: {job['title']} @ {job['company']}")

            await page.goto(job["job_url"], wait_until="networkidle")
            await asyncio.sleep(2)

            # 🔥 REAL Easy Apply detection
            apply_btn = await page.query_selector(".jobs-apply-button--top-card")

            if not apply_btn:
                logger.warning("❌ No Easy Apply button")
                return {"status": "skipped", "reason": "No Easy Apply"}

            await apply_btn.click()
            await asyncio.sleep(2)

            # 🔥 FORM LOOP
            for _ in range(10):

                # Submit
                submit = await page.query_selector("[aria-label='Submit application']")
                if submit:
                    await submit.click()
                    await asyncio.sleep(2)

                    logger.info("✅ APPLIED SUCCESSFULLY")
                    return {"status": "applied"}

                # Resume upload
                file_input = await page.query_selector("input[type='file']")
                if file_input and resume_file_path:
                    await file_input.set_input_files(resume_file_path)

                # Text fields
                inputs = await page.query_selector_all("input, textarea")

                for inp in inputs:
                    try:
                        if await inp.input_value():
                            continue

                        label = await _get_label(page, inp)
                        if not label:
                            continue

                        ans = await answer_question(
                            label,
                            "text",
                            resume_text,
                            job.get("title", ""),
                            job.get("company", ""),
                            job.get("description", "")
                        )

                        await inp.fill(ans["answer"])
                        await asyncio.sleep(0.3)

                    except:
                        continue

                # Next button
                nxt = await page.query_selector("[aria-label='Continue to next step']")
                if nxt:
                    await nxt.click()
                    await asyncio.sleep(1.5)
                else:
                    break

            return {"status": "failed", "reason": "Form incomplete"}

        except Exception as e:
            logger.error("❌ Apply failed", error=str(e))
            return {"status": "failed", "reason": str(e)}

        finally:
            await page.close()


# ─────────────────────────────────────────────
# LABEL EXTRACTOR
# ─────────────────────────────────────────────
async def _get_label(page, el) -> Optional[str]:
    try:
        aria = await el.get_attribute("aria-label")
        if aria:
            return aria.strip()

        ph = await el.get_attribute("placeholder")
        if ph:
            return ph

        return None
    except:
        return None