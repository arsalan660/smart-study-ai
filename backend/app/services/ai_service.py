import os
from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise ValueError("GEMINI_API_KEY is missing in your .env file!")

client = genai.Client(api_key=GEMINI_API_KEY)


class ConceptItem(BaseModel):
    term: str = Field(description="Core concept, definition, or technical term.")
    explanation: str = Field(description="Clear, concise explanation with a practical example.")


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


def generate_study_guide_from_text(title: str, raw_text: str) -> StudyGuideOutput:
    prompt = f"""
    You are an expert university computer science and exam preparation tutor.
    Analyze the following lecture material titled "{title}" and generate a comprehensive,
    exam-ready study guide.

    Lecture Material:
    {raw_text[:45000]}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=StudyGuideOutput,
            temperature=0.3,
        ),
    )

    if not response.text:
        raise RuntimeError("Gemini returned an empty response.")

    return StudyGuideOutput.model_validate_json(response.text)