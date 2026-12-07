from pathlib import Path
from django.db.models import Q
from apps.applications.models import Application
from apps.jobs.models import Job
from apps.candidates.models import SavedJob, Resume
from apps.notifications.models import Notification


def account(u):
    return dict(
        id=str(u.pk),
        name=u.full_name,
        email=u.email,
        role=u.portal_role,
        created=u.date_joined.date(),
        updates=u.notifications_enabled,
    )


def job(j):
    return dict(
        id=str(j.pk),
        title=j.title,
        department=j.department,
        location=j.location,
        employmentType=j.employment_type,
        experience=j.experience_requirement,
        openings=j.openings,
        description=j.description,
        status=j.status,
        date=j.created_at.date().isoformat(),
    )


def profile(p):
    return dict(
        id=str(p.pk),
        accountId=str(p.user_id),
        name=p.full_name,
        email=p.email,
        phone=p.phone,
        summary=p.summary,
        location=p.location,
        experience=(
            float(p.years_experience) if p.years_experience is not None else None
        ),
        skills=p.skills,
        work=p.work,
        education=p.education,
        availability=p.availability,
        notice=p.notice_days,
        linkedin=p.linkedin,
        portfolio=p.portfolio,
    )


def resume(r):
    return dict(
        id=str(r.pk),
        profileId=str(r.profile_id),
        name=r.original_filename,
        size=r.size,
        type=Path(r.original_filename).suffix[1:].upper(),
        date=r.created_at,
        isDefault=r.is_default,
    )


def applications():
    return (
        Application.objects.filter(archived_at=None)
        .select_related("profile", "job", "resume", "profile__user")
        .order_by("-applied_at", "-pk")
    )


def submitted(a):
    s = a.submitted
    return dict(
        name=s.get("name", ""),
        email=s.get("email", ""),
        phone=s.get("phone", ""),
        skills=(
            ", ".join(s["skills"])
            if isinstance(s.get("skills"), list)
            else s.get("skills", "")
        ),
        experience=s.get("experience"),
        notice=s.get("notice"),
        availability=s.get("availability", ""),
        resumeId=str(a.resume_id) if a.resume_id else "",
        jobId=str(a.job_id),
        coverLetter=a.cover_letter,
    )


def candidate(a):
    return {
        **submitted(a),
        **a.recruiter_edits,
        "id": str(a.pk),
        "version": a.version,
        "stage": a.stage,
        "date": a.applied_at.date().isoformat(),
        "notes": a.recruiter_notes,
        "submittedResume": a.resume.original_filename if a.resume_id else "",
    }


def application(a):
    return dict(
        id=str(a.pk),
        profileId=str(a.profile_id),
        jobId=str(a.job_id),
        job=a.job_snapshot,
        submitted=submitted(a),
        resume=resume(a.resume) if a.resume_id else None,
        date=a.applied_at,
        updated=a.updated_at,
        stage=a.stage,
        history=[dict(stage=h.new_stage, date=h.created_at) for h in a.history.all()],
    )


def notice(n):
    kind = n.kind if n.kind in ("submission", "closure") else "stage"
    return dict(
        id=str(n.pk),
        accountId=str(n.recipient_id),
        type=kind,
        title=n.title,
        message=n.message,
        date=n.created_at,
        read=n.read_at is not None,
        applicationId=str(n.application_id) if n.application_id else None,
        jobId=str(n.job_id) if n.job_id else None,
    )


def workspace(user):
    p = user.candidateprofile
    apps = list(applications().filter(profile=p).prefetch_related("history"))
    saved = list(SavedJob.objects.filter(profile=p))
    visible = Job.objects.filter(
        Q(status="Open")
        | Q(pk__in={s.job_id for s in saved} | {a.job_id for a in apps})
    ).order_by("-created_at")
    return dict(
        account=account(user),
        profile=profile(p),
        applications=[application(a) for a in apps],
        jobs=[job(j) for j in visible],
        saved=[
            dict(profileId=str(p.pk), jobId=str(s.job_id), date=s.created_at)
            for s in saved
        ],
        resumes=[
            resume(r)
            for r in Resume.objects.filter(profile=p, archived_at=None).order_by(
                "-created_at"
            )
        ],
        notifications=[
            notice(n)
            for n in Notification.objects.filter(recipient=user).order_by("-created_at")
        ],
    )
