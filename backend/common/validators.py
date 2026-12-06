from django.conf import settings
from django.core.exceptions import ValidationError


def validate_resume_size(value):
    if not 0 < value <= settings.RESUME_MAX_BYTES:
        raise ValidationError("Resume size is outside the configured limit.")


def validate_resume_file(value):
    validate_resume_size(value.size)


def validate_document_file(value):
    if not 0 < value.size <= 10 * 1024 * 1024:
        raise ValidationError("Policy files must be nonempty and at most 10 MiB.")


def validate_skills(value):
    if not isinstance(value, list) or any(
        not isinstance(s, str) or not s.strip() for s in value
    ):
        raise ValidationError("Expected a list of nonempty skills.")


def validate_entries(value, keys):
    if not isinstance(value, list) or any(
        not isinstance(row, dict)
        or set(row) != keys
        or any(not isinstance(v, str) or not v.strip() for v in row.values())
        for row in value
    ):
        raise ValidationError("Expected records with fields " + ", ".join(sorted(keys)))


def validate_work(value):
    validate_entries(value, {"role", "organization"})


def validate_education(value):
    validate_entries(value, {"qualification", "school"})
