# backend/routers/ingest.py
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from typing import List, Optional
from pydantic import BaseModel
from database import db

from dotenv import load_dotenv
import os
import io
import json
import re
from uuid import uuid4
from datetime import datetime

# File parsing
from pypdf import PdfReader
import docx  # python-docx

# Groq
from groq import Groq

router = APIRouter(prefix="/ingest", tags=["Ingest"])

load_dotenv()
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

MAX_CHARS_PER_CHUNK = int(os.getenv("MAX_CHARS_PER_CHUNK", 9000))

if not GROQ_API_KEY:
    raise RuntimeError("GROQ_API_KEY missing. Add it to backend/.env")

groq_client = Groq(api_key=GROQ_API_KEY)
CURRENT_MODEL = GROQ_MODEL  # may change via fallback


class GeneratedMCQ(BaseModel):
    question: str
    options: List[str]
    answer: str
    explanation: Optional[str] = None
    topic: Optional[str] = None
    batch_id: Optional[str] = None
    source_file: Optional[str] = None
    created_at: Optional[datetime] = None


# ---------- Helpers: text extraction ----------

def normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def extract_text_from_pdf(file_bytes: bytes) -> str:
    with io.BytesIO(file_bytes) as fh:
        reader = PdfReader(fh)
        parts = []
        for page in reader.pages:
            txt = page.extract_text() or ""
            parts.append(txt)
    return normalize_whitespace("\n".join(parts))


def extract_text_from_docx(file_bytes: bytes) -> str:
    with io.BytesIO(file_bytes) as fh:
        document = docx.Document(fh)
        parts = [p.text for p in document.paragraphs]
    return normalize_whitespace("\n".join(parts))


def chunk(text: str, max_chars: int = MAX_CHARS_PER_CHUNK):
    for i in range(0, len(text), max_chars):
        yield text[i: i + max_chars]


def pick_fallback_model(client: Groq) -> Optional[str]:
    """Pick an alternative llama model if CURRENT_MODEL is decommissioned."""
    try:
        items = client.models.list().data
    except Exception:
        return None

    ids = [m.id for m in items if "llama" in m.id.lower()]
    ids.sort(reverse=True)

    for pref in ("versatile", "text", "instruct"):
        for mid in ids:
            if pref in mid:
                return mid
    return ids[0] if ids else None


# ---------- MCQ prompts ----------

SYSTEM_MSG_MCQ = (
    "You are an assistant that writes exam-quality multiple-choice questions (MCQs). "
    "Output must be STRICT JSON only—no prose—using this schema: "
    "[{"
    '"question": str, "options": [str, str, str, str], "answer": str, '
    '"explanation": str (optional), "topic": str (optional)'
    "}]"
)

USER_TEMPLATE_MCQ = (
    "From the following study text, create {num} varied MCQs.\n"
    "Rules:\n"
    "1) Exactly 1 correct answer per question.\n"
    "2) 4 options per question with plausible distractors.\n"
    "3) Keep questions concise and unambiguous.\n"
    "4) Include a brief 'explanation' for each.\n"
    "5) If a 'topic' is provided (e.g., '{topic}'), align questions to it as much as possible.\n\n"
    "TEXT START:\n{snippet}\nTEXT END\n\n"
    "Return ONLY a valid JSON array as specified—no markdown, no commentary."
)

SYSTEM_MSG_FILTER = "You are an assistant that selects only the text that is relevant to a given topic."

USER_TEMPLATE_FILTER = (
    "Topic: {topic}\n\n"
    "From the text below, extract ONLY the sentences and paragraphs that are most relevant "
    "to this topic. If almost nothing is relevant, return an empty string.\n\n"
    "TEXT START:\n{snippet}\nTEXT END"
)


