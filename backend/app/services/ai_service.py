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

# Priority order: fastest lite models pehle
MODELS_PRIORITY = [
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
]


def generate_with_fallback(contents, config: types.GenerateContentConfig):
    last_error = None
    for model_name in MODELS_PRIORITY:
        for attempt in range(1):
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
                print(f"[AI ERROR] {model_name} failed: {e.code} - {e.message}")
                if e.code in (429, 503):
                    time.sleep(1)
                    continue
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


def _build_instructions(language: str, focus_scope: str) -> tuple[str, str]:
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

    focus_instruction = ""
    if focus_scope and focus_scope.strip():
        focus_instruction = f"""
    STRICT FOCUS SCOPE:
    The student ONLY wants to study the following specific topics / pages / portion:
    "{focus_scope.strip()}"
    Generate the summary_markdown, key_concepts, and exam_tips STRICTLY focused on this requested scope.
    Do NOT include unrelated topics outside this scope unless briefly needed for context.
    """
    return lang_instruction, focus_instruction


def generate_study_guide_from_text(
    title: str,
    raw_text: str,
    language: str = "english",
    focus_scope: str = "",
) -> StudyGuideOutput:
    lang_instruction, focus_instruction = _build_instructions(language, focus_scope)

    prompt = f"""
    You are an expert university computer science and exam preparation tutor.
    Analyze the following lecture material titled "{title}" and generate a comprehensive,
    exam-ready study guide.

    Language Instruction:
    {lang_instruction}
    {focus_instruction}

    Lecture Material:
    {raw_text[:25000]}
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


def generate_study_guide_from_pdfs(
    title: str,
    pdf_bytes_list: list[bytes],
    language: str = "english",
    focus_scope: str = "",
) -> StudyGuideOutput:
    lang_instruction, focus_instruction = _build_instructions(language, focus_scope)

    prompt = f"""
    You are an expert university exam preparation tutor.
    The attached PDF file(s) may be scanned documents or past papers with images.
    Read all readable content from the attached PDF(s) titled "{title}" and generate
    a comprehensive, exam-ready study guide.

    Language Instruction:
    {lang_instruction}
    {focus_instruction}
    """

    contents = [
        types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf")
        for pdf_bytes in pdf_bytes_list
    ]
    contents.append(prompt)

    response = generate_with_fallback(
        contents=contents,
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
    {raw_text[:25000]}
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
def answer_document_question(
    title: str,
    context: str,
    question: str,
) -> str:
    prompt = f"""
    You are a concise, helpful university tutor.
    Answer the student's question about the lecture titled "{title}" clearly and briefly
    (3 to 6 short sentences or a few bullet points).
    Base your answer primarily on the lecture material below. If the student asks about
    a closely related concept not directly detailed in the notes, explain it simply and
    briefly in the context of this lecture. Use simple, easy-to-understand language.

    Lecture Material:
    {context[:12000]}

    Student Question:
    {question}
    """

    response = generate_with_fallback(
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.3,
        ),
    )

    return response.text.strip()