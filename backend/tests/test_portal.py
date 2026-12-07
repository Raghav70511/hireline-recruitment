from tempfile import TemporaryDirectory
from django.test import TestCase, override_settings, Client
from django.core.files.uploadedfile import SimpleUploadedFile
from apps.accounts.models import User
from apps.candidates.models import CandidateProfile
from apps.jobs.models import Job
from rest_framework.test import APIClient


class PortalTests(TestCase):
    def setUp(self):
        self.enterContext(
            override_settings(MEDIA_ROOT=self.enterContext(TemporaryDirectory()))
        )
        self.staff = User.objects.create_user(
            "staff@example.org", "a-sensitive-pass", role="Recruiter", full_name="Staff"
        )
        self.owner = User.objects.create_user(
            "one@example.org", "a-sensitive-pass", role="Candidate", full_name="One"
        )
        self.other = User.objects.create_user(
            "two@example.org", "a-sensitive-pass", role="Candidate", full_name="Two"
        )
        for user in (self.owner, self.other):
            CandidateProfile.objects.create(
                user=user, email=user.email, full_name=user.full_name
            )
        self.api = APIClient()
        self.job = Job.objects.create(
            title="Developer",
            department="Software",
            location="Remote",
            experience_requirement="3 years",
            employment_type="Full-time",
            description="Build software",
            status="Open",
            created_by=self.staff,
        )

    def test_session_requires_csrf_and_backend_identity(self):
        c = Client(enforce_csrf_checks=True)
        self.assertIsNone(c.get("/api/auth/me").json()["account"])
        data = {"email": self.owner.email, "password": "a-sensitive-pass"}
        self.assertEqual(
            c.post(
                "/api/auth/candidate/login", data, content_type="application/json"
            ).status_code,
            403,
        )
        result = c.post(
            "/api/auth/candidate/login",
            data,
            content_type="application/json",
            HTTP_X_CSRFTOKEN=c.cookies["csrftoken"].value,
        )
        self.assertEqual(result.json()["id"], str(self.owner.pk))
        self.assertEqual(
            c.get("/api/jobs", HTTP_X_DEMO_ROLE="Recruiter").status_code, 403
        )

    def test_resume_submission_and_stage_visibility(self):
        self.api.force_login(self.owner)
        payload = b"%PDF-1.4\nresume bytes"
        resume = self.api.post(
            "/api/candidate/resumes",
            {"file": SimpleUploadedFile("resume.pdf", payload)},
        ).json()
        rid = resume["id"]
        self.assertEqual(
            b"".join(self.api.get("/api/files/resume/" + rid).streaming_content),
            payload,
        )
        fields = dict(
            jobId=str(self.job.pk),
            resumeId=rid,
            name="One",
            email=self.owner.email,
            phone="1234567890",
            notice=0,
            experience=0,
            availability="Available",
            skills="React",
            coverLetter="My letter",
        )
        result = self.api.post("/api/candidate/applications", fields, format="json")
        self.assertEqual(result.status_code, 200, result.content)
        aid = result.json()["id"]
        self.assertEqual(
            self.api.post(
                "/api/candidate/applications", fields, format="json"
            ).status_code,
            409,
        )
        self.api.force_login(self.other)
        self.assertEqual(
            self.api.get("/api/candidate/applications/" + aid).status_code, 404
        )
        self.assertEqual(self.api.get("/api/files/resume/" + rid).status_code, 404)
        self.api.force_login(self.staff)
        self.assertEqual(
            self.api.get("/api/candidates/" + aid).json()["coverLetter"], "My letter"
        )
        self.api.patch("/api/candidates/" + aid, {"stage": "Interview"}, format="json")
        cid = self.api.post(
            "/api/assistant/chat",
            {"prompt": "Move " + aid + " to Offer"},
            format="json",
        ).json()["id"]
        convo = self.api.get("/api/assistant/conversations").json()[0]
        self.assertEqual(cid, convo["id"])
        proposal = convo["messages"][-1]["action"]["id"]
        path = "/api/assistant/actions/" + proposal + "/confirm"
        self.assertEqual(self.api.post(path).status_code, 200)
        self.assertEqual(self.api.post(path).status_code, 409)
        self.api.force_login(self.owner)
        w = self.api.get("/api/candidate/workspace").json()
        self.assertEqual(w["applications"][0]["stage"], "Offer")
        self.assertEqual(
            [h["stage"] for h in w["applications"][0]["history"]],
            ["Applied", "Interview", "Offer"],
        )
        self.assertEqual(len(w["notifications"]), 3)

    def test_import_rollback_and_policy_content(self):
        self.api.force_login(self.staff)
        row = dict(
            jobId=str(self.job.pk),
            name="Applicant",
            email="applicant@example.org",
            phone="1234567890",
            notice=15,
            experience=2,
            availability="Available",
            skills="Python",
        )
        path = "/api/candidates/import"
        self.assertEqual(
            self.api.post(path, {"records": [row, row]}, format="json").status_code, 409
        )
        self.assertEqual(self.api.get("/api/candidates").json(), [])
        self.assertEqual(
            self.api.post(path, {"records": [row]}, format="json").status_code, 200
        )
        self.api.post(
            "/api/documents",
            {"file": SimpleUploadedFile("interview.txt", b"Use a shared rubric.")},
        )
        doc = self.api.get("/api/documents").json()[0]
        self.assertEqual(doc["status"], "Ready")
        from apps.documents.search import search_documents
        from apps.documents.models import Document
        self.assertTrue(Document.objects.get(pk=doc["id"]).chunks.exists())
        found = search_documents({"query":"shared rubric"})
        self.assertIn("shared rubric", found["records"][0]["excerpt"])
