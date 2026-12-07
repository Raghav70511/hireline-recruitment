import re
from functools import reduce
from operator import or_
from django.contrib.postgres.search import (
    SearchHeadline,
    SearchQuery,
    SearchRank,
    SearchVector,
)
from django.db.models import Q
from .models import Document, DocumentChunk, Processing

# Keep policy nouns and content terms; generic question scaffolding carries little evidence.
STOP = set(
    "a an and are as at by do does for from how in is it many of on or our policy policies procedure the to what which who with required".split()
)


def literal_excerpt(content, headline):
    """Use the ranked fragment as a locator; cite only text that exists in the chunk."""
    text = " ".join(content.split())
    fragment = " ".join(headline.split())
    if fragment and fragment in text:
        return fragment[:1000]
    words = fragment.split()
    for i in range(max(0, len(words) - 3)):
        offset = text.find(" ".join(words[i : i + 4]))
        if offset >= 0:
            start = max(0, offset - 120)
            return text[start : start + 1000]
    return text[:1000]


def search_documents(args):
    tokens = list(
        dict.fromkeys(
            t for t in re.findall(r"[^\W_]+", args["query"].casefold()) if t not in STOP
        )
    )[:16]
    if not tokens:
        return {"records": [], "more": False}
    query = reduce(or_, (SearchQuery(t, config="english") for t in tokens))
    vector = SearchVector("content", config="english")
    docs = Document.objects.filter(archived=False)
    if "document_id" in args:
        docs = docs.filter(pk=args["document_id"])
    rows = (
        DocumentChunk.objects.select_related("document")
        .filter(document__in=docs.filter(status=Processing.READY))
        .exclude(document__index_digest="")
    )
    rows = rows.annotate(search=vector, rank=SearchRank(vector, query)).filter(
        search=query, rank__gte=0.01
    )
    rows = rows.annotate(
        excerpt=SearchHeadline(
            "content",
            query,
            config="english",
            start_sel="",
            stop_sel="",
            min_words=15,
            max_words=80,
            max_fragments=1,
        )
    ).order_by("-rank", "document_id", "chunk_index")
    limit = args.get("limit", 3)
    records = []
    for chunk in rows[: limit + 1]:
        records.append(
            dict(
                id=str(chunk.pk),
                document_id=str(chunk.document_id),
                filename=chunk.document.original_filename,
                chunk=chunk.chunk_index + 1,
                page=chunk.page_number,
                heading=chunk.section_title,
                **chunk.source_metadata,
                excerpt=literal_excerpt(chunk.content, chunk.excerpt),
                relevance=round(chunk.rank, 4)
            )
        )
    result = {"records": records[:limit], "more": len(records) > limit}
    if not records:
        failed = docs.filter(status=Processing.FAILED)
        if "document_id" not in args:
            failed = failed.filter(
                reduce(or_, (Q(original_filename__icontains=t) for t in tokens))
            )
        errors = list(failed.values_list("processing_error", flat=True).distinct()[:2])
        if errors:
            result["processing_error"] = " ".join(errors)
    return result
