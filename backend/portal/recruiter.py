from datetime import date, datetime, time
from django.utils import timezone
from apps.jobs.models import Job
from apps.candidates.models import CandidateProfile
from apps.applications.models import Application, Stage
from apps.audit_logs.models import AuditLog
from apps.notifications.models import Notification
from . import read
from .http import ACK, STAFF, Problem, endpoint, require_writer
from .forms import Submission, snapshot
from .events import audit, record_start, change_stage

JOB_FIELDS = {
    "title": "title",
    "department": "department",
    "location": "location",
    "description": "description",
    "experience": "experience_requirement",
    "openings": "openings",
    "employmentType": "employment_type",
    "status": "status",
}


@endpoint(["GET", "POST", "PATCH", "DELETE"], STAFF)
def jobs(request, pk=None):
    if request.method == "GET":
        return (
            read.job(Job.objects.get(pk=pk))
            if pk
            else [read.job(j) for j in Job.objects.order_by("-created_at")]
        )
    require_writer(request.user)
    if (request.method == "POST") != (pk is None):
        raise Problem("Unsupported job operation.", 405)
    j = (
        Job.objects.select_for_update().get(pk=pk)
        if pk
        else Job(created_by=request.user)
    )
    if request.method == "DELETE":
        audit(request.user, j, "Job deleted")
        j.delete()
        return ACK
    was_open = pk and j.status == "Open"
    for key, field in JOB_FIELDS.items():
        if key in request.data:
            setattr(j, field, request.data[key])
    j.full_clean()
    j.save()
    if was_open and j.status != "Open":
        apps = read.applications().filter(
            job=j, profile__user__notifications_enabled=True
        )
        recipients = {a.profile.user_id: a for a in apps}
        for uid in j.savedjob_set.filter(
            profile__user__notifications_enabled=True
        ).values_list("profile__user_id", flat=True):
            recipients.setdefault(uid, None)
        Notification.objects.bulk_create(
            [
                Notification(
                    recipient_id=uid,
                    application=a,
                    job=j,
                    kind="closure",
                    title="Job closed",
                    message=j.title + " is no longer accepting applications.",
                )
                for uid, a in recipients.items()
            ]
        )
    audit(request.user, j, "Job updated" if pk else "Job created")
    return ACK


def input_values(data):
    serializer = Submission(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def create_manual(actor, data, source):
    values = input_values(data)
    j = Job.objects.select_for_update().get(pk=values["jobId"])
    email = values["email"].lower()
    if Application.objects.filter(job=j, profile__email__iexact=email).exists():
        raise Problem("An application already exists for this email and job.", 409)
    people = list(CandidateProfile.objects.filter(email__iexact=email)[:2])
    if len(people) > 1 or (people and people[0].user_id):
        raise Problem(
            "This email belongs to a registered or ambiguous profile. Use candidate submission.",
            409,
        )
    p = (
        people[0]
        if people
        else CandidateProfile.objects.create(
            full_name=values["name"],
            email=email,
            phone=values["phone"],
            skills=[s.strip() for s in values["skills"].split(",") if s.strip()],
            years_experience=values["experience"],
            notice_days=values["notice"],
            availability=values["availability"],
        )
    )
    stage = data.get("stage", "Applied")
    if stage not in Stage.values:
        raise Problem("Unknown hiring stage.")
    app = Application.objects.create(
        profile=p,
        job=j,
        stage=stage,
        source=source,
        submitted=snapshot(values),
        job_snapshot=read.job(j),
        applied_at=parse_date(data.get("date")),
        recruiter_notes=data.get("notes", ""),
    )
    record_start(app, actor)
    return app


def parse_date(value):
    if value is None:
        return timezone.now()
    try:
        return timezone.make_aware(
            datetime.combine(date.fromisoformat(value), time.min)
        )
    except (ValueError, TypeError):
        raise Problem("Invalid application date.")


@endpoint(["POST"], ("Recruiter",))
def import_candidates(request):
    rows = request.data.get("records")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 2000:
        raise Problem("Import 1–2000 reviewed rows at a time.")
    for row in rows:
        if not isinstance(row, dict):
            raise Problem("Invalid import row.")
        create_manual(request.user, row, "csv")
    return {"imported": len(rows)}


@endpoint(["GET", "POST", "PATCH", "DELETE"], STAFF)
def candidates(request, pk=None):
    if request.method == "GET":
        return (
            read.candidate(read.applications().get(pk=pk))
            if pk
            else [read.candidate(a) for a in read.applications()]
        )
    require_writer(request.user)
    if (request.method == "POST") != (pk is None):
        raise Problem("Unsupported application operation.", 405)
    if request.method == "POST":
        create_manual(request.user, request.data, "manual")
        return ACK
    a = read.applications().select_for_update(of=("self",)).get(pk=pk)
    if request.method == "DELETE":
        a.archived_at = timezone.now()
        a.save(update_fields=["archived_at", "updated_at"])
        audit(request.user, a, "Application archived")
        return ACK
    data = request.data
    if "version" in data and data["version"] != a.version:
        raise Problem("The application has changed. Refresh before editing.", 409)
    if set(data) - {"stage", "version"}:
        values = input_values(read.candidate(a) | dict(data))
        if values["jobId"] != a.job_id:
            if a.source == "portal":
                raise Problem(
                    "Submitted applications belong to their original job.", 409
                )
            a.job = Job.objects.get(pk=values["jobId"])
            a.job_snapshot = read.job(a.job)
        a.recruiter_edits = snapshot(values)
        a.recruiter_notes = data.get("notes", a.recruiter_notes)
        if "date" in data:
            a.applied_at = parse_date(data["date"])
        a.version += 1
        a.save()
        audit(request.user, a, "Application updated")
    if "stage" in data:
        change_stage(a, data["stage"], request.user)
    return ACK


@endpoint(["GET"], STAFF)
def activity(request):
    events = [
        {
            "id": str(e.pk),
            "text": e.action,
            "date": e.created_at,
            "kind": {"job": "job", "document": "document"}.get(
                e.target_type, "candidate"
            ),
        }
        for e in AuditLog.objects.order_by("-created_at")[:30]
    ]
    return events
