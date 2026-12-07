from uuid import UUID
from django.core.management.base import BaseCommand, CommandError
from apps.documents.models import Document
from apps.documents.indexing import index_document


class Command(BaseCommand):
    help = "Index private policy files, keeping completed indexes and original files."

    def add_arguments(self, parser):
        parser.add_argument("--document", type=UUID)

    def handle(self, document=None, **options):
        rows = Document.objects.order_by("pk")
        rows = rows.filter(pk=document) if document else rows.filter(archived=False)
        if document and not rows.exists():
            raise CommandError("Document not found.")
        failures = 0
        for pk in rows.values_list("pk", flat=True).iterator():
            message = index_document(pk)
            failures += message.startswith("Failed")
            self.stdout.write(f"{pk}: {message}")
        if failures:
            raise CommandError(f"{failures} document(s) could not be indexed.")
