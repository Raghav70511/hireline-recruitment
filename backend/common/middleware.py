import logging
import os
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import BadRequest, PermissionDenied, SuspiciousOperation
from django.db import DatabaseError
from django.http import Http404, JsonResponse
from vercel.blob import BlobError
from .rate_limits import consume

logger = logging.getLogger(__name__)


class APIProtectionMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.request_id = uuid4().hex
        response = self.check_limit(request)
        if response is None:
            response = self.get_response(request)
        if request.path.startswith(("/api/", "/admin/")):
            response["Cache-Control"] = "private, no-store"
            response["Vercel-CDN-Cache-Control"] = "no-store"
            response["X-Request-ID"] = request.request_id
        return response

    def check_limit(self, request):
        if not settings.RATE_LIMITS_ENABLED or request.method == "OPTIONS":
            return None
        if request.path.rstrip("/") == "/api/health":
            return None
        ip = request.META.get("REMOTE_ADDR", "unknown")
        if os.getenv("VERCEL") == "1":
            ip = (
                request.META.get("HTTP_X_VERCEL_FORWARDED_FOR", ip)
                .split(",")[0]
                .strip()
            )
        if request.method == "POST" and request.path in {
            "/api/auth/login",
            "/api/auth/candidate/login",
            "/admin/login/",
        }:
            policy = ("login", ip, settings.LOGIN_RATE_LIMIT, 600)
        elif (
            request.method == "POST" and request.path == "/api/auth/candidate/register"
        ):
            policy = ("registration", ip, settings.REGISTRATION_RATE_LIMIT, 3600)
        elif request.path == "/api/assistant/chat":
            policy = (
                "assistant",
                str(request.user.pk) if request.user.is_authenticated else ip,
                settings.AI_RATE_LIMIT,
                60,
            )
        elif request.path.startswith("/api/"):
            policy = (
                "api",
                str(request.user.pk) if request.user.is_authenticated else ip,
                settings.API_RATE_LIMIT,
                60,
            )
        else:
            return None
        try:
            allowed, retry_after = consume(*policy)
        except DatabaseError:
            logger.error("Rate limiter unavailable request_id=%s", request.request_id)
            response = JsonResponse(
                {"message": "Service temporarily unavailable."}, status=503
            )
            response["Retry-After"] = "5"
            return response
        if allowed:
            return None
        response = JsonResponse(
            {"message": "Too many requests. Try again later."}, status=429
        )
        response["Retry-After"] = str(retry_after)
        return response

    def process_exception(self, request, exception):
        if not request.path.startswith("/api/"):
            return None
        if isinstance(exception, (Http404, PermissionDenied)):
            return None
        logger.error(
            "API request failed request_id=%s exception_type=%s",
            request.request_id,
            type(exception).__name__,
        )
        status = 500
        if isinstance(exception, (DatabaseError, BlobError)):
            status = 503
        if isinstance(exception, (BadRequest, SuspiciousOperation)):
            status = 400
        return JsonResponse(
            {
                "message": "The request could not be completed.",
                "requestId": request.request_id,
            },
            status=status,
        )
