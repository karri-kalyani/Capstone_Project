from fastapi import APIRouter, HTTPException
from typing import List, Optional
from datetime import datetime, timedelta

from database import db
from models.result_model import Result

router = APIRouter(prefix="/results", tags=["Results"])


def _to_result_dict(doc) -> dict:
    """Normalize MongoDB document into a JSON-serialisable dict."""
    if not doc:
        return {}

    created_at = doc.get("created_at")
    if isinstance(created_at, datetime):
        created_str = created_at.isoformat()
    else:
        created_str = None

    return {
        "id": str(doc.get("_id")),
        "user": doc.get("user"),
        "score": doc.get("score"),
        "total": doc.get("total"),
        "batch_id": doc.get("batch_id"),
        "created_at": created_str,
    }


def _parse_date(date_str: str) -> datetime:
    """
    Parse incoming date strings from query params.

    Accepts:
      - 'YYYY-MM-DD'  (date only)
      - full ISO strings like '2025-11-13T10:30:00'
    """
    try:
        return datetime.fromisoformat(date_str)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid date format: {date_str}. Use 'YYYY-MM-DD' or ISO datetime.",
        ) from exc


@router.post("/", summary="Save a single quiz result for a user")
def save_result(result: Result):
    """Store the latest quiz result for the given user.

    This does NOT affect any existing quiz/MCQ behaviour.
    It simply writes an extra document into the `results` collection.
    """
    payload = result.model_dump() if hasattr(result, "model_dump") else result.dict()
    payload.setdefault("created_at", datetime.utcnow())

    try:
        db.results.insert_one(payload)
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to save result: {exc}"
        ) from exc

    return {"status": "ok"}


@router.get("/{user}", summary="Get recent result history for a user")
def get_history(
    user: str,
    limit: int = 10,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    period: Optional[str] = None,
):
    """
    Return recent quiz attempts for the given user.

    Supports three ways of filtering:
      1) period=today|week|month  (for UI: Today, This week, This month)
      2) start_date / end_date    (manual range, from previous step)
      3) no dates -> old behaviour, just recent attempts.

    Examples:
      /results/user-123?limit=10
      /results/user-123?period=today
      /results/user-123?period=week
      /results/user-123?period=month
      /results/user-123?start_date=2025-11-10&end_date=2025-11-13
    """
    criteria: dict = {"user": user}
    date_filter: Optional[dict] = None

    # 1) High-level period filter (Today / This week / This month)
    if period:
        now = datetime.utcnow()
        today_start = datetime(year=now.year, month=now.month, day=now.day)

        period_lower = period.lower()
        if period_lower == "today":
            start_dt = today_start
            end_dt = today_start + timedelta(days=1)

        elif period_lower == "week":
            # Week starting Monday
            weekday = today_start.weekday()  # 0 = Monday
            start_dt = today_start - timedelta(days=weekday)
            end_dt = start_dt + timedelta(days=7)

        elif period_lower == "month":
            start_dt = datetime(year=now.year, month=now.month, day=1)
            if now.month == 12:
                next_month = datetime(year=now.year + 1, month=1, day=1)
            else:
                next_month = datetime(year=now.year, month=now.month + 1, day=1)
            end_dt = next_month

        else:
            raise HTTPException(
                status_code=400,
                detail="Invalid period value. Use 'today', 'week', or 'month'.",
            )

        date_filter = {"$gte": start_dt, "$lt": end_dt}

    # 2) Manual start_date / end_date (kept for compatibility)
    elif start_date or end_date:
        date_filter = {}

        if start_date:
            start_dt = _parse_date(start_date)
            date_filter["$gte"] = start_dt

        if end_date:
            end_dt = _parse_date(end_date)

            # If only date ("YYYY-MM-DD") -> treat as whole day inclusive
            if len(end_date) <= 10:
                end_dt = end_dt + timedelta(days=1)
                date_filter["$lt"] = end_dt
            else:
                date_filter["$lte"] = end_dt

    if date_filter:
        criteria["created_at"] = date_filter

    try:
        cursor = (
            db.results.find(criteria)
            .sort("created_at", -1)
            .limit(max(limit, 1))
        )
        docs: List[dict] = list(cursor)
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch history: {exc}"
        ) from exc

    return [_to_result_dict(d) for d in docs]



