import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import Document, QuizAttempt, User
from app.services.ai_service import generate_quiz_from_text
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/quizzes", tags=["Quizzes & Grading"])


class QuizGeneratedResponse(BaseModel):
    attempt_id: uuid.UUID
    document_id: uuid.UUID
    total_questions: int
    questions: list[dict[str, Any]]
    attempted_at: datetime | None = None


class QuizSubmitRequest(BaseModel):
    # Student sends list of chosen option indexes (0-3), one per question
    answers: list[int] = Field(..., min_length=1)


class QuestionFeedback(BaseModel):
    question_index: int
    question: str
    selected_index: int
    correct_index: int
    is_correct: bool
    explanation: str


class QuizResultResponse(BaseModel):
    attempt_id: uuid.UUID
    document_id: uuid.UUID
    score_percentage: float
    correct_count: int
    total_questions: int
    feedback: list[QuestionFeedback]


@router.post(
    "/{document_id}/generate",
    response_model=QuizGeneratedResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_quiz_for_document(
    document_id: uuid.UUID,
    num_questions: int = Query(default=5, ge=3, le=10),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Ownership check: ensure document exists AND belongs to logged-in user
    doc = (
        db.query(Document)
        .filter(Document.id == document_id, Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    try:
        quiz_data = generate_quiz_from_text(
            title=doc.title,
            raw_text=doc.raw_text,
            num_questions=num_questions,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI quiz generation failed: {str(exc)}",
        )

    full_questions = [q.model_dump() for q in quiz_data.questions]

    attempt = QuizAttempt(
        document_id=doc.id,
        questions_json={"questions": full_questions},
        score=None,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    # Hide correct_index and explanation when sending questions to the student!
    student_questions = [
        {
            "index": idx,
            "question": q["question"],
            "options": q["options"],
        }
        for idx, q in enumerate(full_questions)
    ]

    return QuizGeneratedResponse(
    attempt_id=attempt.id,
    document_id=doc.id,
    total_questions=len(student_questions),
    questions=student_questions,
    attempted_at=getattr(attempt, "attempted_at", None),
    )


@router.post("/{attempt_id}/submit", response_model=QuizResultResponse)
def submit_quiz_answers(
    attempt_id: uuid.UUID,
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Join QuizAttempt -> Document to verify current_user owns this attempt
    attempt = (
        db.query(QuizAttempt)
        .join(Document, QuizAttempt.document_id == Document.id)
        .filter(QuizAttempt.id == attempt_id, Document.user_id == current_user.id)
        .first()
    )
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quiz attempt not found.",
        )

    questions = attempt.questions_json.get("questions", [])
    if len(payload.answers) != len(questions):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Expected {len(questions)} answers, got {len(payload.answers)}.",
        )

    correct_count = 0
    feedback_list: list[QuestionFeedback] = []

    for idx, (q, user_choice) in enumerate(zip(questions, payload.answers)):
        correct_idx = q["correct_index"]
        is_right = user_choice == correct_idx
        if is_right:
            correct_count += 1

        feedback_list.append(
            QuestionFeedback(
                question_index=idx,
                question=q["question"],
                selected_index=user_choice,
                correct_index=correct_idx,
                is_correct=is_right,
                explanation=q["explanation"],
            )
        )

    score_pct = round((correct_count / len(questions)) * 100, 2)
    attempt.score = int(round(score_pct))
    db.commit()

    return QuizResultResponse(
        attempt_id=attempt.id,
        document_id=attempt.document_id,
        score_percentage=score_pct,
        correct_count=correct_count,
        total_questions=len(questions),
        feedback=feedback_list,
    )
@router.get("/{document_id}/history")
def get_quiz_history(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    
    doc = (
        db.query(Document)
        .filter(Document.id == document_id, Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    attempts = (
        db.query(QuizAttempt)
        .filter(
            QuizAttempt.document_id == document_id,
            QuizAttempt.score.isnot(None), 
        )
        .order_by(QuizAttempt.attempted_at.desc())
        .all()
    )

    return [
        {
            "attempt_id": str(a.id),
            "score": round(a.score, 1),
            "total_questions": len(a.questions_json) if a.questions_json else 0,
            "attempted_at": a.attempted_at.isoformat() if a.attempted_at else None,
        }
        for a in attempts
    ]