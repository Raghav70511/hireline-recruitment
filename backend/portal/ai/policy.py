"""Extractive answers. Only quotes present in retrieved excerpts can become policy claims."""

UNKNOWN = "I don't know based on the available policy documents."


def normalize(text):
    return " ".join(text.split())


def policy_reply(selection, evidence, format_records):
    quotes = selection.get("quotes")
    ids = selection.get("ids", [])
    conflict = selection.get("conflict", False)
    if (
        set(selection) - {"answer", "quotes", "ids", "conflict"}
        or type(conflict) is not bool
        or not isinstance(quotes, list)
        or not 1 <= len(quotes) <= 5
        or not isinstance(ids, list)
        or any(
            type(i) != str or i not in evidence or "excerpt" in evidence[i] for i in ids
        )
    ):
        return {"text": UNKNOWN}
    lines, sources, refs = [], [], []
    for citation in quotes:
        if not isinstance(citation, dict) or set(citation) != {"id", "quote"}:
            return {"text": UNKNOWN}
        key, quote = citation["id"], citation["quote"]
        row = evidence.get(key, {}) if isinstance(key, str) else {}
        if "excerpt" not in row or not isinstance(quote, str):
            return {"text": UNKNOWN}
        quote = normalize(quote)
        if not quote or quote not in normalize(row["excerpt"]):
            return {"text": UNKNOWN}
        location = f"chunk {row['chunk']}"
        if row.get("page"):
            location = f"page {row['page']}"
        elif row.get("heading"):
            location = row["heading"]
        elif row.get("first_line"):
            location = f"lines {row['first_line']}–{row['last_line']}"
        label = f"{row['filename']} · {location} · {key}"
        lines.append(quote)
        sources.append(label)
        refs.append({"chunkId": key, "documentId": row["document_id"], "label": label})
    if conflict and len(set(r["chunkId"] for r in refs)) < 2:
        return {"text": UNKNOWN}
    if ids:
        db = format_records(ids)
        lines.append(db["text"])
        sources.extend(db.get("sources", []))
    if conflict:
        lines.insert(0, "The retrieved policy passages conflict:")
    return {"text": "\n".join(lines), "sources": sources, "documentSources": refs}
