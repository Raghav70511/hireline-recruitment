from django.conf import settings
from django.db import models
from apps.applications.models import ChangeSource
from common.models import Record, choice_check


class AuditLog(Record):
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT
    )
    action = models.CharField(max_length=80)
    target_type = models.CharField(max_length=64)
    target_id = models.UUIDField()
    previous = models.JSONField(default=dict, blank=True)
    updated = models.JSONField(default=dict, blank=True)
    source = models.CharField(max_length=16, choices=ChangeSource)

    class Meta:
        constraints = [choice_check("source", ChangeSource, "audit_known_source")]
        indexes = [models.Index(fields=["target_type", "target_id", "-created_at"])]
