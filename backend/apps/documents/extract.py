"""Bounded policy parsers. Executed in a short-lived interpreter with file bytes on stdin."""

import io
import json
import re
import sys
import unicodedata
from pathlib import PurePosixPath
from zipfile import ZipFile

MAX_BYTES = 10 * 1024 * 1024
MAX_TEXT = 800_000


class InvalidDocument(ValueError):
    pass


def text_lines(data):
    encoding = "utf-16" if data.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    try:
        text = data.decode(encoding)
    except UnicodeError:
        raise InvalidDocument(
            "Text files must use UTF-8 or BOM-marked UTF-16."
        ) from None
    if any(unicodedata.category(c) == "Cc" and c not in "\r\n\t\f" for c in text):
        raise InvalidDocument("This file contains binary data.")
    for line, value in enumerate(text.splitlines(), 1):
        yield None, "", line, value


def pdf_lines(data):
    from pypdf import PdfReader

    if not data.startswith(b"%PDF-"):
        raise InvalidDocument("Invalid PDF signature.")
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise InvalidDocument("Password-protected PDFs are unsupported.")
    if len(reader.pages) > 150:
        raise InvalidDocument("PDF exceeds the 150-page limit.")
    for page, item in enumerate(reader.pages, 1):
        yield page, "", None, item.extract_text() or ""


def word_lines(data):
    from docx import Document
    from docx.table import Table

    with ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if (
            len(entries) > 1200
            or sum(i.file_size for i in entries) > 32 * 1024**2
            or any(
                i.flag_bits & 1
                or PurePosixPath(i.filename).is_absolute()
                or ".." in PurePosixPath(i.filename).parts
                for i in entries
            )
            or "word/document.xml" not in archive.namelist()
        ):
            raise InvalidDocument("Unsupported or oversized Word package.")
    doc = Document(io.BytesIO(data))
    headings = {}
    section = 1
    multiple_sections = len(doc.sections) > 1
    heading = "Section 1" if multiple_sections else ""
    for block in doc.iter_inner_content():
        if isinstance(block, Table):
            for row in block.rows:
                yield None, heading, None, " | ".join(cell.text for cell in row.cells)
        else:
            match = (
                re.fullmatch(r"Heading (\d+)", block.style.name)
                if block.style
                else None
            )
            if match:
                level = int(match[1])
                headings = {k: v for k, v in headings.items() if k < level}
                headings[level] = block.text.strip()
                labels = ([f"Section {section}"] if multiple_sections else []) + list(
                    headings.values()
                )
                heading = " / ".join(labels)[:240]
            yield None, heading, None, block.text
            if block._p.xpath("./w:pPr/w:sectPr"):
                section += 1
                headings.clear()
                heading = f"Section {section}"


def extract(kind, data):
    if not 0 < len(data) <= MAX_BYTES:
        raise InvalidDocument("Choose a nonempty file of at most 10 MB.")
    parsers = {"TXT": text_lines, "PDF": pdf_lines, "DOCX": word_lines}
    if kind not in parsers:
        raise InvalidDocument("Unsupported policy file format.")
    blocks = []
    length = 0
    for i, (page, heading, line, raw) in enumerate(parsers[kind](data)):
        length += len(raw)
        if length > MAX_TEXT or i >= 25000:
            raise InvalidDocument("Document exceeds the extraction limit.")
        text = "\n".join(
            re.sub(r"[^\S\n]+", " ", part).strip()
            for part in raw.replace("\x00", "").splitlines()
            if part.strip()
        )
        if text:
            blocks.append((page, heading, line, text))
    if not blocks:
        raise InvalidDocument(
            "No readable text. Scanned PDFs require OCR, which is unsupported."
            if kind == "PDF"
            else "No readable text was found."
        )
    return blocks


if __name__ == "__main__":
    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (8, 9))
    if sys.platform.startswith("linux"):
        resource.setrlimit(resource.RLIMIT_AS, (512 * 1024**2, 512 * 1024**2))
    try:
        result = {"blocks": extract(sys.argv[1], sys.stdin.buffer.read(MAX_BYTES + 1))}
    except InvalidDocument as exc:
        result = {"error": str(exc)}
    except Exception:
        result = {"error": "The document is damaged or unsupported."}
    print(json.dumps(result))
