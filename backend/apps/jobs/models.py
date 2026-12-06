from django.conf import settings
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from common.models import Record, choice_check


class JobStatus(models.TextChoices):
    DRAFT = "Draft"
    OPEN = "Open"
    CLOSED = "Closed"


class Employment(models.TextChoices):
    FULL_TIME = "Full-time"
    PART_TIME = "Part-time"
    CONTRACT = "Contract"
    INTERNSHIP = "Internship"


class Job(Record):
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        limit_choices_to={"role": "Recruiter"},
    )
    title = models.CharField(max_length=200)
    department = models.CharField(max_length=120)
    location = models.CharField(max_length=200)
    employment_type = models.CharField(max_length=16, choices=Employment)
    experience_requirement = models.CharField(
        max_length=200,
        validators=[RegexValidator(r"\S", "Describe the required experience.")],
    )
    openings = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    description = models.TextField()
    status = models.CharField(max_length=10, choices=JobStatus, default=JobStatus.DRAFT)

    class Meta:
        indexes = [
            models.Index(fields=["status", "-created_at"]),
            models.Index(fields=["department", "location"]),
        ]
        constraints = [
            choice_check("status", JobStatus, "job_known_status"),
            choice_check("employment_type", Employment, "job_known_employment"),
            models.CheckConstraint(
                condition=models.Q(openings__gte=1), name="job_positive_openings"
            ),
            models.CheckConstraint(
                condition=~models.Q(experience_requirement=""),
                name="job_experience_required",
            ),
        ]

    def __str__(self):
        return self.title
