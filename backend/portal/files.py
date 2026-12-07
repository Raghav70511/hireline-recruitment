from pathlib import Path
from zipfile import ZipFile, BadZipFile
from django.conf import settings
from django.http import FileResponse, Http404
from django.utils import timezone
from django.views.decorators.http import require_GET
from apps.candidates.models import CandidateProfile, Resume
from apps.documents.models import Document
from apps.documents.indexing import index_document
from . import read
from .http import endpoint, STAFF, OWN, ACK, require_writer, Problem
from .events import audit


def upload(request, extensions, limit, *, policy=False):
    f = request.FILES.get("file")
    if not f or not 0 < f.size <= limit:
        raise Problem("Choose a nonempty file within the size limit.")
    ext = Path(f.name).suffix.lower()[1:]
    if ext not in extensions:
        raise Problem("Unsupported file type.")
    if ext == "pdf" and f.read(5) != b"%PDF-":
        raise Problem("Invalid PDF file.")
    if ext == "docx" and policy:
        if f.read(4) != b"PK\x03\x04":
            raise Problem("Invalid Word document.")
    elif ext == "docx":
        try:
            with ZipFile(f) as z:
                if "word/document.xml" not in z.namelist():
                    raise Problem("Invalid Word document.")
        except BadZipFile:
            raise Problem("Invalid Word document.")
    f.seek(0)
    return f, ext


def document(d):
    return dict(
        id=str(d.pk),
        name=d.original_filename,
        size=d.size,
        date=d.created_at,
        status=("Pending" if d.status == "Ready" and not d.index_digest else d.status),
        error=d.processing_error,
    )


@endpoint(["GET", "POST", "DELETE"], STAFF)
def documents(request, pk=None):
    if request.method == "GET":
        rows = Document.objects.filter(archived=False)
        return (
            document(rows.get(pk=pk))
            if pk
            else [document(d) for d in rows.order_by("-created_at")]
        )
    require_writer(request.user)
    if request.method == "DELETE" and pk:
        d = Document.objects.get(pk=pk, archived=False)
        d.archived = True
        d.save(update_fields=["archived", "updated_at"])
        audit(request.user, d, "Policy archived")
    elif request.method == "POST" and not pk:
        f, ext = upload(request, {"pdf", "txt", "docx"}, settings.POLICY_MAX_BYTES, policy=True)
        d = Document.objects.create(
            file=f,
            original_filename=f.name,
            title=Path(f.name).stem[:200],
            uploaded_by=request.user,
            size=f.size,
            file_type=ext.upper(),
            status="Pending",
        )
        index_document(d.pk)
        audit(request.user, d, "Policy uploaded")
    elif request.method == "POST" and pk:
        d = Document.objects.get(pk=pk, archived=False)
        index_document(d.pk)
        audit(request.user, d, "Policy reindexed")
    else:
        raise Problem("Unsupported document operation.", 405)
    return ACK


@endpoint(["POST", "PATCH", "DELETE"], OWN)
def resumes(request, pk=None):
    p = CandidateProfile.objects.select_for_update().get(user=request.user)
    rows = Resume.objects.filter(profile=p, archived_at=None)
    if (request.method == "POST") != (pk is None):
        raise Problem("Unsupported resume operation.", 405)
    old = rows.get(pk=pk) if pk else None
    if request.method == "PATCH" and request.data.get("isDefault") is True:
        rows.update(is_default=False)
        rows.filter(pk=pk).update(is_default=True)
        return ACK
    if request.method == "DELETE":
        rows.filter(pk=pk).update(archived_at=timezone.now(), is_default=False)
        if old.is_default:
            next_id = rows.order_by("-created_at").values_list("pk", flat=True).first()
            rows.filter(pk=next_id).update(is_default=True)
        return ACK
    f, ext = upload(request, {"pdf", "docx"}, settings.RESUME_MAX_BYTES)
    default = old.is_default if old else not rows.exists()
    if old:
        rows.filter(pk=pk).update(archived_at=timezone.now(), is_default=False)
    r = Resume.objects.create(
        profile=p,
        file=f,
        original_filename=f.name,
        size=f.size,
        is_default=default,
        content_type=(
            "application/pdf"
            if ext == "pdf"
            else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ),
    )
    return read.resume(r)


@require_GET
def download(request, kind, pk):
    if not request.user.is_authenticated:
        raise Http404
    if kind == "resume" and request.user.portal_role == "Candidate":
        record = Resume.objects.filter(profile__user=request.user, pk=pk).first()
    elif kind == "resume" and request.user.portal_role in STAFF:
        record = Resume.objects.filter(
            pk=pk, application__archived_at=None, application__isnull=False
        ).first()
    elif kind == "policy" and request.user.portal_role in STAFF:
        record = Document.objects.filter(pk=pk, archived=False).first()
    else:
        raise Http404
    if record is None:
        raise Http404
    try:
        stream = record.file.open("rb")
    except FileNotFoundError:
        raise Http404
    response = FileResponse(
        stream,
        filename=record.original_filename,
        as_attachment=record.file.name.lower().endswith(".pdf") is False,
    )
    response["Cache-Control"] = "private, no-store"
    return response
