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
DATABASES["default"]["OPTIONS"].setdefault(
    "sslrootcert", certifi.where()
)
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")

if os.getenv("VERCEL") == "1":
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    STORAGES["default"] = {"BACKEND": "common.blob_storage.PrivateBlobStorage"}
    # Leave space for multipart headers below Vercel's 4.5 MB request limit.
    RESUME_MAX_BYTES = min(RESUME_MAX_BYTES, 4 * 1024 * 1024)
    POLICY_MAX_BYTES = min(POLICY_MAX_BYTES, 4 * 1024 * 1024)
