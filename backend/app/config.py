from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"

    mongodb_uri: str
    mongodb_db_name: str = "eastern_tides"

    clerk_secret_key: str
    clerk_publishable_key: str
    clerk_webhook_secret: str = ""

    cloudinary_cloud_name: str
    cloudinary_api_key: str
    cloudinary_api_secret: str

    pinecone_api_key: str
    pinecone_index_name: str = "eastern-tides"

    groq_api_key: str

    hf_api_token: str = ""

    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dimension: int = 384
    chunk_size: int = 500
    chunk_overlap: int = 50
    rag_top_k: int = 5
    rag_similarity_threshold: float = 0.3
    llm_model: str = "llama-3.3-70b-versatile"
    llm_temperature: float = 0.2
    llm_max_tokens: int = 1024

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
