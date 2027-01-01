from datetime import datetime
from importlib.util import find_spec
from json import JSONDecodeError, dumps, loads
from os import environ
from pathlib import Path
from subprocess import DEVNULL, PIPE, TimeoutExpired, run
from sys import executable
from threading import BoundedSemaphore
from time import perf_counter
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, text
from starlette.concurrency import run_in_threadpool

from .ai.retrieval import terms
from .auth import DB, Account, Input, User
from .pdf_worker import MAX_BYTES, MAX_PAGE_CHARS, MAX_PAGES

router = APIRouter(prefix="/documents")
parser_slots = BoundedSemaphore(2)
MAX_LIBRARY_DOCUMENTS = 30
MAX_LIBRARY_PAGES = 1200
MAX_LIBRARY_TEXT_BYTES = 12_000_000
WORKER_BOOTSTRAP = (
    "import json, runpy, sys; "
    "sys.path[:0] = json.loads(sys.argv[1]); "
    "sys.argv = sys.argv[2:]; "
    "runpy.run_path(sys.argv[0], run_name='__main__')"
)


class Document(BaseModel):
    id: UUID
    name: str
    pages: int
    duration_ms: int
    created_at: datetime


class PDFDocument(Document):
    empty_pages: list[int]


class TextDocumentInput(Input):
    name: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=1, max_length=MAX_PAGES * MAX_PAGE_CHARS)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        if not value.strip() or "\x00" in value:
            raise ValueError("Document name is required")
        return value.strip()


class Citation(BaseModel):
    document_id: UUID
    name: str
    page: int
    excerpt: str


def parse_pdf(data: bytes) -> list[str]:
    if len(data) > MAX_BYTES:
        raise HTTPException(413)
    if not data.startswith(b"%PDF-"):
        raise HTTPException(422)
    # Native subprocesses bypass Python's thread limits; enforce our own small
    # concurrency ceiling and reject overload rather than queueing uploads.
    if not parser_slots.acquire(blocking=False):
        raise HTTPException(429)
    try:
        env = {
            key: value
            for key, value in environ.items()
            if key.upper() in {"SYSTEMROOT", "WINDIR", "TEMP", "TMP"}
        }
        spec = find_spec("pypdf")
        roots = (
            [str(Path(spec.origin).resolve().parent.parent)]
            if spec and spec.origin
            else []
        )
        result = run(
            [
                executable,
                "-I",
                "-c",
                WORKER_BOOTSTRAP,
                dumps(roots),
                str(Path(__file__).with_name("pdf_worker.py")),
            ],
            input=data,
            stdout=PIPE,
            stderr=DEVNULL,
            env=env,
            timeout=8,
            check=False,
        )
    except TimeoutExpired as exc:
        raise HTTPException(422) from exc
    except OSError as exc:
        raise HTTPException(503) from exc
    finally:
        parser_slots.release()
    if result.returncode:
        raise HTTPException(422)
    try:
        pages: list[str] = loads(result.stdout)
    except (JSONDecodeError, UnicodeDecodeError) as exc:
        raise HTTPException(422) from exc
    if (
        not isinstance(pages, list)
        or not 1 <= len(pages) <= MAX_PAGES
        or not all(
            isinstance(page, str) and len(page) <= MAX_PAGE_CHARS for page in pages
        )
        or not any(pages)
    ):
        raise HTTPException(422)
    return pages


@router.post("", status_code=201)
async def upload(
    request: Request,
    db: DB,
    user: User,
    name: Annotated[str, Query(min_length=1, max_length=100)],
) -> PDFDocument:
    if request.headers.get("content-type") != "application/pdf":
        raise HTTPException(415)
    buffer = bytearray()
    async for part in request.stream():
        if len(buffer) + len(part) > MAX_BYTES:
            raise HTTPException(413)
        buffer.extend(part)
    begin = perf_counter()
    pages = await run_in_threadpool(parse_pdf, bytes(buffer))
    duration = round((perf_counter() - begin) * 1000)
    document = store_document(db, user, name, pages, duration)
    return PDFDocument(
        **document.model_dump(),
        empty_pages=[index for index, page in enumerate(pages, 1) if not page],
    )


