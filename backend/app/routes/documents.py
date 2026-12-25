import hashlib
import io
import json
import re
import uuid
from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field
from app.services.ai_service import (
    answer_document_question,
    generate_study_guide_from_pdfs,
    generate_study_guide_from_text,
)

from docx import Document as DocxDocument
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pptx import Presentation
from pydantic import BaseModel
from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import Document, StudyGuide, User
from app.services.ai_service import (
    generate_study_guide_from_pdfs,
    generate_study_guide_from_text,
)
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/documents", tags=["Documents & Study Guides"])


class StudyGuideResponse(BaseModel):
    id: uuid.UUID
    summary_markdown: str
    key_concepts: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class DocumentWithGuideResponse(BaseModel):
    id: uuid.UUID
    title: str
    subject: str
    created_at: datetime
    study_guide: StudyGuideResponse | None = None

    model_config = {"from_attributes": True}


def parse_page_range(focus_scope: str, total_items: int) -> tuple[int, int] | None:
    if not focus_scope:
        return None
    match = re.search(r"\b(\d+)\s*(?:-|to)\s*(\d+)\b", focus_scope.lower())
    if not match:
        return None
    start_num = max(1, int(match.group(1)))
    end_num = min(total_items, int(match.group(2)))
    if start_num > end_num:
        return None
    return (start_num - 1, end_num)


def extract_text_from_upload(
    file: UploadFile, file_bytes: bytes, focus_scope: str = ""
) -> str:
    filename = (file.filename or "").lower()

    if filename.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(file_bytes))
        total_pages = len(reader.pages)
        page_range = parse_page_range(focus_scope, total_pages)
        selected_pages = (
            reader.pages[page_range[0] : page_range[1]] if page_range else reader.pages
        )
        pages_text = [page.extract_text() or "" for page in selected_pages]
        return "\n".join(pages_text).strip()

    if filename.endswith(".docx"):
        doc = DocxDocument(io.BytesIO(file_bytes))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(
                    cell.text.strip() for cell in row.cells if cell.text.strip()
                )
                if row_text:
                    parts.append(row_text)
        return "\n".join(parts).strip()

    if filename.endswith(".doc"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Legacy .doc format is not supported. Please save/export it as .docx or .pdf.",
        )

    if filename.endswith(".pptx"):
        prs = Presentation(io.BytesIO(file_bytes))
        total_slides = len(prs.slides)
        slide_range = parse_page_range(focus_scope, total_slides)
        slides_list = list(prs.slides)
        selected_slides = (
            slides_list[slide_range[0] : slide_range[1]] if slide_range else slides_list
        )

        slides_text = []
        for idx, slide in enumerate(selected_slides, start=1):
            parts = []
            for shape in slide.shapes:
                if shape.has_text_frame and shape.text.strip():
                    parts.append(shape.text.strip())
            if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
                note_text = slide.notes_slide.notes_text_frame.text.strip()
                if note_text:
                    parts.append(f"[Speaker Notes]: {note_text}")
            if parts:
                slides_text.append(f"--- Slide {idx} ---\n" + "\n".join(parts))
        return "\n\n".join(slides_text).strip()

    if filename.endswith(".ppt"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Legacy .ppt format is not supported. Please save/export it as .pptx or .pdf.",
        )

    if filename.endswith(".txt") or filename.endswith(".md"):
        return file_bytes.decode("utf-8", errors="ignore").strip()

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported file format. Please upload .pdf, .docx, .pptx, .txt, or .md files.",
    )


