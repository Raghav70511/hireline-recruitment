from secrets import token_urlsafe

from django.test import Client, TestCase

from apps.accounts.models import Role, User


class PortalAuthenticationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.password = token_urlsafe(32)
        cls.users = {}
        for role in Role:
            cls.users[role] = User.objects.create_user(
                f"{role.value.lower()}@example.test",
                cls.password,
                role=role,
                full_name=role.value,
            )
        cls.admin = User.objects.create_superuser(
            "admin@example.test",
            cls.password,
            full_name="Administrator",
        )

    def attempt(self, path, email, password):
        client = Client(enforce_csrf_checks=True)
        client.get("/api/auth/me")
        response = client.post(
            path,
            {"email": email, "password": password},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
        )
        return response, client

    def test_portal_roles_and_session_contract(self):
        for path, roles in [
            ("/api/auth/login", {Role.RECRUITER, Role.VIEWER}),
            ("/api/auth/candidate/login", {Role.CANDIDATE}),
        ]:
            for user in [*self.users.values(), self.admin]:
                with self.subTest(path=path, role=user.portal_role):
                    result, client = self.attempt(
                        path, user.email.upper(), self.password
                    )
                    account = client.get("/api/auth/me").json()["account"]
                    if user.portal_role in roles:
                        self.assertEqual(result.status_code, 200)
                        self.assertEqual(account, result.json())
                        self.assertEqual(account["id"], str(user.pk))
                        self.assertTrue(client.cookies["sessionid"]["httponly"])
                    else:
                        self.assertEqual(result.status_code, 401)
                        self.assertIsNone(account)

    def test_invalid_and_inactive_credentials(self):
        recruiter = self.users[Role.RECRUITER]
        attempts = [
            (recruiter.email, token_urlsafe()),
            ("missing@example.test", self.password),
        ]
        for email, password in attempts:
            response, client = self.attempt("/api/auth/login", email, password)
            self.assertEqual(response.status_code, 401)
            self.assertIsNone(client.get("/api/auth/me").json()["account"])
        for role, path in [
            (Role.CANDIDATE, "/api/auth/candidate/login"),
            (Role.RECRUITER, "/api/auth/login"),
        ]:
            user = self.users[role]
            user.is_active = False
            user.save(update_fields=["is_active"])
            response, client = self.attempt(path, user.email, self.password)
            self.assertEqual(response.status_code, 401)
            self.assertIsNone(client.get("/api/auth/me").json()["account"])

    def test_native_admin_login_and_portal_permissions(self):
        for user in [self.admin, *self.users.values()]:
            with self.subTest(role=user.portal_role):
                client = Client()
                result = client.post(
                    "/admin/login/?next=/admin/",
                    {"username": user.email, "password": self.password},
                )
                if user.is_staff:
                    self.assertRedirects(result, "/admin/")
                    self.assertEqual(
                        client.get("/api/auth/me").json()["account"]["role"], "Admin"
                    )
                    for path in ["/api/jobs", "/api/candidate/workspace"]:
                        self.assertEqual(client.get(path).status_code, 403)
                else:
                    self.assertEqual(result.status_code, 200)
                    self.assertIsNone(client.get("/api/auth/me").json()["account"])
        self.admin.is_active = False
        self.admin.save(update_fields=["is_active"])
        self.client.post(
            "/admin/login/", {"username": self.admin.email, "password": self.password}
        )
        self.assertIsNone(self.client.get("/api/auth/me").json()["account"])
