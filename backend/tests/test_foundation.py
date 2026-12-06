from datetime import timedelta
from django.core.files.base import ContentFile
from apps.accounts.management.commands.seed_demo_data import resume_bytes
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.core.management import call_command, CommandError
from django.db import IntegrityError, OperationalError, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User, Role
from apps.applications.models import Application, ApplicationStageHistory, Source, Stage
from apps.candidates.models import CandidateProfile, Resume, SavedJob
from apps.documents.models import Document
from apps.jobs.models import Job, JobStatus
from apps.notifications.models import Notification


class FoundationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.recruiter = User.objects.create_user(
            "TEAM@Example.COM",
            "fictional-passphrase",
            role=Role.RECRUITER,
            full_name="Test Recruiter",
        )
        cls.owner = User.objects.create_user(
            "applicant@example.com", full_name="Test Applicant"
        )
        cls.profile = CandidateProfile.objects.create(
            full_name="Test Applicant", email=cls.owner.email, user=cls.owner
        )
        cls.job = Job.objects.create(
            created_by=cls.recruiter,
            title="Designer",
            department="Design",
            location="Remote",
            description="Fictional opening",
            employment_type="Full-time",
            experience_requirement="3–5 years",
        )

    def application(self, **changes):
        values = dict(
            profile=self.profile,
            job=self.job,
            source=Source.MANUAL,
            submitted={"name": self.profile.full_name},
            job_snapshot={"title": self.job.title},
        )
        return Application.objects.create(**(values | changes))

    def reject(self, operation):
        with self.assertRaises(IntegrityError), transaction.atomic():
            operation()

    def test_user_identity_and_password(self):
        self.assertEqual(self.recruiter.email, "team@example.com")
        self.assertTrue(self.recruiter.check_password("fictional-passphrase"))
        self.assertNotEqual(self.recruiter.password, "fictional-passphrase")
        self.assertFalse(self.recruiter.is_staff)
        self.assertFalse(self.owner.has_usable_password())
        self.assertEqual(
            User.objects.get_by_natural_key("TEAM@EXAMPLE.COM"), self.recruiter
        )
        self.assertEqual(self.owner.role, Role.CANDIDATE)
        self.reject(lambda: User.objects.create_user(" TEAM@example.com "))

    def test_roles_and_bulk_email_constraints(self):
        self.assertEqual(set(Role.values), {"Candidate", "Viewer", "Recruiter"})
        rows = User.objects.filter(pk=self.owner.pk)
        self.reject(lambda: rows.update(role="Admin"))
        self.reject(lambda: rows.update(email="MIXED@EXAMPLE.COM"))

    def test_unlinked_imports_and_single_account_profile(self):
        imported = CandidateProfile.objects.create(
            full_name="Imported", email=self.owner.email
        )
        self.assertIsNone(imported.user_id)
        self.reject(
            lambda: CandidateProfile.objects.filter(pk=imported.pk).update(
                user=self.owner
            )
        )
        self.assertEqual(self.profile.user, self.owner)

    def test_profile_numeric_and_structured_validation(self):
        profiles = CandidateProfile.objects.filter(pk=self.profile.pk)
        self.reject(lambda: profiles.update(years_experience=-1))
        self.reject(lambda: profiles.update(notice_days=-1))
        self.profile.work = [{"role": "Engineer"}]
        self.profile.skills = [" "]
        with self.assertRaises(ValidationError) as error:
            self.profile.full_clean()
        self.assertEqual(set(error.exception.message_dict), {"skills", "work"})

    def test_job_status_openings_and_experience(self):
        self.assertEqual(set(JobStatus.values), {"Draft", "Open", "Closed"})
        jobs = Job.objects.filter(pk=self.job.pk)
        self.reject(lambda: jobs.update(status="Published"))
        self.reject(lambda: jobs.update(openings=0))
        self.job.experience_requirement = " "
        with self.assertRaises(ValidationError):
            self.job.full_clean()

    def test_application_uniqueness_is_per_job(self):
        first = self.application(stage=Stage.INTERVIEW)
        self.reject(lambda: self.application())
        other = Job.objects.get(pk=self.job.pk)
        other.pk = None
        other.save(force_insert=True)
        second = self.application(job=other)
        self.assertEqual(second.stage, Stage.APPLIED)
        self.assertNotEqual(first.job_id, second.job_id)

    def test_history_protection_and_submission_snapshot(self):
        app = self.application()
        history = ApplicationStageHistory.objects.create(
            application=app, new_stage=Stage.APPLIED, source="system"
        )
        self.assertEqual(history.application.profile, self.profile)
        for obj in (self.job, self.profile, self.owner, app):
            with self.assertRaises(ProtectedError):
                obj.delete()
        Job.objects.filter(pk=self.job.pk).update(title="Renamed", status="Closed")
        CandidateProfile.objects.filter(pk=self.profile.pk).update(full_name="Edited")
        app.refresh_from_db()
        self.assertEqual(app.job_snapshot["title"], "Designer")
        self.assertEqual(app.submitted["name"], "Test Applicant")
        self.reject(lambda: app.history.update(new_stage="Selected"))
        self.reject(lambda: app.history.update(previous_stage=Stage.APPLIED))

    def test_import_can_retain_earlier_application_date(self):
        earlier = timezone.now() - timedelta(days=31)
        app = self.application(source=Source.CSV, applied_at=earlier)
        app.refresh_from_db()
        self.assertEqual(app.applied_at, earlier)
        self.assertGreater(app.created_at, app.applied_at)

    def test_duplicate_bookmark(self):
        SavedJob.objects.create(profile=self.profile, job=self.job)
        self.reject(lambda: SavedJob.objects.create(profile=self.profile, job=self.job))

    def test_resume_default_owner_and_retention(self):
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(override_settings(MEDIA_ROOT=directory))
        payload = resume_bytes()
        args = dict(
            profile=self.profile,
            file=ContentFile(payload, name="CV.docx"),
            original_filename="CV.docx",
            size=len(payload),
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            is_default=True,
        )
        resume = Resume.objects.create(**args)
        args["file"] = resume.file.name
        self.reject(lambda: Resume.objects.create(**args))
        self.reject(
            lambda: Resume.objects.filter(pk=resume.pk).update(
                archived_at=timezone.now()
            )
        )
        self.reject(lambda: self.application(source=Source.PORTAL))
        app = self.application(resume=resume, source=Source.PORTAL)
        with self.assertRaises(ProtectedError):
            resume.delete()
        other = CandidateProfile.objects.create(
            full_name="Other", email="other@example.com"
        )
        app.profile = other
        with self.assertRaisesMessage(ValidationError, "Resume must belong"):
            app.full_clean()
        with self.assertRaises(ValueError):
            _ = resume.file.url

    def test_notification_owner_and_read_state(self):
        app = self.application()
        n = Notification(
            recipient=self.recruiter,
            application=app,
            kind="submission",
            title="Submitted",
            message="Received",
        )
        with self.assertRaisesMessage(ValidationError, "Recipient must own"):
            n.full_clean()
        n.recipient = self.owner
        n.full_clean()
        n.save()
        self.assertEqual(
            Notification.objects.get(recipient=self.owner, read_at__isnull=True), n
        )
        n.read_at = timezone.now()
        n.save(update_fields=["read_at"])
        self.assertFalse(Notification.objects.filter(read_at__isnull=True).exists())

    def test_health_and_outage(self):
        url = reverse("health")
        self.assertEqual(self.client.get(url).json(), {"status": "ok"})
        self.assertEqual(self.client.post(url).status_code, 405)
        with patch(
            "common.health.connection.cursor",
            side_effect=OperationalError("private connection detail"),
        ):
            response = self.client.get(url)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})


