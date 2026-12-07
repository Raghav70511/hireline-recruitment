from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from common.models import Record, choice_check


class Stage(models.TextChoices):
    APPLIED = "Applied"
    SHORTLISTED = "Shortlisted"
    INTERVIEW = "Interview"
    OFFER = "Offer"
    HIRED = "Hired"
    REJECTED = "Rejected"


class Source(models.TextChoices):
    PORTAL = "portal"
    MANUAL = "manual"
    CSV = "csv"


class ChangeSource(models.TextChoices):
    MANUAL = "manual"
    AI = "approved_ai"
    CSV = "csv"
    SYSTEM = "system"


class Application(Record):
    profile = models.ForeignKey(
        "candidates.CandidateProfile",
        on_delete=models.PROTECT,
        related_name="applications",
    )
    job = models.ForeignKey(
        "jobs.Job", on_delete=models.PROTECT, related_name="applications"
    )
    resume = models.ForeignKey(
        "candidates.Resume", on_delete=models.PROTECT, null=True, blank=True
    )
    applied_at = models.DateTimeField(default=timezone.now)
    cover_letter = models.TextField(blank=True)
    stage = models.CharField(max_length=12, choices=Stage, default=Stage.APPLIED)
    source = models.CharField(max_length=12, choices=Source)
    submitted = models.JSONField(
        help_text="Candidate-visible contact and qualification snapshot."
    )
    job_snapshot = models.JSONField(help_text="Public job details at submission.")
    archived_at = models.DateTimeField(null=True, blank=True)
    recruiter_edits = models.JSONField(default=dict, blank=True)
    recruiter_notes = models.TextField(blank=True)
    version = models.PositiveIntegerField(default=1)

    class Meta:
        indexes = [
            models.Index(fields=["stage", "-applied_at"]),
            models.Index(fields=["-applied_at"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "job"], name="application_profile_job"
            ),
            choice_check("stage", Stage, "application_known_stage"),
            choice_check("source", Source, "application_known_source"),
            models.CheckConstraint(
                condition=models.Q(version__gte=1), name="application_positive_version"
            ),
            models.CheckConstraint(
                condition=~models.Q(source=Source.PORTAL)
                | models.Q(resume__isnull=False),
                name="portal_resume_required",
            ),
        ]

    def clean(self):
        if self.resume_id and self.resume.profile_id != self.profile_id:
            raise ValidationError({"resume": "Resume must belong to the applicant."})

    def __str__(self):
        return f"{self.profile} — {self.job}"


class ApplicationStageHistory(Record):
    application = models.ForeignKey(
        Application, on_delete=models.PROTECT, related_name="history"
    )
    previous_stage = models.CharField(max_length=12, choices=Stage, blank=True)
    new_stage = models.CharField(max_length=12, choices=Stage)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT
    )
    source = models.CharField(max_length=16, choices=ChangeSource)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            choice_check("new_stage", Stage, "history_known_stage"),
            models.CheckConstraint(
                condition=models.Q(previous_stage__in=["", *Stage.values]),
                name="history_known_previous",
            ),
            models.CheckConstraint(
                condition=~models.Q(new_stage=models.F("previous_stage")),
                name="history_stage_changed",
            ),
            choice_check("source", ChangeSource, "history_known_source"),
        ]


class Conversation(Record):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    messages = models.JSONField(default=list)


class StageProposal(Record):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE)
    application = models.ForeignKey(Application, on_delete=models.PROTECT)
    expected_version = models.PositiveIntegerField()
    previous = models.CharField(max_length=12, choices=Stage)
    proposed = models.CharField(max_length=12, choices=Stage)
    status = models.CharField(max_length=12, default="pending")
