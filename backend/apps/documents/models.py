from django.conf import settings
from django.core.validators import (
    FileExtensionValidator,
    MinValueValidator,
    MaxValueValidator,
)
from django.db import models
from common.models import Record, choice_check
from common.validators import validate_document_file


class Processing(models.TextChoices):
    PENDING = "Pending"
    PROCESSING = "Processing"
    READY = "Ready"
    FAILED = "Failed"


class Document(Record):
    title = models.CharField(max_length=200)
    original_filename = models.CharField(max_length=255)
    file = models.FileField(
        upload_to="policies/%Y/%m/",
        validators=[
            FileExtensionValidator(["pdf", "docx", "txt"]),
            validate_document_file,
        ],
    )
    file_type = models.CharField(
        max_length=4, choices=[(ext, ext) for ext in ("PDF", "DOCX", "TXT")]
    )
    size = models.PositiveBigIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(10 * 1024 * 1024)]
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        limit_choices_to={"role": "Recruiter"},
    )
    status = models.CharField(
        max_length=12, choices=Processing, default=Processing.PENDING
    )
    archived = models.BooleanField(default=False)

    class Meta:
        constraints = [
            choice_check("status", Processing, "document_known_status"),
            models.CheckConstraint(
                condition=models.Q(size__gt=0, size__lte=10485760),
                name="document_valid_size",
            ),
        ]

    def __str__(self):
        return self.title