class SeedTests(TestCase):
    @override_settings(DEMO_SEED_ALLOWED=False)
    def test_production_seed_is_refused(self):
        with self.assertRaises(CommandError):
            call_command("seed_demo_data", stdout=StringIO())
        self.assertFalse(User.objects.exists())

    @patch.dict("os.environ", {"DEMO_PASSWORD": "fictional-only-test"})
    def test_repeatable_fixtures_and_real_private_files(self):
        with (
            TemporaryDirectory() as directory,
            override_settings(MEDIA_ROOT=directory, DEMO_SEED_ALLOWED=True),
        ):
            call_command("seed_demo_data", stdout=StringIO())
            models = (
                User,
                Job,
                CandidateProfile,
                Application,
                ApplicationStageHistory,
                Resume,
                SavedJob,
                Notification,
                Document,
            )
            counts = [model.objects.count() for model in models]
            files = {p for p in Path(directory).rglob("*") if p.is_file()}
            self.assertEqual(len(files), 3)
            for asset in [*Resume.objects.all(), *Document.objects.all()]:
                self.assertEqual(asset.file.size, asset.size)
                asset.full_clean()
            self.assertEqual(
                set(Application.objects.values_list("stage", flat=True)),
                set(Stage.values),
            )
            self.assertTrue(CandidateProfile.objects.filter(user=None).exists())
            saved_job = Job.objects.first()
            saved_job.title = "Retained local edit"
            saved_job.save()
            call_command("seed_demo_data", stdout=StringIO())
            self.assertEqual(counts, [model.objects.count() for model in models])
            self.assertEqual(
                files, {p for p in Path(directory).rglob("*") if p.is_file()}
            )
            self.assertEqual(
                Job.objects.get(pk=saved_job.pk).title, "Retained local edit"
            )
