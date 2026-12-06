from django.core.exceptions import ImproperlyConfigured
from .base import *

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
