from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import Base, engine, get_db
from app.models import models  # noqa: F401 - ensures models register with Base.metadata

# Creates all 4 tables in Neon PostgreSQL if they don't exist yet
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Smart Study AI API",
    description="Backend service for AI study guides and practice quizzes",
    version="0.2.0",
)


@app.get("/health", tags=["System"])
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "database": "connected",
        "service": "smart-study-ai",
    }