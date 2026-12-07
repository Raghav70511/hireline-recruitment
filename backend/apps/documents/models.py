from django.conf import settings
from django.core.validators import (
    FileExtensionValidator,
    MinValueValidator,
    MaxValueValidator,
)
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector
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
    index_digest = models.CharField(max_length=64, blank=True)
    processing_error = models.CharField(max_length=240, blank=True)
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


class DocumentChunk(Record):
    document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="chunks"
    )
    chunk_index = models.PositiveIntegerField()
    content = models.TextField()
    page_number = models.PositiveIntegerField(null=True)
    section_title = models.CharField(max_length=240, blank=True)
    source_metadata = models.JSONField(default=dict)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["document", "chunk_index"], name="policy_chunk_position"
            )
        ]
        indexes = [
            GinIndex(
                SearchVector("content", config="english"), name="policy_content_fts"
            )
        ]
