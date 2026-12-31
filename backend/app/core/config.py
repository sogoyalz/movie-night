from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field, field_validator


class Settings(BaseSettings):
    APP_NAME: str = "Movie Night API"
    APP_VERSION: str = "0.2.0"
    API_V1_PREFIX: str = "/api"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"

    DATABASE_URL: str = "sqlite:///./movie_analytics.db"
    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        # Hosting providers supply libpq URLs; explicitly select the installed driver.
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value

    REDIS_URL: str = "redis://localhost:6379/0"
    # Declares that exactly one API process serves all traffic, so limits may be
    # kept in memory when REDIS_URL is blank. Never enable with several processes.
    SINGLE_INSTANCE: bool = False

    TMDB_API_KEY: str = ""
    YOUTUBE_API_KEY: str = ""
    OMDB_API_KEY: str = ""
    # Movie Night host: reads a typed mood into fixed choices, never picks films.
    ENABLE_HOST_AI: bool = False
    CLOUDFLARE_ACCOUNT_ID: str = ""
    CLOUDFLARE_API_TOKEN: str = ""
    HOST_AI_MODEL: str = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    HOST_AI_CALLS_PER_DAY: int = Field(120, ge=1, le=10000)
    USE_LIGHTWEIGHT_SENTIMENT: bool = True
    REDDIT_CLIENT_ID: str = ""
    REDDIT_CLIENT_SECRET: str = ""

    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
    ]
    TRUSTED_HOSTS: list[str] = [
        "localhost",
        "127.0.0.1",
    ]
    PROXY_SHARED_SECRET: str = ""
    ENABLE_USER_FEATURES: bool = False
    ENABLE_RAG: bool = False
    ENABLE_DOCS: bool = True
    ENABLE_STARTUP_SYNC: bool = True
    ENABLE_JOB_WORKER: bool = True
    ENABLE_PERIODIC_SYNC: bool = False
    ENABLE_RATE_LIMIT: bool = True
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = 120
    RATE_LIMIT_BURST_REQUESTS: int = 20
    ENABLE_GZIP: bool = True
    STARTUP_SYNC_TIMEOUT_SECONDS: int = 900
    STARTUP_SYNC_ASYNC: bool = True
    AUTO_CREATE_TABLES: bool = True

    SECRET_KEY: str = "change-me-in-production"
    ADMIN_API_KEY: str = ""
    ERASURE_LEDGER_PATH: str = ""
    ERASURE_LEDGER_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def youtube_api_configured(self) -> bool:
        return bool(self.YOUTUBE_API_KEY.strip())

    @property
    def omdb_api_configured(self) -> bool:
        return bool(self.OMDB_API_KEY.strip())

    @property
    def tmdb_api_configured(self) -> bool:
        return bool(self.TMDB_API_KEY.strip())

    @property
    def host_ai_configured(self) -> bool:
        return bool(self.CLOUDFLARE_ACCOUNT_ID.strip() and self.CLOUDFLARE_API_TOKEN.strip())

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def in_process_limits(self) -> bool:
        """A configured Redis always wins, so its outages still fail closed."""
        return self.SINGLE_INSTANCE and not self.REDIS_URL.strip()

    @property
    def docs_enabled(self) -> bool:
        return self.ENABLE_DOCS and not self.is_production


settings = Settings()