@router.post("/upload", response_model=DocumentWithGuideResponse, status_code=status.HTTP_201_CREATED)
async def upload_document_and_generate_guide(
    response: Response,
    title: str = Form(..., min_length=2, max_length=255),
    subject: str | None = Form(None, max_length=100, pattern=r"\S"),
    language: str = Form("english"),
    focus_scope: str = Form(""),
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one file.")

    digests = []
    for file in files:
        digest = hashlib.sha256()
        while chunk := await file.read(1024 * 1024):
            digest.update(chunk)
        digests.append(digest.digest())
        await file.seek(0)

    file_hash = (digests[0] if len(digests) == 1 else hashlib.sha256(b"".join(digests)).digest()).hex()
    options = [language, focus_scope, [(f.filename or "").lower().split(".")[-1] for f in files]]
    options_hash = hashlib.sha256(json.dumps(options).encode()).hexdigest()
    user_id = current_user.id
    cached = db.query(Document).join(Document.study_guide).filter(
        Document.user_id == user_id,
        Document.file_hash == file_hash,
        Document.options_hash == options_hash,
    ).first()
    if cached:
        if subject and cached.subject != subject.strip():
            cached.subject = subject.strip()
            db.commit()
        response.status_code = status.HTTP_200_OK
        return cached
    db.rollback()

    combined_parts = []
    pdf_bytes_list = []

    for file in files:
        file_bytes = await file.read()
        if not file_bytes:
            continue
        if (file.filename or "").lower().endswith(".pdf"):
            pdf_bytes_list.append(file_bytes)
        text = extract_text_from_upload(file, file_bytes, focus_scope)
        if text:
            combined_parts.append(f"=== FILE: {file.filename} ===\n{text}")

    extracted_text = "\n\n".join(combined_parts).strip()

    # 1. Pehle AI call karo (DB transaction khule baghair)
    try:
        if len(extracted_text) >= 50:
            ai_guide = generate_study_guide_from_text(
                title=title,
                raw_text=extracted_text,
                language=language,
                focus_scope=focus_scope,
            )
            doc_raw_text = extracted_text
        elif pdf_bytes_list:
            # Scanned PDF fallback: seedha Gemini Vision ko bhejo
            ai_guide = generate_study_guide_from_pdfs(
                title=title,
                pdf_bytes_list=pdf_bytes_list,
                language=language,
                focus_scope=focus_scope,
            )
            doc_raw_text = ai_guide.summary_markdown
        else:
            raise HTTPException(
                status_code=400,
                detail="Could not extract enough readable text from the uploaded file(s) or selected range.",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI study guide generation failed: {str(exc)}",
        )

    # 2. Ab ek saath DB mein save aur commit karo
    new_doc = Document(
        user_id=user_id,
        subject=subject.strip() if subject else "General",
        file_hash=file_hash,
        options_hash=options_hash,
        title=title,
        raw_text=doc_raw_text,
    )
    db.add(new_doc)
    db.flush()

    new_guide = StudyGuide(
        document_id=new_doc.id,
        summary_markdown=ai_guide.summary_markdown,
        key_concepts={
            "concepts": [item.model_dump() for item in ai_guide.key_concepts],
            "exam_tips": ai_guide.exam_tips,
        },
    )
    db.add(new_guide)
    db.commit()
    db.refresh(new_doc)
    return new_doc


@router.get("/subjects", response_model=list[str])
def list_subjects(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(Document.subject).filter(Document.user_id == current_user.id)
    return [name for (name,) in rows.distinct().order_by(Document.subject)]


@router.get("/", response_model=list[DocumentWithGuideResponse])
def list_my_documents(
    subject: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Document).filter(Document.user_id == current_user.id)
    if subject is not None:
        query = query.filter(Document.subject == subject.strip())
    return query.order_by(Document.created_at.desc()).all()

class AskDocumentRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=500)


class AskDocumentResponse(BaseModel):
    answer: str


@router.post("/{document_id}/ask", response_model=AskDocumentResponse)
def ask_about_document(
    document_id: uuid.UUID,
    payload: AskDocumentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(Document)
        .filter(Document.id == document_id, Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    context = (doc.raw_text or "")[:12000]
    try:
        answer = answer_document_question(
            title=doc.title,
            context=context,
            question=payload.question.strip(),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to answer question: {str(exc)}",
        )

    return AskDocumentResponse(answer=answer)