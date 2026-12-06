from django.conf import settings
from django.core.validators import (
    FileExtensionValidator,
    MinValueValidator,
    RegexValidator,
)
from django.db import models
from django.db.models.functions import Lower
from common.models import Record
from common.validators import (
    validate_resume_file,
    validate_resume_size,
    validate_skills,
    validate_education,
    validate_work,
)


class Availability(models.TextChoices):
    AVAILABLE = "Available"
    NOTICE = "Serving notice"
    UNAVAILABLE = "Unavailable"


class CandidateProfile(Record):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        limit_choices_to={"role": "Candidate"},
    )
    full_name = models.CharField(max_length=200)
    email = models.EmailField()
    phone = models.CharField(max_length=32, blank=True)
    location = models.CharField(max_length=200, blank=True)
    summary = models.TextField(blank=True)
    skills = models.JSONField(default=list, blank=True, validators=[validate_skills])
    work = models.JSONField(default=list, blank=True, validators=[validate_work])
    education = models.JSONField(
        default=list, blank=True, validators=[validate_education]
    )
    years_experience = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    notice_days = models.PositiveIntegerField(null=True, blank=True)
    availability = models.CharField(max_length=16, choices=Availability, blank=True)
    linkedin = models.URLField(blank=True)
    portfolio = models.URLField(blank=True)

    class Meta:
        indexes = [models.Index(Lower("email"), name="profile_email_lookup")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(years_experience__gte=0),
                name="profile_nonnegative_experience",
            ),
            models.CheckConstraint(
                condition=models.Q(availability__in=["", *Availability.values]),
                name="profile_known_availability",
            ),
        ]

    def __str__(self):
        return self.full_name


class Resume(Record):
    profile = models.ForeignKey(
        CandidateProfile, on_delete=models.PROTECT, related_name="resumes"
    )
    file = models.FileField(
        upload_to="resumes/%Y/%m/",
        validators=[FileExtensionValidator(["pdf", "docx"]), validate_resume_file],
    )
    original_filename = models.CharField(
        max_length=255,
        validators=[
            RegexValidator(r"(?i)\.(pdf|docx)$", "Use a PDF or DOCX filename.")
        ],
    )
    size = models.PositiveBigIntegerField(validators=[validate_resume_size])
    content_type = models.CharField(
        max_length=128,
        choices=[
            (v, v)
            for v in (
                "application/pdf",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        ],
    )
    archived_at = models.DateTimeField(null=True, blank=True)
    is_default = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["profile"],
                condition=models.Q(is_default=True),
                name="resume_one_default",
            ),
            models.CheckConstraint(
                condition=models.Q(archived_at__isnull=True)
                | models.Q(is_default=False),
                name="resume_default_active",
            ),
            models.CheckConstraint(
                condition=models.Q(size__gt=0), name="resume_nonempty"
            ),
        ]

    def __str__(self):
        return self.original_filename


class SavedJob(Record):
    profile = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE)
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "job"], name="bookmark_profile_job"
            )
        ]
