import io
import re
import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel
from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import Document, StudyGuide, User
from app.services.ai_service import generate_study_guide_from_text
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
    created_at: datetime
    study_guide: StudyGuideResponse | None = None

    model_config = {"from_attributes": True}


def parse_page_range(focus_scope: str, total_pages: int) -> tuple[int, int] | None:
    """
    Agar focus_scope mein '1-15' ya 'pages 5-10' ya 'slides 1 to 20' likha ho
    to 0-based (start_idx, end_idx) return karta hai.
    """
    if not focus_scope:
        return None
    match = re.search(r"\b(\d+)\s*(?:-|to)\s*(\d+)\b", focus_scope.lower())
    if not match:
        return None
    start_page = max(1, int(match.group(1)))
    end_page = min(total_pages, int(match.group(2)))
    if start_page > end_page:
        return None
    return (start_page - 1, end_page)


def extract_text_from_upload(
    file: UploadFile, file_bytes: bytes, focus_scope: str = ""
) -> str:
    filename = (file.filename or "").lower()

    if filename.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(file_bytes))
        total_pages = len(reader.pages)
        page_range = parse_page_range(focus_scope, total_pages)
        if page_range:
            start_idx, end_idx = page_range
            selected_pages = reader.pages[start_idx:end_idx]
        else:
            selected_pages = reader.pages
        pages_text = [page.extract_text() or "" for page in selected_pages]
        return "\n".join(pages_text).strip()

    if filename.endswith(".txt") or filename.endswith(".md"):
        return file_bytes.decode("utf-8", errors="ignore").strip()

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported file format. Please upload a .pdf, .txt, or .md file.",
    )


@router.post("/upload", response_model=DocumentWithGuideResponse, status_code=status.HTTP_201_CREATED)
async def upload_document_and_generate_guide(
    title: str = Form(..., min_length=2, max_length=255),
    language: str = Form("english"),
    focus_scope: str = Form(""),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    extracted_text = extract_text_from_upload(file, file_bytes, focus_scope)
    if len(extracted_text) < 50:
        raise HTTPException(
            status_code=400,
            detail="Could not extract enough readable text from this file or selected page range.",
        )

    # 1. Pehle AI call karo (DB transaction khule baghair)
    try:
        ai_guide = generate_study_guide_from_text(
            title=title,
            raw_text=extracted_text,
            language=language,
            focus_scope=focus_scope,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI study guide generation failed: {str(exc)}",
        )

    # 2. Ab ek saath DB mein save aur commit karo
    new_doc = Document(
        user_id=current_user.id,
        title=title,
        raw_text=extracted_text,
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


@router.get("/", response_model=list[DocumentWithGuideResponse])
def list_my_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Document)
        .filter(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
        .all()
    )