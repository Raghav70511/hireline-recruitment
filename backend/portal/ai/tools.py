"""Read-only staff tools. The registry supplies both provider schemas and runtime validation."""

import hashlib
import json
import math
from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

from django.db.models import (
    CharField,
    Count,
    F,
    Func,
    JSONField,
    Q,
    BooleanField,
    Value,
)
from django.db.models.fields.json import KeyTransform, KeyTextTransform
from apps.accounts.models import User
from apps.documents.search import search_documents
from apps.applications.models import Stage
from apps.candidates.models import Availability
from apps.jobs.models import Job, JobStatus, Employment
from portal import read
from portal.http import Problem, STAFF

LIMIT = 12
JOBS = "list_open_jobs"
NOTICE = "search_candidates_by_notice_period"
TEXT = {"type": "string", "minLength": 1, "maxLength": 120}
ID = {"type": "string", "format": "uuid"}
COUNT = {"type": "integer", "minimum": 1, "maximum": LIMIT}
DAYS = {"type": "integer", "minimum": 0, "maximum": 3650}
YEARS = {"type": "number", "minimum": 0, "maximum": 100}
SKILLS = {"type": "array", "items": TEXT, "minItems": 1, "maxItems": 8}


def enum(values):
    return {"type": "string", "enum": list(values)}


FILTERS = dict(
    name=TEXT,
    skills=SKILLS,
    min_experience=YEARS,
    max_experience=YEARS,
    max_days=DAYS,
    stage=enum(Stage.values),
    job_id=ID,
    job_title=TEXT,
    availability=enum(Availability.values),
)


def authorize(user):
    if not User.objects.filter(
        pk=user.pk, role__in=STAFF, is_active=True, is_staff=False
    ).exists():
        raise Problem("Access denied.", 403)


def validate(value, rule):
    kind = rule["type"]
    if kind == "array":
        if (
            not isinstance(value, list)
            or not rule["minItems"] <= len(value) <= rule["maxItems"]
        ):
            raise ValueError
        return [validate(item, rule["items"]) for item in value]
    if kind == "string":
        if (
            not isinstance(value, str)
            or not 0 < len(value.strip()) <= rule.get("maxLength", 120)
            or "\x00" in value
        ):
            raise ValueError
        value = value.strip()
        if rule.get("format") == "uuid":
            return str(UUID(value))
        if "enum" in rule and value not in rule["enum"]:
            raise ValueError
        return value
    if type(value) not in (float, int) or (kind == "integer" and type(value) != int):
        raise ValueError
    if not rule["minimum"] <= value <= rule["maximum"] or not math.isfinite(value):
        raise ValueError
    return value


def page(rows, projector, args):
    limit = args.get("limit", LIMIT)
    records = [projector(row) for row in rows[: limit + 1]]
    return {"records": records[:limit], "more": len(records) > limit}


def job_row(job):
    return dict(
        id=str(job.pk),
        title=job.title,
        department=job.department,
        location=job.location,
        employment_type=job.employment_type,
        status=job.status,
        openings=job.openings,
    )


def search_jobs(args):
    rows = Job.objects.order_by("title", "pk")
    if "keyword" in args:
        rows = rows.filter(
            Q(title__icontains=args["keyword"])
            | Q(description__icontains=args["keyword"])
        )
    for field in ("location", "department", "employment_type", "status"):
        if field in args:
            rows = rows.filter(**{field + "__iexact": args[field]})
    return page(rows, job_row, args)


def stage_counts(rows):
    counts = dict.fromkeys(Stage.values, 0)
    counts.update(
        dict(rows.order_by().values_list("stage").annotate(total=Count("pk")))
    )
    return counts


def job_details(args):
    def project(job):
        stages = stage_counts(read.applications().filter(job=job))
        return dict(
            job_row(job),
            description=job.description[:800],
            experience_requirement=job.experience_requirement,
            applications=sum(stages.values()),
            stages=stages,
        )

    return page(Job.objects.filter(pk=args["job_id"]), project, args)


class HasSkill(Func):
    """Compare bound skill text against individual tokens in legacy CSV or JSON arrays."""

    output_field = BooleanField()

    def as_postgresql(self, compiler, connection, **extra):
        field, params = compiler.compile(self.source_expressions[0])
        skill, skill_params = compiler.compile(self.source_expressions[1])
        return (
            f"""EXISTS (SELECT 1 FROM jsonb_array_elements_text(
            CASE WHEN jsonb_typeof({field}) = 'array' THEN {field}
            ELSE to_jsonb(string_to_array({field} #>> '{{}}', ',')) END
        ) AS skills(token) WHERE lower(btrim(token)) = lower({skill}))""",
            [*params, *params, *params, *skill_params],
        )


def applications(args):
    rows = read.applications()
    for field, lookup in (
        ("job_id", "job_id"),
        ("job_title", "job__title__icontains"),
        ("stage", "stage"),
    ):
        if field in args:
            rows = rows.filter(**{lookup: args[field]})
    # Recruiter edits override submitted values, including explicit nulls.
    rows = rows.alias(
        effective=Func(
            F("submitted"),
            F("recruiter_edits"),
            function="",
            template="(%(expressions)s)",
            arg_joiner=" || ",
            output_field=JSONField(),
        )
    )
    if "name" in args:
        rows = rows.alias(display_name=KeyTextTransform("name", "effective")).filter(
            display_name__icontains=args["name"]
        )
    if "availability" in args:
        rows = rows.filter(effective__availability=args["availability"])
    for field, key, lookup in (
        ("notice", "max_days", "lte"),
        ("experience", "min_experience", "gte"),
        ("experience", "max_experience", "lte"),
    ):
        if key in args:
            rows = rows.alias(
                number_type=Func(
                    KeyTransform(field, "effective"),
                    function="jsonb_typeof",
                    output_field=CharField(),
                )
            )
            rows = rows.filter(
                number_type="number", **{f"effective__{field}__{lookup}": args[key]}
            )
    for skill in args.get("skills", []):
        rows = rows.filter(HasSkill(KeyTransform("skills", "effective"), Value(skill)))
    return rows


