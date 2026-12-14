# Search Service 설정 — 환경 변수 기반
import os

KAFKA_BOOTSTRAP_SERVERS = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "msa-kafka:9092")
KAFKA_TOPIC_POST_EVENTS = os.getenv("KAFKA_TOPIC_POST_EVENTS", "post.events")

POSTGRES_HOST = os.getenv("POSTGRES_HOST", "db-search")
POSTGRES_PORT = int(os.getenv("POSTGRES_PORT", "5432"))
POSTGRES_DB = os.getenv("POSTGRES_DB", "mk_search")
POSTGRES_USER = os.getenv("POSTGRES_USER", "postgres")
POSTGRES_PASSWORD = os.getenv("POSTGRES_PASSWORD", "changeme")

DATABASE_URL = (
    f"postgresql://{POSTGRES_USER}:{POSTGRES_PASSWORD}"
    f"@{POSTGRES_HOST}:{POSTGRES_PORT}/{POSTGRES_DB}"
)

# 영어 전용 MiniLM 은 한국어 글을 거의 구분하지 못한다.
EMBEDDING_MODEL = "intfloat/multilingual-e5-small"
EMBEDDING_DIM = 384
