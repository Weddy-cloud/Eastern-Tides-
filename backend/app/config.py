from functools import cached_property

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    log_level: str = "INFO"
    log_json: bool = False
    cors_origins: str = "http://localhost:5173"
    frontend_url: str = "http://localhost:5173"
    # Comma-separated emails that are promoted to admin on sign-in (bootstrap only).
    admin_emails: str = ""

    mongodb_uri: str
    mongodb_db_name: str = "eastern_tides"

    clerk_secret_key: str
    clerk_publishable_key: str
    clerk_webhook_secret: str = ""
    # Comma-separated list of allowed `azp` claims (frontend origins). Empty disables the check.
    clerk_authorized_parties: str = ""
    # Mirror users.role into Clerk public_metadata.role (MongoDB stays the source of truth).
    clerk_role_sync: bool = True

    cloudinary_cloud_name: str
    cloudinary_api_key: str
    cloudinary_api_secret: str

    pinecone_api_key: str
    pinecone_index_name: str = "eastern-tides"

    groq_api_key: str

    hf_api_token: str = ""

    # pinecone (default, uses PINECONE_API_KEY) | huggingface (uses HF_API_TOKEN + EMBEDDING_MODEL)
    embedding_provider: str = "pinecone"
    pinecone_embedding_model: str = "llama-text-embed-v2"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dimension: int = 384
    chunk_size: int = 500
    chunk_overlap: int = 50
    rag_top_k: int = 6
    rag_similarity_threshold: float = 0.3
    faq_match_threshold: float = 0.82
    llm_model: str = "openai/gpt-oss-120b"
    llm_fast_model: str = "openai/gpt-oss-20b"
    # Only sent to reasoning models (gpt-oss, qwen3). Reasoning tokens count toward LLM_MAX_TOKENS.
    llm_reasoning_effort: str = "low"
    llm_temperature: float = 0.2
    llm_max_tokens: int = 1024
    llm_timeout_seconds: float = 60.0
    chat_history_turns: int = 3

    # Speech microservice (Azure-backed STT/TTS). Empty URL disables voice features.
    speech_service_url: str = "https://tts-backend-5fj3.onrender.com"
    speech_timeout_seconds: float = 90.0
    speech_default_voice: str = "en-US-JennyNeural"
    speech_max_audio_mb: int = 10
    tts_max_chars: int = 2500
    # If the speech service can't transcribe, use Whisper on Groq (GROQ_API_KEY) instead.
    stt_fallback_enabled: bool = True
    stt_fallback_model: str = "whisper-large-v3-turbo"

    max_upload_mb: int = 25
    max_pdf_pages: int = 400
    ingestion_concurrency: int = 2

    rate_limit_chat_per_minute: int = 15
    rate_limit_study_per_minute: int = 5
    rate_limit_upload_per_hour: int = 60
    rate_limit_community_per_hour: int = 30
    # Read-aloud splits an answer into several synthesis calls, so this is higher than chat.
    rate_limit_speech_per_minute: int = 40

    # Upload review: extracted PDF text is sent to the LLM in batches of about this many
    # characters to be organised into sections the lecturer approves before indexing.
    content_batch_chars: int = 9000
    content_max_tokens: int = 7000
    content_concurrency: int = 2

    @field_validator("app_env")
    @classmethod
    def _normalize_env(cls, v: str) -> str:
        return v.strip().lower()

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @cached_property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @cached_property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @cached_property
    def authorized_party_list(self) -> list[str]:
        return [p.strip() for p in self.clerk_authorized_parties.split(",") if p.strip()]

    @property
    def speech_enabled(self) -> bool:
        return bool(self.speech_service_url.strip())

    @property
    def speech_max_audio_bytes(self) -> int:
        return self.speech_max_audio_mb * 1024 * 1024

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


settings = Settings()
