from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from vercel.blob import BlobNotFoundError
from vercel.blob import sync as blob

from apps.candidates.models import Resume
from apps.documents.models import Document


class Command(BaseCommand):
    help = "Copy referenced local private files to Vercel Blob, preserving database paths."

    def add_arguments(self, parser):
        parser.add_argument("--source", required=True)
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **options):
        source = Path(options["source"]).resolve()
        names = set(Resume.objects.values_list("file", flat=True))
        names.update(Document.objects.values_list("file", flat=True))
        for name in sorted(names):
            path = (source / name).resolve()
            if not path.is_relative_to(source) or not path.is_file():
                raise CommandError(f"Missing or invalid local file: {name}")
            if options["dry_run"]:
                self.stdout.write(f"Would copy {name}")
                continue
            data = path.read_bytes()
            try:
                existing = blob.get_blob(name, access="private")
            except BlobNotFoundError:
                blob.put_blob(name, data, access="private")
                self.stdout.write(f"Copied {name}")
                continue
            if existing.body != data:
                raise CommandError(f"Blob already contains different bytes: {name}")
            self.stdout.write(f"Already copied {name}")
