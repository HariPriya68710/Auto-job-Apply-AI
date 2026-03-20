import sys
if sys.platform.startswith("win"):
    import asyncio
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
"""AutoApply AI — Naukri Automation"""
import asyncio
import random
from typing import Optional
import structlog
from services import browser as b
from services.qa_service import answer_question
from config import settings

logger = structlog.get_logger(__name__)
_session_cookies: list = []


async def login(ctx) -> bool:
    page = await ctx.new_page()
    try:
        await page.goto("https://www.naukri.com", wait_until="networkidle")
        await b.human_delay(2, 3)
        login_btn = await page.query_selector("[href*='login'], .nI-gNb-log-in")
        if login_btn:
            await login_btn.click()
            await asyncio.sleep(1.5)
        email_input = await page.wait_for_selector("input[placeholder*='Email'], #usernameField", timeout=8000)
        await b.human_type(page, "#usernameField", settings.NAUKRI_EMAIL)
        await b.human_delay(0.5, 1.0)
        await b.human_type(page, "input[type='password']", settings.NAUKRI_PASSWORD)
        await b.human_delay(0.4, 0.8)
        submit = await page.query_selector("button[type='submit'], .loginButton")
        if submit:
            await submit.click()
            await asyncio.sleep(3)
        global _session_cookies
        _session_cookies = await ctx.cookies()
        logger.info("Naukri: Login successful")
        return True
    except Exception as e:
        logger.error("Naukri login failed", error=str(e))
        return False
    finally:
        await page.close()


async def search_jobs(query: str, location: str, filters: dict, max_results: int = 25) -> list[dict]:
    jobs = []
    slug_q = query.lower().replace(" ", "-")
    slug_l = location.lower().replace(" ", "-").replace(",", "")
    url = f"https://www.naukri.com/{slug_q}-jobs-in-{slug_l}"

    async with b.new_context(cookies=_session_cookies) as ctx:
        if not _session_cookies:
            await login(ctx)
        page = await ctx.new_page()
        await page.route("**/{analytics,tracking}**", lambda r: r.abort())
        try:
            await page.goto(url, wait_until="networkidle", timeout=30000)
            await b.human_delay(2, 4)
            for _ in range(4):
                await b.scroll_human(page, "down", 600)
                await asyncio.sleep(1.0)

            cards = await page.query_selector_all(".jobTupleHeader, article.jobTuple, [data-job-id]")
            logger.info(f"Naukri: {len(cards)} cards found")

            for card in cards[:max_results]:
                try:
                    job_id = await card.get_attribute("data-job-id") or str(random.randint(10000, 99999))
                    title_el = await card.query_selector(".title a, h2 a, .tupleLink")
                    if not title_el:
                        continue
                    title = (await title_el.inner_text()).strip()
                    job_url = await title_el.get_attribute("href") or ""
                    if job_url and not job_url.startswith("http"):
                        job_url = "https://www.naukri.com" + job_url
                    company_el = await card.query_selector(".subTitle a, .comp-name")
                    company = (await company_el.inner_text()).strip() if company_el else ""
                    loc_el = await card.query_selector(".loc span, .locWdth")
                    location_txt = (await loc_el.inner_text()).strip() if loc_el else ""
                    sal_el = await card.query_selector(".sal span")
                    salary = (await sal_el.inner_text()).strip() if sal_el else ""
                    skill_tags = await card.query_selector_all(".tags li")
                    skills = [(await t.inner_text()).strip() for t in skill_tags]
                    desc_el = await card.query_selector(".job-description, .ellipsis")
                    desc = (await desc_el.inner_text()).strip() if desc_el else ""

                    if title and company:
                        jobs.append({
                            "platform": "naukri",
                            "platform_job_id": job_id,
                            "title": title,
                            "company": company,
                            "location": location_txt,
                            "description": desc[:4000],
                            "job_url": job_url,
                            "easy_apply": True,
                            "salary": salary,
                            "skills_required": skills,
                        })
                    await asyncio.sleep(random.uniform(0.3, 0.8))
                except Exception as e:
                    logger.debug("Naukri card error", error=str(e))
        finally:
            await page.close()

    logger.info(f"Naukri: Scraped {len(jobs)} jobs")
    return jobs


async def apply(job: dict, resume_text: str) -> dict:
    if settings.MANUAL_APPROVAL_MODE:
        return {"status": "pending_review", "reason": "Manual approval required"}

    async with b.new_context(cookies=_session_cookies) as ctx:
        page = await ctx.new_page()
        try:
            await page.goto(job["job_url"], wait_until="networkidle")
            await b.human_delay(2, 3)
            apply_btn = await page.query_selector(".apply-button, button[id*='apply']")
            if not apply_btn:
                return {"status": "failed", "reason": "Apply button not found"}
            await apply_btn.click()
            await b.human_delay(2, 4)
            cover_modal = await page.query_selector("textarea[name='coverLetter'], #coverLetter")
            if cover_modal:
                note = f"I am excited to apply for {job['title']} at {job['company']}. My background in full-stack development aligns well with your requirements."
                await b.human_type(page, "textarea[name='coverLetter']", note)
                await b.human_delay(0.5, 1.0)
            submit = await page.query_selector("button[type='submit'], .submit-btn")
            if submit:
                await submit.click()
                await b.human_delay(2, 3)
            logger.info("Naukri: Applied!", job=job.get("title"))
            return {"status": "applied"}
        except Exception as e:
            return {"status": "failed", "reason": str(e)}
        finally:
            await page.close()
