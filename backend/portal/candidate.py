from django.utils import timezone
from apps.candidates.models import CandidateProfile, SavedJob, Resume
from apps.jobs.models import Job
from apps.applications.models import Application
from apps.notifications.models import Notification
from . import read
from .http import ACK, OWN, Problem, endpoint
from .forms import snapshot
from .recruiter import input_values
from .events import record_start


@endpoint(["GET"], OWN)
def workspace(request):
    return read.workspace(request.user)


@endpoint(["PATCH"], OWN)
def profile(request):
    p = CandidateProfile.objects.select_for_update().get(user=request.user)
    mapping = {
        "name": "full_name",
        "email": "email",
        "location": "location",
        "phone": "phone",
        "summary": "summary",
        "skills": "skills",
        "work": "work",
        "education": "education",
        "experience": "years_experience",
        "notice": "notice_days",
        "availability": "availability",
        "portfolio": "portfolio",
        "linkedin": "linkedin",
    }
    for key, field in mapping.items():
        if key in request.data:
            setattr(p, field, request.data[key])
    p.full_clean()
    p.save()
    request.user.full_name = p.full_name
    request.user.save(update_fields=["full_name"])
    return read.profile(p)


@endpoint(["PATCH"], OWN)
def settings(request):
    value = request.data.get("updates")
    if not isinstance(value, bool):
        raise Problem("Choose a notification preference.")
    request.user.notifications_enabled = value
    request.user.save(update_fields=["notifications_enabled"])
    return read.account(request.user)


@endpoint(["POST", "DELETE"], OWN)
def saved(request, pk=None):
    p = request.user.candidateprofile
    if request.method == "DELETE" and pk:
        SavedJob.objects.filter(profile=p, job_id=pk).delete()
    elif request.method == "POST" and not pk:
        j = Job.objects.select_for_update().get(
            pk=request.data.get("jobId"), status="Open"
        )
        SavedJob.objects.get_or_create(profile=p, job=j)
    else:
        raise Problem("Unsupported bookmark operation.", 405)
    return ACK


@endpoint(["POST", "GET"], OWN)
def applications(request, pk=None):
    p = request.user.candidateprofile
    if request.method == "GET":
        rows = read.applications().filter(profile=p).prefetch_related("history")
        return (
            read.application(rows.get(pk=pk))
            if pk
            else [read.application(a) for a in rows]
        )
    if pk or set(request.data) - {
        "name",
        "email",
        "phone",
        "experience",
        "notice",
        "availability",
        "skills",
        "resumeId",
        "jobId",
        "coverLetter",
    }:
        raise Problem("Unexpected application fields.")
    values = input_values(request.data)
    if not values["skills"].strip():
        raise Problem("Enter relevant skills.")
    j = Job.objects.select_for_update().get(pk=values["jobId"])
    if j.status != "Open":
        raise Problem("This job is no longer open.", 409)
    r = Resume.objects.select_for_update().get(
        pk=request.data.get("resumeId"), profile=p, archived_at=None
    )
    a = Application.objects.create(
        profile=p,
        job=j,
        resume=r,
        submitted=snapshot(values),
        job_snapshot=read.job(j),
        source="portal",
        cover_letter=values.get("coverLetter", ""),
    )
    record_start(a, request.user)
    return read.application(a)


@endpoint(["POST", "PATCH"], OWN)
def notifications(request, pk=None):
    rows = Notification.objects.filter(recipient=request.user, read_at=None)
    if request.method == "PATCH" and pk:
        if not Notification.objects.filter(pk=pk, recipient=request.user).exists():
            raise Problem("Notification unavailable.", 404)
        rows = rows.filter(pk=pk)
    elif request.method != "POST" or pk:
        raise Problem("Unsupported notification operation.", 405)
    rows.update(read_at=timezone.now())
    return ACK
