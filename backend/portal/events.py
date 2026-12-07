from apps.audit_logs.models import AuditLog
from apps.applications.models import ApplicationStageHistory, Stage
from apps.notifications.models import Notification
from .http import Problem


def audit(actor, obj, text, source="manual", previous=None, updated=None):
    AuditLog.objects.create(
        actor=actor,
        target_id=obj.pk,
        target_type=obj._meta.model_name,
        action=text[:80],
        source=source,
        previous=previous or {},
        updated=updated or {},
    )


def notify(app, kind, title):
    if app.profile.user_id and app.profile.user.notifications_enabled:
        Notification.objects.create(
            recipient_id=app.profile.user_id,
            application=app,
            job_id=app.job_id,
            kind=kind,
            title=title,
            message=f"{app.job.title} · {app.stage}",
        )


def record_start(app, actor):
    ApplicationStageHistory.objects.create(
        application=app,
        new_stage=app.stage,
        changed_by=actor,
        source="csv" if app.source == "csv" else "system",
    )
    notify(app, "submission", "Application submitted")
    audit(
        actor,
        app,
        "Application submitted",
        source="csv" if app.source == "csv" else "system",
    )


def change_stage(app, stage, actor, source="manual"):
    if stage not in Stage.values:
        raise Problem("Unknown hiring stage.")
    old = app.stage
    if old == stage:
        return
    app.stage = stage
    app.version += 1
    app.save(update_fields=["stage", "version", "updated_at"])
    ApplicationStageHistory.objects.create(
        application=app,
        previous_stage=old,
        new_stage=stage,
        changed_by=actor,
        source=source,
    )
    notify(
        app,
        {"Interview": "interview", "Offer": "offer", "Rejected": "rejection"}.get(
            stage, "stage"
        ),
        f"Application moved to {stage}",
    )
    audit(
        actor,
        app,
        f"Application moved to {stage}",
        source,
        {"stage": old},
        {"stage": stage},
    )
