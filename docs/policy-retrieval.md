# Searching Hireline policies

A recruiter uploads a file in **Recruiter → Documents**. Ready and Indexed means that searchable text was committed to PostgreSQL. The assistant can then answer questions such as “How many interview rounds are required?” and link each supporting passage to the authorized original. The same staff policy library is available to viewers for reading. Recruiter permissions are required to upload, archive or retry indexing. Candidate resumes use a separate storage and access path.

## From a file to searchable passages

The upload stays in private Django storage. A short-lived local parser reads the uploaded bytes through standard input with an empty environment. Small uploads are indexed synchronously. Files are limited to 10 MiB. The parser has a 12-second wall-clock timeout, an 8-second CPU budget and a 512 MiB address-space limit on Linux.

| Format | Extraction and location |
| --- | --- |
| PDF | PyPDF reads up to 150 pages and retains the physical, one-based page number. Blank pages are skipped without renumbering. Password-protected and image-only PDFs report a processing error. |
| DOCX | python-docx reads body paragraphs, headings and table rows in document order. Chunks retain the heading path and, for multi-section files, the section number. Packages are limited to 1,200 entries and 32 MiB expanded. Word pagination, text boxes, headers and revision annotations are outside the extraction scope. |
| TXT | UTF-8, UTF-8 with BOM, and BOM-marked UTF-16 are supported. Binary control characters are rejected. Chunk locations retain the original first and last line. |

Normalization trims redundant whitespace. Chunks stay inside a PDF page or Word heading section and prefer line breaks, then word boundaries. The defaults are **2,400 characters per chunk with 240 characters of overlap**. Configure `POLICY_CHUNK_CHARS` (256–5,000) and `POLICY_OVERLAP_CHARS` (0 through half the chunk size) in the backend environment. Extraction stops at 800,000 raw text characters, 25,000 blocks or 4,096 chunks.

Migration `documents.0002_policy_index` adds a processing error and index digest to Document. DocumentChunk stores a UUID, document FK, unique per-document position, content, physical page or heading, and location metadata. A GIN index covers the English full-text expression. PostgreSQL already manages document lifecycle and access, so ranking and metadata filtering run together without another service.

## Retrieval and citations

The read-only Groq tool accepts `search_documents(query, document_id?, limit?)`. It searches active, indexed Ready documents. Up to 16 topical query terms are stemmed with PostgreSQL's English configuration. At least one must match, and the rank must reach 0.01. Results are ordered by rank and stable document/chunk position. The default is three passages with a maximum of five. Each excerpt contains at most 1,000 characters from the indexed text. This lexical search can miss paraphrases and multilingual policies.

Groq selects exact passages and their chunk IDs. Django accepts a quotation only when it appears in the excerpt retrieved for that turn, after whitespace normalization. Django builds citations from stored metadata and can render database facts alongside policy quotes. Conflicting passages can be cited together. The model judges relevance, so a valid citation establishes where wording came from, not whether it answers every interpretation of a question.

**Privacy.** Relevant excerpts, source labels, the question and selected recruitment fields may be sent to the configured external Groq account. Use documents authorized for that provider. Email, phone and common credential patterns are masked on a best-effort basis. Policy passages are treated as data. The tool can read only approved records. Stored policy answers are omitted from subsequent provider context and new turns retrieve current evidence. Before saving a cited reply, Django checks the chunk IDs and locks their current active documents. Archiving hides chunks from search and closes the original download endpoint. Historical messages stay in the owner's conversation.

## Operations and verification

Install the backend requirements and apply the schema migration. Existing file bytes are processed only when explicitly requested. Export the private backend environment before using these commands from `backend/`.

```sh
.venv/bin/python -m pip install -r requirements/base.txt
.venv/bin/python manage.py migrate documents
.venv/bin/python manage.py index_documents --document UUID
.venv/bin/python manage.py index_documents
```

The last command indexes the active library. Use the UUID form for a single document. A digest of the bytes, parser version and chunk configuration makes repeats idempotent. Changed files receive fresh chunk IDs in an atomic replacement. A failure retains the original file and prior chunk rows, records a safe reason, and makes the failed index ineligible for retrieval. Restore missing bytes before retrying. Existing files without a completed index appear as Pending in the portal.

The [fictional PDF, DOCX and TXT examples](demo-policies/) are suitable for demos or local tests. The automated suite uses a disposable local PostgreSQL database. Opt-in live tests send fictional material to Groq and consume quota.

```sh
.venv/bin/python manage.py test tests
HIRELINE_LIVE_GROQ=1 .venv/bin/python manage.py test tests.live_policy
cd ../frontend
npm run test:e2e -- policy-documents.spec.ts
HIRELINE_LIVE_GROQ=1 npm run test:e2e -- policy-documents.spec.ts -g 'real policy answer'
```

Run the live checks sequentially when the account has a low rate limit.
