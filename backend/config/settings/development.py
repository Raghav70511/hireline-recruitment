from .base import *

DEBUG = os.getenv("DJANGO_DEBUG", "0").lower() in {"1", "true"}
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "127.0.0.1,localhost,[::1]")
CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)
DEMO_SEED_ALLOWED = True
