from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from common.models import Record, choice_check


class NoticeType(models.TextChoices):
    SUBMISSION = "submission"
    STAGE = "stage"
    INTERVIEW = "interview"
    OFFER = "offer"
    REJECTION = "rejection"
    CLOSURE = "closure"


class Notification(Record):
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    kind = models.CharField(max_length=16, choices=NoticeType)
    title = models.CharField(max_length=180)
    message = models.TextField()
    application = models.ForeignKey(
        "applications.Application", null=True, blank=True, on_delete=models.PROTECT
    )
    job = models.ForeignKey("jobs.Job", null=True, blank=True, on_delete=models.PROTECT)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(
                fields=["recipient", "-created_at"],
                condition=models.Q(read_at__isnull=True),
                name="notice_unread_feed",
            )
        ]
        constraints = [choice_check("kind", NoticeType, "notice_known_type")]

    def clean(self):
        if self.application_id:
            if self.application.profile.user_id != self.recipient_id:
                raise ValidationError(
                    {"recipient": "Recipient must own the application."}
                )
            if self.job_id and self.job_id != self.application.job_id:
                raise ValidationError({"job": "Job must match the application."})
