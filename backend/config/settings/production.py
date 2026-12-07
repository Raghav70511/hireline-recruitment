from django.core.exceptions import ImproperlyConfigured
import certifi
from .base import *

for host in (os.getenv("VERCEL_URL"), os.getenv("VERCEL_PROJECT_PRODUCTION_URL")):
    if host and host not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(host)

if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS or len(SECRET_KEY) < 50:
    raise ImproperlyConfigured(
        "Set explicit allowed hosts and a strong production secret."
    )
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
DATABASES["default"]["OPTIONS"]["sslmode"] = "verify-full"
DATABASES["default"]["OPTIONS"].setdefault("sslrootcert", certifi.where())
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
CORS_ALLOW_CREDENTIALS = True
CORS_EXPOSE_HEADERS = ["X-CSRFToken", "X-Request-ID"]
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
STORAGES["default"] = {"BACKEND": "common.blob_storage.PrivateBlobStorage"}

if not os.getenv("DATABASE_URL"):
    raise ImproperlyConfigured("Set the pooled production DATABASE_URL.")
if (
    DATABASES["default"]["HOST"].endswith(".neon.tech")
    and "-pooler." not in DATABASES["default"]["HOST"]
    and os.getenv("HIRELINE_DB_OPERATION") != "migrate"
):
    raise ImproperlyConfigured(
        "Use Neon's pooled hostname for production runtime connections."
    )

if not CORS_ALLOWED_ORIGINS or not CSRF_TRUSTED_ORIGINS:
    raise ImproperlyConfigured("Set exact HTTPS frontend CORS and CSRF origins.")
for origin in CORS_ALLOWED_ORIGINS + CSRF_TRUSTED_ORIGINS:
    if not origin.startswith("https://") or "*" in origin:
        raise ImproperlyConfigured("Production origins must use exact HTTPS URLs.")

if os.getenv("VERCEL") == "1":
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    # Leave space for multipart headers below Vercel's 4.5 MB request limit.
    RESUME_MAX_BYTES = min(RESUME_MAX_BYTES, 4 * 1024 * 1024)
    POLICY_MAX_BYTES = min(POLICY_MAX_BYTES, 4 * 1024 * 1024)
