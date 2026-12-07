import hashlib
import importlib.util
import json
import os
from itertools import islice
import subprocess
import sys
from bisect import bisect_right
from itertools import groupby
from pathlib import Path, PurePosixPath

from django.db import transaction
from .models import Document, DocumentChunk, Processing
from .extract import MAX_BYTES, InvalidDocument


def chunks(blocks, size, overlap):
    if not 0 <= overlap <= size // 2 or not 256 <= size <= 5000:
        raise InvalidDocument("Check the configured policy chunk size and overlap.")
    for (page, heading), group in groupby(blocks, key=lambda b: (b[0], b[1])):
        lines = list(group)
        offsets, parts, position = [], [], 0
        for _, _, _, text in lines:
            offsets.append(position)
            parts.append(text)
            position += len(text) + 1
        content = "\n".join(parts)
        start = 0
        while start < len(content):
            end = min(start + size, len(content))
            if end < len(content):
                for boundary in ("\n", " "):
                    cut = content.rfind(
                        boundary, start + max(size // 2, overlap + 1), end
                    )
                    if cut >= 0:
                        end = cut + 1
                        break
            first = lines[bisect_right(offsets, start) - 1][2]
            last = lines[bisect_right(offsets, end - 1) - 1][2]
            yield dict(
                content=content[start:end].strip(),
                page_number=page,
                section_title=heading,
                source_metadata=(
                    {"first_line": first, "last_line": last} if first else {}
                ),
            )
            if end == len(content):
                break
            start = end - overlap


def parse(kind, data):
    # Vercel injects bundled dependencies into the parent interpreter's sys.path.
    # An isolated child does not inherit those paths. Pass only installed parser
    # package roots, keeping credentials and arbitrary PYTHONPATH out of the child.
    dependencies = sorted(
        {
            str(Path(importlib.util.find_spec(package).origin).resolve().parent.parent)
            for package in ("pypdf", "docx")
        }
    )
    bootstrap = (
        "import json,runpy,sys; "
        "paths,script,kind=sys.argv[1:]; "
        "sys.path[:0]=json.loads(paths); "
        "sys.argv=[script,kind]; "
        "runpy.run_path(script,run_name='__main__')"
    )
    try:
        proc = subprocess.run(
            [
                sys.executable, "-I", "-S", "-c", bootstrap,
                json.dumps(dependencies), str(Path(__file__).with_name("extract.py")), kind,
            ],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            env={},
            timeout=12,
            check=True,
        )
    except (subprocess.TimeoutExpired, subprocess.CalledProcessError):
        raise InvalidDocument(
            "Document exceeded parser limits or could not be read."
        ) from None
    result = json.loads(proc.stdout)
    if "error" in result:
        raise InvalidDocument(result["error"])
    return result["blocks"]


@transaction.atomic
def index_document(pk):
    doc = Document.objects.select_for_update().get(pk=pk)
    if doc.archived:
        return "Skipped archived document"
    try:
        try:
            size = int(os.getenv("POLICY_CHUNK_CHARS", "2400"))
            overlap = int(os.getenv("POLICY_OVERLAP_CHARS", "240"))
        except ValueError:
            raise InvalidDocument(
                "Check the configured policy chunk size and overlap."
            ) from None
        path = PurePosixPath(doc.file.name)
        if (
            path.is_absolute()
            or ".." in path.parts
            or path.suffix.lower() != "." + doc.file_type.lower()
        ):
            raise InvalidDocument("Unsupported private file reference.")
        with doc.file.open("rb") as stream:
            data = stream.read(MAX_BYTES + 1)
        if not 0 < len(data) <= MAX_BYTES:
            raise InvalidDocument("Choose a nonempty file of at most 10 MB.")
        digest = hashlib.sha256(
            f"1:{doc.file_type}:{size}:{overlap}:".encode() + data
        ).hexdigest()
        if (
            doc.status == Processing.READY
            and doc.index_digest == digest
            and doc.chunks.exists()
        ):
            return "Already indexed"
        blocks = parse(doc.file_type, data)
        rows = [
            DocumentChunk(document=doc, chunk_index=i, **item)
            for i, item in enumerate(islice(chunks(blocks, size, overlap), 4097))
        ]
        if len(rows) > 4096:
            raise InvalidDocument("Document exceeds the searchable chunk limit.")
    except (OSError, InvalidDocument) as exc:
        doc.status = Processing.FAILED
        doc.processing_error = (
            str(exc)
            if isinstance(exc, InvalidDocument)
            else "Private file bytes are unavailable."
        )
        doc.save(update_fields=["status", "processing_error", "updated_at"])
        return "Failed: " + doc.processing_error
    doc.chunks.all().delete()
    DocumentChunk.objects.bulk_create(rows, batch_size=100)
    doc.status, doc.index_digest, doc.processing_error = Processing.READY, digest, ""
    doc.save(update_fields=["status", "index_digest", "processing_error", "updated_at"])
    return f"Indexed {len(rows)} chunks"