def call_groq_for_mcqs(snippet: str, num: int = 5, topic: Optional[str] = None) -> List[dict]:
    """
    Calls Groq to generate MCQs from a text snippet.
    Topic behaviour is controlled by the caller via `snippet` and `topic`.
    """
    global CURRENT_MODEL

    def _query(model_id: str):
        user = USER_TEMPLATE_MCQ.format(num=num, topic=topic or "", snippet=snippet)
        response_format = {"type": "json_object"} if model_id.startswith("llama-3.") else None
        return groq_client.chat.completions.create(
            model=model_id,
            messages=[
                {"role": "system", "content": SYSTEM_MSG_MCQ},
                {"role": "user", "content": user},
            ],
            temperature=0.2,
            response_format=response_format,
        )

    try:
        resp = _query(CURRENT_MODEL)
    except Exception as e:
        msg = str(e)
        if "decommission" in msg.lower() or "model_decommissioned" in msg:
            alt = pick_fallback_model(groq_client)
            if not alt:
                raise HTTPException(
                    status_code=502,
                    detail=f"Model '{CURRENT_MODEL}' deprecated and no fallback found.",
                )
            CURRENT_MODEL = alt
            resp = _query(CURRENT_MODEL)
        else:
            raise

    content = (resp.choices[0].message.content or "").strip()

    data = None
    try:
        data = json.loads(content)
    except Exception:
        m = re.search(r"(\[.*\])", content, flags=re.S)
        if m:
            data = json.loads(m.group(1))

    if isinstance(data, dict):
        for key in ("items", "mcqs", "questions", "data"):
            if key in data and isinstance(data[key], list):
                data = data[key]
                break

    if not isinstance(data, list):
        raise HTTPException(
            status_code=502,
            detail="Groq returned non-JSON or unexpected shape",
        )

    return data


def extract_topic_relevant_text(full_text: str, topic: str) -> str:
    """
    Uses Groq to pick only text that is relevant to `topic`.
    Reused for both MCQs and summaries.
    """
    if not topic:
        return ""
    snippet = full_text[:16000]
    user_msg = USER_TEMPLATE_FILTER.format(topic=topic, snippet=snippet)

    resp = groq_client.chat.completions.create(
        model=CURRENT_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_MSG_FILTER},
            {"role": "user", "content": user_msg},
        ],
        temperature=0.2,
    )
    return (resp.choices[0].message.content or "").strip()


# ---------- MCQ route ----------

@router.post("/upload")
async def upload_and_generate(
    file: UploadFile = File(...),
    topic: Optional[str] = Form(None),
    num: int = Form(10),
):
    # 1) Read and extract raw text from file
    ext = (file.filename or "").lower()
    raw = await file.read()

    if ext.endswith(".pdf"):
        full_text = extract_text_from_pdf(raw)
    elif ext.endswith(".docx") or ext.endswith(".doc"):
        full_text = extract_text_from_docx(raw)
    else:
        raise HTTPException(
            status_code=400,
            detail="Please upload a .pdf or .docx file",
        )

    if not full_text or len(full_text) < 200:
        raise HTTPException(
            status_code=400,
            detail="File text is too short or unreadable",
        )

    # 2) Topic handling for MCQs – logic preserved
    topic = (topic or "").strip()
    if topic:
        try:
            filtered = extract_topic_relevant_text(full_text, topic)
        except Exception as e:
            print("Topic filtering failed, falling back to full text:", e)
            filtered = ""
        source_text = filtered if filtered and len(filtered) > 200 else full_text
    else:
        source_text = full_text

    # 3) Take first chunk
    first_chunk = next(chunk(source_text, MAX_CHARS_PER_CHUNK))

    # 4) Ask Groq for MCQs
    try:
        mcqs = call_groq_for_mcqs(first_chunk, num=num, topic=topic or None)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Groq generation failed: {e}",
        )

    # 5) Clean up and normalize MCQs
    batch_id = str(uuid4())
    source_name = (file.filename or "").strip()
    created_at = datetime.utcnow()

    cleaned: List[dict] = []
    for item in mcqs:
        q = (item.get("question") or "").strip()
        opts = item.get("options") or []
        ans = (item.get("answer") or "").strip()
        exp = (item.get("explanation") or "").strip() or None
        top = (item.get("topic") or topic or "").strip() or None

        if not q or not isinstance(opts, list) or len(opts) < 2 or not ans:
            continue

        if ans not in opts:
            opts = list(opts) + [ans]

        opts = (list(opts) + [""] * 4)[:4]

        cleaned.append(
            {
                "question": q,
                "options": opts,
                "answer": ans,
                "explanation": exp,
                "topic": top,
                "batch_id": batch_id,
                "source_file": source_name,
                "created_at": created_at,
            }
        )

    if not cleaned:
        raise HTTPException(status_code=502, detail="No valid MCQs produced")

    # 6) Save MCQs to MongoDB
    inserted_ids = []
    if db is not None:
        try:
            result = db.mcqs.insert_many(cleaned)
            inserted_ids = result.inserted_ids
        except Exception as exc:
            print("DB insert failed:", exc)

    # 7) Build JSON-safe items (fixes ObjectId error)
    safe_items = []
    for item in cleaned:
        doc = dict(item)
        if "_id" in doc:
            # drop _id or convert to string; here we drop it to keep response clean
            doc.pop("_id", None)
        safe_items.append(doc)

    # 8) Response
    return {
        "message": "MCQs generated and saved",
        "count": len(inserted_ids) if inserted_ids else len(cleaned),
        "insertedIds": [str(x) for x in inserted_ids],
        "batch_id": batch_id,
        "source_file": source_name,
        "model_used": CURRENT_MODEL,
        "used_topic": topic or None,
        "items": safe_items,
    }