def application_row(app, fields=None):
    if fields is None:
        fields = read.candidate(app)
    return dict(
        id=str(app.pk),
        candidate_id=str(app.profile_id),
        name=fields["name"][:200],
        job=app.job.title,
        job_id=str(app.job_id),
        stage=app.stage,
        notice=fields["notice"],
    )


def details_row(app):
    fields = read.candidate(app)
    skills = fields["skills"]
    if isinstance(skills, str):
        skills = skills.split(",")
    return dict(
        application_row(app, fields),
        skills=[s.strip()[:120] for s in skills[:32] if s.strip()],
        experience=fields["experience"],
        availability=fields["availability"],
    )


def search_candidates(args):
    result = page(applications(args), details_row, args)
    if "name" in args and (len(result["records"]) > 1 or result["more"]):
        result["ambiguous"] = True
    return result


def notice_search(args):
    return page(applications(args), application_row, args)


def candidate_details(args):
    if len(args) != 1:
        raise ValueError
    rows = applications(args)
    if "application_id" in args:
        rows = rows.filter(pk=args["application_id"])
    elif "candidate_id" in args:
        rows = rows.filter(profile_id=args["candidate_id"])
    result = page(rows, details_row, args)
    if len(result["records"]) > 1:
        result["ambiguous"] = True
    return result


def application_status(args):
    def project(app):
        return dict(application_row(app), updated=app.updated_at.isoformat())

    return page(read.applications().filter(pk=args["application_id"]), project, args)


def pipeline(args):
    counts = stage_counts(applications(args))
    digest = hashlib.sha256(json.dumps(args, sort_keys=True).encode()).hexdigest()[:16]
    return {
        "records": [
            dict(
                id="pipeline-" + digest,
                total=sum(counts.values()),
                stages=counts,
                filters=args,
            )
        ],
        "more": False,
    }


@dataclass(frozen=True)
class Tool:
    description: str
    fields: dict
    run: Callable[[dict], dict]
    required: tuple = ()

    def schema(self, name):
        return {
            "type": "function",
            "function": {
                "name": name,
                "description": self.description,
                "parameters": {
                    "type": "object",
                    "properties": self.fields,
                    "required": list(self.required),
                    "additionalProperties": False,
                },
            },
        }


REGISTRY = {
    "search_documents": Tool(
        "Search content of current HR policies for interview rounds, approvals, onboarding and company rules. Use short topical terms.",
        {
            "query": TEXT,
            "document_id": ID,
            "limit": {"type": "integer", "minimum": 1, "maximum": 5},
        },
        search_documents,
        ("query",),
    ),
    JOBS: Tool(
        "List currently open jobs and their openings.",
        {},
        lambda _: search_jobs({"status": "Open"}),
    ),
    "search_jobs": Tool(
        "Search staff-visible jobs by title/description and optional filters.",
        dict(
            keyword=TEXT,
            department=TEXT,
            location=TEXT,
            employment_type=enum(Employment.values),
            status=enum(JobStatus.values),
            limit=COUNT,
        ),
        search_jobs,
    ),
    "get_job_details": Tool(
        "Detailed job description, required experience and active application counts.",
        {"job_id": ID},
        job_details,
        ("job_id",),
    ),
    "search_candidates": Tool(
        "Search applications. All skills must match exact skill tokens. Combine any filters.",
        dict(FILTERS, limit=COUNT),
        search_candidates,
    ),
    "get_candidate_details": Tool(
        "Look up details by EXACTLY ONE application_id, candidate_id or name. Use name directly if supplied.",
        dict(application_id=ID, candidate_id=ID, name=TEXT),
        candidate_details,
    ),
    NOTICE: Tool(
        "Search all active applications by maximum notice. No job or candidate ID needed. Omit max_days for 'soon' (15 days).",
        dict(max_days=DAYS, job_id=ID, skills=SKILLS),
        notice_search,
    ),
    "get_application_status": Tool(
        "Get the current stage and last update of one application.",
        {"application_id": ID},
        application_status,
        ("application_id",),
    ),
    "get_pipeline_summary": Tool(
        "Count applications per stage in the database, including zeros. Supports combined filters.",
        FILTERS,
        pipeline,
    ),
}
DEFINITIONS = [tool.schema(name) for name, tool in REGISTRY.items()]


def execute(name, raw, user):
    authorize(user)
    try:
        tool = REGISTRY[name]
        supplied = json.loads(raw)
        if (
            not isinstance(supplied, dict)
            or supplied.keys() - tool.fields.keys()
            or set(tool.required) - supplied.keys()
        ):
            raise ValueError
        args = {
            key: validate(value, tool.fields[key]) for key, value in supplied.items()
        }
        if args.get("min_experience", 0) > args.get("max_experience", 100):
            raise ValueError
        if name == NOTICE:
            args.setdefault("max_days", 15)
        if "job_id" in args and not Job.objects.filter(pk=args["job_id"]).exists():
            return {"records": [], "more": False, "unavailable": True, "filters": args}
        result = tool.run(args)
        if not result["records"] and (
            "application_id" in args or "candidate_id" in args
        ):
            result["unavailable"] = True
    except (KeyError, ValueError, TypeError, RecursionError):
        raise Problem(
            "The AI requested an unsupported tool or invalid arguments.", 502
        ) from None
    return dict(result, filters=args)
