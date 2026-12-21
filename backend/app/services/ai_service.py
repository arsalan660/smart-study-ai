import os
import time
from dotenv import load_dotenv
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, Field

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise ValueError("GEMINI_API_KEY is missing in your .env file!")

client = genai.Client(api_key=GEMINI_API_KEY)

# Priority order: agar ek model high demand/busy ho to agla automatic try hoga
MODELS_PRIORITY = [
    
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
]


def generate_with_fallback(contents: str, config: types.GenerateContentConfig):
    last_error = None
    for model_name in MODELS_PRIORITY:
        for attempt in range(1):  # Har model ko max 2 dafa try karega
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                )
                if response.text:
                    return response
                raise RuntimeError(f"{model_name} returned an empty response.")
            except errors.APIError as e:
                last_error = e
                # High demand (503) ya rate limit (429): wait kar ke retry karo
                if e.code in (429, 503):
                    time.sleep(2 * (attempt + 1))  # 2s, phir 4s wait
                    continue
                # Model available/supported na ho (404): seedha agle model par jao
                if e.code == 404:
                    break
                raise e
    raise RuntimeError(
        f"All AI models are currently busy. Please try again in a moment. ({last_error})"
    )


class ConceptItem(BaseModel):
    term: str = Field(description="Core concept, definition, or technical term.")
    explanation: str = Field(
        description="Clear, concise explanation with a practical example."
    )


class StudyGuideOutput(BaseModel):
    summary_markdown: str = Field(
        description="Structured Markdown summary of the lecture with headings and bullet points."
    )
    key_concepts: list[ConceptItem] = Field(
        description="5 to 10 most important concepts or definitions from the material."
    )
    exam_tips: list[str] = Field(
        description="3 to 5 likely exam questions or high-yield revision points."
    )


def generate_study_guide_from_text(
    title: str, raw_text: str, language: str = "english"
) -> StudyGuideOutput:
    if language == "roman_urdu":
        lang_instruction = (
            "Write the explanations, summary_markdown body, and exam_tips in natural, "
            "easy-to-understand Roman Urdu (Urdu written in English alphabet, e.g., "
            "'Process ek running program hota hai'). Keep core technical terms and headings "
            "in English so university students can easily relate them to exam papers."
        )
    else:
        lang_instruction = (
            "Write the entire study guide in clear, simple, student-friendly English."
        )

    prompt = f"""
    You are an expert university computer science and exam preparation tutor.
    Analyze the following lecture material titled "{title}" and generate a comprehensive,
    exam-ready study guide.

    Language Instruction:
    {lang_instruction}

    Lecture Material:
    {raw_text[:45000]}
    """

    response = generate_with_fallback(
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=StudyGuideOutput,
            temperature=0.3,
        ),
    )

    return StudyGuideOutput.model_validate_json(response.text)


class QuizQuestion(BaseModel):
    question: str = Field(description="Clear exam-style multiple-choice question.")
    options: list[str] = Field(
        min_length=4,
        max_length=4,
        description="Exactly 4 distinct answer choices.",
    )
    correct_index: int = Field(
        ge=0,
        le=3,
        description="0-based index (0, 1, 2, or 3) of the correct option.",
    )
    explanation: str = Field(
        description="Short explanation of why the correct answer is right."
    )


class QuizOutput(BaseModel):
    questions: list[QuizQuestion] = Field(
        description="List of generated multiple-choice questions."
    )


def generate_quiz_from_text(
    title: str, raw_text: str, num_questions: int = 5
) -> QuizOutput:
    prompt = f"""
    You are an expert university examiner.
    Create {num_questions} challenging multiple-choice questions (MCQs) based strictly
    on the following lecture material titled "{title}".
    Each question must have exactly 4 options and one unambiguously correct answer.

    Lecture Material:
    {raw_text[:45000]}
    """

    response = generate_with_fallback(
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=QuizOutput,
            temperature=0.4,
        ),
    )

    return QuizOutput.model_validate_json(response.text)