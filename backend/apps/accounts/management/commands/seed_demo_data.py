import os
from io import BytesIO
from uuid import NAMESPACE_URL, uuid5
from zipfile import ZipFile

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.utils import timezone

from apps.accounts.models import Role, User
from apps.applications.models import (
    Application,
    ApplicationStageHistory,
    ChangeSource,
    Source,
    Stage,
)
from apps.candidates.models import Availability, CandidateProfile, Resume, SavedJob
from apps.documents.models import Document
from apps.jobs.models import Employment, Job, JobStatus
from apps.notifications.models import Notification, NoticeType


def fixture_id(model, key):
    return uuid5(NAMESPACE_URL, f"urn:hireline:demo:v1:{model._meta.label}:{key}")


def fixture(model, key, **values):
    return model.objects.get_or_create(pk=fixture_id(model, key), defaults=values)[0]


def resume_bytes():
    data = BytesIO()
    with ZipFile(data, "w") as archive:
        archive.writestr(
            "[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        )
        archive.writestr(
            "_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        )
        archive.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Fictional demo resume. Experience in accessible product development.</w:t></w:r></w:p></w:body></w:document>',
        )
    return data.getvalue()


class Command(BaseCommand):
    help = "Add the fictional development dataset without replacing existing records."

    def handle(self, *args, **options):
        if not settings.DEMO_SEED_ALLOWED:
            raise CommandError("Demo seeding requires development settings.")
        password = os.getenv("DEMO_PASSWORD")
        if not password or password.startswith("replace-"):
            raise CommandError("Set DEMO_PASSWORD to a local-only demo password.")
        created_files = []
        try:
            with transaction.atomic():
                # Concurrent command invocations must not race on files outside the ORM.
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_xact_lock(%s)", [47333801])
                self.seed(password, created_files)
        except Exception:
            for storage, path in created_files:
                storage.delete(path)
            raise
        self.stdout.write(self.style.SUCCESS("Demo fixtures available."))

    def seed(self, password, created_files):
        accounts = []
        for key, name, role in [
            ("recruiter", "Alex Morgan", Role.RECRUITER),
            ("viewer", "Casey Lane", Role.VIEWER),
            ("james", "James Wilson", Role.CANDIDATE),
            ("maya", "Maya Rivera", Role.CANDIDATE),
        ]:
            pk = fixture_id(User, key)
            user = User.objects.filter(pk=pk).first()
            if user is None:
                email = f"{key}@hireline.example"
                if User.objects.filter(email=email).exists():
                    raise CommandError(f"Demo identity {email} is already in use.")
                user = User.objects.create_user(
                    email, password, id=pk, full_name=name, role=role
                )
            accounts.append(user)
        recruiter, _, james, maya = accounts
        profiles = []
        for key, name, user in [
            ("james", "James Wilson", james),
            ("maya", "Maya Rivera", maya),
            ("ivy", "Ivy Cole", None),
        ]:
            profiles.append(
                fixture(
                    CandidateProfile,
                    key,
                    full_name=name,
                    email=f"{key}@hireline.example",
                    user=user,
                    phone="+1 202 555 0111",
                    skills=["React", "TypeScript"],
                    years_experience=3,
                    notice_days=15,
                    availability=Availability.AVAILABLE,
                )
            )
        jobs = []
        for i, (title, department, status) in enumerate(
            [
                ("Frontend Engineer", "Engineering", JobStatus.OPEN),
                ("Product Designer", "Design", JobStatus.OPEN),
                ("Data Analyst", "Analytics", JobStatus.OPEN),
                ("UX Researcher", "Design", JobStatus.CLOSED),
                ("Marketing Lead", "Marketing", JobStatus.DRAFT),
            ]
        ):
            jobs.append(
                fixture(
                    Job,
                    str(i),
                    title=title,
                    department=department,
                    status=status,
                    location="Remote",
                    employment_type=Employment.FULL_TIME,
                    experience_requirement="3–5 years",
                    description=f"Join the fictional {department} team at DEFITEX.",
                    created_by=recruiter,
                )
            )
        resumes = []
        for profile in profiles[:2]:
            key = str(profile.pk)
            resume = Resume.objects.filter(pk=fixture_id(Resume, key)).first()
            if resume is None:
                payload = resume_bytes()
                resume = Resume(
                    id=fixture_id(Resume, key),
                    profile=profile,
                    original_filename="Resume.docx",
                    size=len(payload),
                    content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    is_default=not profile.resumes.filter(is_default=True).exists(),
                )
                self.store(resume, "resume.docx", payload, created_files)
            resumes.append(resume)
        for i, stage in enumerate(Stage.values):
            profile_index = i % 3
            p = profiles[profile_index]
            job = jobs[(i // 3 + profile_index) % 4]
            resume = resumes[profile_index] if profile_index < 2 else None
            source = (
                Source.PORTAL if resume else (Source.MANUAL if i == 2 else Source.CSV)
            )
            app = fixture(
                Application,
                str(i),
                profile=p,
                job=job,
                resume=resume,
                stage=stage,
                source=source,
                submitted={
                    "name": p.full_name,
                    "email": p.email,
                    "phone": p.phone,
                    "skills": p.skills,
                    "experience": float(p.years_experience),
                    "notice": p.notice_days,
                    "availability": p.availability,
                    "resumeName": resume.original_filename if resume else None,
                },
                job_snapshot={
                    "id": str(job.pk),
                    "title": job.title,
                    "department": job.department,
                    "location": job.location,
                    "employmentType": job.employment_type,
                    "experience": job.experience_requirement,
                    "description": job.description,
                    "openings": job.openings,
                    "status": job.status,
                    "date": job.created_at.date().isoformat(),
                },
            )
            fixture(
                ApplicationStageHistory,
                f"{i}-start",
                application=app,
                new_stage=Stage.APPLIED,
                source=ChangeSource.SYSTEM,
            )
            if stage != Stage.APPLIED:
                fixture(
                    ApplicationStageHistory,
                    f"{i}-change",
                    application=app,
                    previous_stage=Stage.APPLIED,
                    new_stage=stage,
                    changed_by=recruiter,
                    source=ChangeSource.MANUAL,
                )
            if p.user_id:
                fixture(
                    Notification,
                    str(i),
                    recipient=p.user,
                    application=app,
                    job=job,
                    kind=NoticeType.SUBMISSION
                    if stage == Stage.APPLIED
                    else NoticeType.STAGE,
                    title=f"{job.title} · {stage}",
                    message=f"Your application is at the {stage} stage.",
                    read_at=timezone.now() if i == 0 else None,
                )
        fixture(SavedJob, "james-next", profile=profiles[0], job=jobs[2])
        pk = fixture_id(Document, "interview-policy")
        if not Document.objects.filter(pk=pk).exists():
            payload = b"Fictional interview policy\nSection 1: Interviewers score the shared rubric before debrief.\n"
            doc = Document(
                pk=pk,
                title="Interview policy",
                uploaded_by=recruiter,
                original_filename="interview-policy.txt",
                file_type="TXT",
                size=len(payload),
            )
            self.store(doc, doc.original_filename, payload, created_files)

    @staticmethod
    def store(record, name, payload, created_files):
        record.file.save(name, ContentFile(payload), save=False)
        created_files.append((record.file.storage, record.file.name))
        record.full_clean()
        record.save(force_insert=True)