# ---------- Summary prompts & route ----------

SYSTEM_MSG_SUMMARY = (
    "You are an assistant that writes clear, student-friendly study notes. "
    "Focus on key concepts, definitions, formulas, and important points. "
    "Avoid unnecessary fluff."
)

USER_TEMPLATE_SUMMARY = (
    "You are given text from a study resource.\n"
    "Write a concise but comprehensive summary as bullet-point notes.\n"
    "If a topic is provided, focus on that topic: '{topic}'.\n"
    "Use short headings and bullet points where helpful.\n\n"
    "TEXT START:\n{snippet}\nTEXT END"
)


def call_groq_for_summary(snippet: str, topic: Optional[str] = None) -> str:
    user = USER_TEMPLATE_SUMMARY.format(topic=topic or "", snippet=snippet)
    resp = groq_client.chat.completions.create(
        model=CURRENT_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_MSG_SUMMARY},
            {"role": "user", "content": user},
        ],
        temperature=0.2,
    )
    return (resp.choices[0].message.content or "").strip()


@router.post("/summary")
async def summarize_upload(
    file: UploadFile = File(...),
    topic: Optional[str] = Form(None),
):
    """
    New endpoint for SummaryPage:
    - No topic  -> summary of full PDF/DOCX
    - Topic set -> summary of topic-relevant text
    """
    ext = (file.filename or "").lower()
    raw = await file.read()

    if ext.endswith(".pdf"):
        full_text = extract_text_from_pdf(raw)
    elif ext.endswith(".docx") or ext.endswith(".doc"):
        full_text = extract_text_from_docx(raw)
    else:
        raise HTTPException(
            status_code=400,
            detail="Please upload a .pdf or .docx file",
        )

    if not full_text or len(full_text) < 200:
        raise HTTPException(
            status_code=400,
            detail="File text is too short or unreadable",
        )

    topic = (topic or "").strip()
    if topic:
        try:
            filtered = extract_topic_relevant_text(full_text, topic)
        except Exception as e:
            print("Topic filtering (summary) failed, falling back to full text:", e)
            filtered = ""
        source_text = filtered if filtered and len(filtered) > 200 else full_text
    else:
        source_text = full_text

    snippet = "".join(
        it for i, it in zip(range(2), chunk(source_text, MAX_CHARS_PER_CHUNK))
    )

    try:
        summary_text = call_groq_for_summary(snippet, topic=topic or None)
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Groq summary generation failed: {e}",
        )

    batch_id = str(uuid4())
    source_name = (file.filename or "").strip()
    created_at = datetime.utcnow()

    return {
        "batch_id": batch_id,
        "summary": summary_text,
        "topic": topic or None,
        "source_file": source_name,
        "created_at": created_at.isoformat() + "Z",
        "used_text": "topic-filtered" if topic else "full-document",
    }
