"""
AutoApply AI — Browser Automation Engine (STEALTH PRO)
Windows Proactor fix applied at import time.
"""
import sys
import asyncio

# Windows fix — must happen before ANY playwright import
if sys.platform.startswith("win"):
    if not isinstance(asyncio.get_event_loop_policy(), asyncio.WindowsProactorEventLoopPolicy):
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    loop = asyncio.ProactorEventLoop()
    asyncio.set_event_loop(loop)

import random
from typing import Optional
from contextlib import asynccontextmanager

import structlog
from playwright.async_api import async_playwright, Browser, BrowserContext, Page

from config import settings

logger = structlog.get_logger(__name__)

_playwright = None
_browser: Optional[Browser] = None


async def get_browser() -> Browser:
    global _playwright, _browser

    if _browser and _browser.is_connected():
        return _browser

    _playwright = await async_playwright().start()

    _browser = await _playwright.chromium.launch(
        headless=False,
        args=[
            "--start-maximized",
            "--disable-blink-features=AutomationControlled",
            "--disable-infobars",
            "--no-sandbox",
            "--disable-dev-shm-usage",
        ],
        slow_mo=30,
    )

    logger.info("🔥 Browser launched (STEALTH MODE)")
    return _browser


async def close_browser():
    global _browser, _playwright
    if _browser:
        await _browser.close()
        _browser = None
    if _playwright:
        await _playwright.stop()
        _playwright = None


@asynccontextmanager
async def new_context(cookies: Optional[list] = None):
    browser = await get_browser()

    ctx = await browser.new_context(
        viewport={"width": 1366, "height": 768},
        user_agent=_real_user_agent(),
        locale="en-US",
        timezone_id="Asia/Kolkata",
        java_script_enabled=True,
    )

    await ctx.add_init_script(_stealth_js())

    if cookies:
        await ctx.add_cookies(cookies)

    try:
        yield ctx
    finally:
        await ctx.close()


async def human_delay(min_s: float = 1.0, max_s: float = 2.5):
    await asyncio.sleep(random.uniform(min_s, max_s))


async def human_type(page: Page, selector: str, text: str):
    await page.click(selector)
    for char in text:
        await page.type(selector, char, delay=random.uniform(40, 120))


async def bezier_click(page: Page, selector: str, timeout: int = 10000):
    el = await page.wait_for_selector(selector, timeout=timeout)
    if not el:
        return

    box = await el.bounding_box()
    if not box:
        return await el.click()

    x = box["x"] + random.uniform(5, box["width"] - 5)
    y = box["y"] + random.uniform(5, box["height"] - 5)

    await page.mouse.move(x, y)
    await asyncio.sleep(random.uniform(0.1, 0.3))
    await page.mouse.click(x, y)


async def scroll_human(page: Page, direction: str = "down", amount: int = 800):
    for _ in range(random.randint(3, 6)):
        await page.mouse.wheel(0, amount if direction == "down" else -amount)
        await asyncio.sleep(random.uniform(0.2, 0.6))


async def safe_text(page: Page, selector: str) -> str:
    try:
        el = await page.query_selector(selector)
        return (await el.inner_text()).strip() if el else ""
    except:
        return ""


def _real_user_agent():
    return random.choice([
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    ])


def _stealth_js():
    return """
Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
window.chrome = { runtime: {} };
const originalQuery = window.navigator.permissions.query;
window.navigator.permissions.query = (parameters) =>
    parameters.name === 'notifications'
        ? Promise.resolve({ state: Notification.permission })
        : originalQuery(parameters);
const getParameter = WebGLRenderingContext.prototype.getParameter;
WebGLRenderingContext.prototype.getParameter = function(parameter) {
    if (parameter === 37445) return "Intel Inc.";
    if (parameter === 37446) return "Intel Iris OpenGL Engine";
    return getParameter(parameter);
};
"""