@router.post("/text", status_code=201)
def upload_text(data: TextDocumentInput, db: DB, user: User) -> Document:
    """Save student-reviewed typed/OCR text as private source pages, not an OCR service."""
    if len(data.text.encode("utf-8")) > MAX_BYTES:
        raise HTTPException(413)
    pages = [page.strip() for page in data.text.split("\f")]
    if (
        not 1 <= len(pages) <= MAX_PAGES
        or not any(pages)
        or any("\x00" in page or len(page) > MAX_PAGE_CHARS for page in pages)
    ):
        raise HTTPException(422)
    return store_document(db, user, data.name, pages, 0)


def store_document(
    db: Connection, user: Account, name: str, pages: list[str], duration: int
) -> Document:
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
    if (
        db.scalar(
            text("SELECT count(*) FROM study_documents WHERE owner_id=:u"),
            {"u": user.id},
        )
        >= MAX_LIBRARY_DOCUMENTS
    ):
        raise HTTPException(409)
    usage = db.execute(
        text("""SELECT count(p.page) pages, COALESCE(sum(octet_length(p.body)),0) bytes
        FROM study_documents d JOIN study_document_pages p ON p.document_id=d.id
        WHERE d.owner_id=:u"""),
        {"u": user.id},
    ).one()
    if (
        usage.pages + len(pages) > MAX_LIBRARY_PAGES
        or usage.bytes + sum(len(page.encode("utf-8")) for page in pages)
        > MAX_LIBRARY_TEXT_BYTES
    ):
        raise HTTPException(409)
    row = (
        db.execute(
            text(
                "INSERT INTO study_documents(owner_id,name,pages,duration_ms) VALUES(:u,:n,:p,:ms) RETURNING *"
            ),
            {"u": user.id, "n": name, "p": len(pages), "ms": duration},
        )
        .mappings()
        .one()
    )
    db.execute(
        text(
            "INSERT INTO study_document_pages(document_id,page,body) VALUES(:id,:p,:b)"
        ),
        [{"id": row["id"], "p": i, "b": body} for i, body in enumerate(pages, 1)],
    )
    return Document.model_validate(row)


@router.get("")
def documents(db: DB, user: User) -> list[Document]:
    return [
        Document.model_validate(row)
        for row in db.execute(
            text(
                "SELECT * FROM study_documents WHERE owner_id=:u ORDER BY created_at DESC,id"
            ),
            {"u": user.id},
        ).mappings()
    ]


@router.get("/{doc}/pages/{page}")
def page_text(doc: UUID, page: int, db: DB, user: User) -> Citation:
    row = (
        db.execute(
            text("""SELECT d.id document_id,d.name,p.page,p.body excerpt
        FROM study_documents d JOIN study_document_pages p ON d.id=p.document_id
        WHERE d.id=:id AND d.owner_id=:u AND p.page=:p"""),
            {"id": doc, "u": user.id, "p": page},
        )
        .mappings()
        .one_or_none()
    )
    if not row:
        raise HTTPException(404)
    return Citation.model_validate(row)


@router.get("/{doc}/search")
def search_document(
    doc: UUID, q: Annotated[str, Query(max_length=250)], db: DB, user: User
) -> list[Citation]:
    rows = db.execute(
        text("""SELECT d.name,p.page,p.body FROM study_documents d JOIN study_document_pages p ON d.id=p.document_id
        WHERE d.id=:id AND d.owner_id=:u ORDER BY p.page"""),
        {"id": doc, "u": user.id},
    ).all()
    if not rows:
        raise HTTPException(404)
    keywords = terms(q)
    hits = []
    for row in rows:
        for offset in range(0, len(row.body), 650):
            excerpt = row.body[offset : offset + 800]
            score = len(keywords & terms(excerpt))
            if score:
                hits.append(
                    (
                        score,
                        Citation(
                            document_id=doc,
                            name=row.name,
                            page=row.page,
                            excerpt=excerpt,
                        ),
                    )
                )
    return [hit for _, hit in sorted(hits, key=lambda v: -v[0])[:5]]


@router.delete("/{doc}", status_code=204)
def delete_document(doc: UUID, db: DB, user: User) -> None:
    if not db.scalar(
        text("DELETE FROM study_documents WHERE id=:id AND owner_id=:u RETURNING id"),
        {"id": doc, "u": user.id},
    ):
        raise HTTPException(404)
    db.execute(
        text("""UPDATE personal_practice p SET prompt='{}', answer=''
            FROM personal_subjects s WHERE s.id=p.subject_id AND s.owner_id=:u
            AND p.prompt->'source'->>'document_id'=CAST(:id AS text)"""),
        {"id": doc, "u": user.id},
    )
