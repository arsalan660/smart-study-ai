from fastapi import FastAPI

app = FastAPI(
    title="Smart Study AI API",
    description="Backend service for AI study guides and practice quizzes",
    version="0.1.0",
)


@app.get("/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "service": "smart-study-ai",
        "version": "0.1.0",
    }