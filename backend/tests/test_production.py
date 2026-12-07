from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from unittest.mock import patch

from django.db import DatabaseError, close_old_connections, connections
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from apps.accounts.models import RequestRateLimit, User
from common.rate_limits import consume


class ProductionAPITests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            "recruiter@example.test",
            "test-password-only",
            role="Recruiter",
            full_name="Recruiter",
        )

    @override_settings(LOGIN_RATE_LIMIT=2)
    def test_login_limit_is_shared_across_sessions(self):
        for expected in [401, 401, 429]:
            response = Client().post(
                "/api/auth/login",
                {"email": self.user.email, "password": "incorrect"},
                content_type="application/json",
            )
            self.assertEqual(response.status_code, expected)
        self.assertGreater(int(response["Retry-After"]), 0)

    @override_settings(API_RATE_LIMIT=2)
    def test_authenticated_limit_is_shared_across_sessions(self):
        for expected in [200, 200, 429]:
            client = Client()
            client.force_login(self.user)
            response = client.get("/api/jobs")
            self.assertEqual(response.status_code, expected)

    @override_settings(
        CORS_ALLOWED_ORIGINS=["https://frontend.example.test"],
        CORS_ALLOW_CREDENTIALS=True,
        CORS_EXPOSE_HEADERS=["X-CSRFToken"],
        CSRF_TRUSTED_ORIGINS=["https://frontend.example.test"],
        SESSION_COOKIE_SECURE=True,
    )
    def test_cross_origin_csrf_and_cookie_contract(self):
        client = Client(enforce_csrf_checks=True)
        response = client.get(
            "/api/auth/me", secure=True, HTTP_ORIGIN="https://frontend.example.test"
        )
        token = response["X-CSRFToken"]
        login = client.post(
            "/api/auth/login",
            {"email": self.user.email, "password": "test-password-only"},
            content_type="application/json",
            secure=True,
            HTTP_ORIGIN="https://frontend.example.test",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(login.status_code, 200)
        self.assertNotEqual(login["X-CSRFToken"], token)
        self.assertEqual(
            login["Access-Control-Allow-Origin"], "https://frontend.example.test"
        )
        self.assertEqual(login["Access-Control-Allow-Credentials"], "true")
        self.assertTrue(client.cookies["sessionid"]["secure"])
        self.assertTrue(client.cookies["sessionid"]["httponly"])
        rejected = client.post(
            "/api/auth/logout",
            content_type="application/json",
            secure=True,
            HTTP_ORIGIN="https://untrusted.example.test",
            HTTP_X_CSRFTOKEN=login["X-CSRFToken"],
        )
        self.assertEqual(rejected.status_code, 403)

    def test_api_errors_are_json_and_do_not_expose_exception_details(self):
        self.client.force_login(self.user)
        with patch(
            "portal.recruiter.read.applications",
            side_effect=RuntimeError("secret-value"),
        ):
            response = self.client.get("/api/candidates")
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("secret-value", response.content.decode())
        self.assertIn("requestId", response.json())
        self.assertEqual(response["Cache-Control"], "private, no-store")
        with override_settings(DEBUG=False):
            response = self.client.get("/api/unknown")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json(), {"message": "Record unavailable."})

    def test_limiter_fails_closed_and_health_still_reports_connectivity(self):
        with patch(
            "common.middleware.consume", side_effect=DatabaseError("private DSN")
        ):
            response = self.client.get("/api/auth/me")
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("private DSN", response.content.decode())
            self.assertEqual(self.client.get("/api/health/").status_code, 200)

    def test_expired_window_resets(self):
        self.assertTrue(consume("test", "identity", 1, 60)[0])
        self.assertFalse(consume("test", "identity", 1, 60)[0])
        RequestRateLimit.objects.update(
            expires_at=timezone.now() - timedelta(seconds=1)
        )
        self.assertTrue(consume("test", "identity", 1, 60)[0])


class ConcurrentRateLimitTests(TransactionTestCase):
    def test_parallel_requests_cannot_exceed_limit(self):
        def request(_):
            close_old_connections()
            try:
                return consume("concurrent", "shared-user", 5, 60)[0]
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(request, range(12)))
        self.assertEqual(sum(results), 5)
