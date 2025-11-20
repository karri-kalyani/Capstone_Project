# backend/routers/quiz.py
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Dict, Optional, Any, List
from database import db

router = APIRouter(prefix="/quiz", tags=["Quiz"])

class ScoreRequest(BaseModel):
    # accept either key; frontend sends both
    answers: Optional[Dict[str, str]] = None
    answersMap: Optional[Dict[str, str]] = None
    batch_id: Optional[str] = Field(default=None, description="Batch ID to scope scoring")

@router.post("/calculate_score")
def calculate_score(req: ScoreRequest):
    # normalize answers map
    answers: Dict[str, str] = req.answersMap or req.answers or {}
    if not answers:
        raise HTTPException(status_code=422, detail="answers or answersMap is required")

    # build query: if batch provided, scope by it
    query: Dict[str, Any] = {}
    if req.batch_id:
        query["batch_id"] = req.batch_id

    # pull only this batch’s MCQs (or all if batch not provided)
    mcqs: List[Dict[str, Any]] = list(
        db.mcqs.find(query, {"question": 1, "options": 1, "answer": 1}).sort("_id", 1)
    )
    total = len(mcqs)
    if total == 0:
        return {"score": 0, "total": 0, "message": "No MCQs found for this batch."}

    # compare in the same order: answers['0'], answers['1'], ...
    correct = 0
    for idx, q in enumerate(mcqs):
        key = str(idx)
        picked = answers.get(key)
        if picked is not None and picked == q.get("answer"):
            correct += 1

    return {"score": correct, "total": total}
