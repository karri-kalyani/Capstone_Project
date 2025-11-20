
from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional
from database import db

# If you already have a Pydantic model for MCQs, keep this import.
# It should define: question, options (List[str]), answer, explanation?, topic?
from models.mcq_model import MCQ  # noqa

router = APIRouter(prefix="/mcq", tags=["MCQ"])


def _to_dict(model):
    """Support both Pydantic v1 (.dict()) and v2 (.model_dump())."""
    if hasattr(model, "model_dump"):
        return model.model_dump()
    if hasattr(model, "dict"):
        return model.dict()
    return dict(model)




@router.post("/add")
def add_mcq(mcq: MCQ):
    """
    Add a single MCQ document.
    Body: MCQ(question, options[4], answer, explanation?, topic?, batch_id?, source_file?, created_at?)
    """
    doc = _to_dict(mcq)
    res = db.mcqs.insert_one(doc)
    return {"message": "MCQ added", "insertedId": str(res.inserted_id)}


@router.post("/add_many")
def add_many_mcqs(mcqs: List[MCQ]):
    """
    Add multiple MCQs at once.
    """
    docs = [_to_dict(m) for m in mcqs]
    if not docs:
        raise HTTPException(status_code=400, detail="No MCQs provided")
    res = db.mcqs.insert_many(docs)
    return {"message": "MCQs added", "count": len(res.inserted_ids), "insertedIds": [str(i) for i in res.inserted_ids]}


@router.get("/all")
def get_all_mcqs(
    limit: int = Query(0, ge=0, description="Optional cap on number of MCQs returned (0 = no limit)")
):
    """
    Return all MCQs (legacy endpoint used by the original Quiz page).
    NOTE: If you only want the latest upload, call /mcq/by-batch/{batch_id} instead.
    """
    projection = {
        "_id": 0,
        "question": 1,
        "options": 1,
        "answer": 1,
        "explanation": 1,
        "topic": 1,
        "batch_id": 1,
        "source_file": 1,
        "created_at": 1,
    }
    items = list(db.mcqs.find({}, projection).sort("created_at", -1))
    if limit and limit > 0:
        items = items[:limit]
    return {"count": len(items), "items": items}


@router.get("/by-batch/{batch_id}")
def get_mcqs_by_batch(batch_id: str):
    """
    Fetch MCQs that belong to a specific upload batch.
    Use this from the Quiz page to show only the freshly generated questions.
    """
    projection = {
        "_id": 0,
        "question": 1,
        "options": 1,
        "answer": 1,
        "explanation": 1,
        "topic": 1,
        "batch_id": 1,
        "source_file": 1,
        "created_at": 1,
    }
    docs = list(db.mcqs.find({"batch_id": batch_id}, projection).sort("created_at", -1))
    if not docs:
        raise HTTPException(status_code=404, detail="No MCQs found for this batch_id")
    return {"batch_id": batch_id, "count": len(docs), "items": docs}