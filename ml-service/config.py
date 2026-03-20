"""ML Service config — reads from shared .env"""
import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='../.env', extra='ignore')

    # Ollama (FREE)
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.1"
    OLLAMA_EMBED_MODEL: str = "nomic-embed-text"

    # Optional cloud fallback
    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""

    # Platform credentials
    LINKEDIN_EMAIL: str = ""
    LINKEDIN_PASSWORD: str = ""
    NAUKRI_EMAIL: str = ""
    NAUKRI_PASSWORD: str = ""
    INDEED_EMAIL: str = ""
    INDEED_PASSWORD: str = ""

    # Safety
    MANUAL_APPROVAL_MODE: bool = True
    MAX_APPS_PER_DAY: int = 10
    MIN_MATCH_SCORE: int = 10
    REQUEST_DELAY_MIN: float = 2.0
    REQUEST_DELAY_MAX: float = 8.0

    # Browser
    HEADLESS: bool = False
    BROWSER_TIMEZONE: str = "Asia/Kolkata"


settings = Settings()
