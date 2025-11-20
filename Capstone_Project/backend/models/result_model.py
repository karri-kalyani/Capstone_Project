from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
 
 
class Result(BaseModel):
    """Represents a single quiz attempt for a given user.
 
    Existing fields (user, score, total) are kept so nothing breaks.
    New optional fields (batch_id, created_at) are added for history.
    """
 
    user: str
    score: int
    total: int
    batch_id: Optional[str] = None
    created_at: Optional[datetime] = Field(default_factory=datetime.utcnow)