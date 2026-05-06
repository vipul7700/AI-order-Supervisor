from fastapi import APIRouter, HTTPException
from database import get_db
from pydantic import BaseModel, field_validator
from typing import List
import json
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

VALID_ACTIONS = {
    "message_fulfillment_team",
    "message_payments_team",
    "message_logistics_team",
    "message_customer",
    "create_internal_note",
}

VALID_AGGRESSION_LEVELS = {"low", "medium", "high"}


class SupervisorCreate(BaseModel):
    name: str
    base_instruction: str
    available_actions: List[str] = [
        "message_fulfillment_team",
        "message_payments_team",
        "message_logistics_team",
        "message_customer",
        "create_internal_note",
    ]
    default_wake_interval_minutes: int = 60
    max_age_hours: int = 168
    model_config_data: dict = {}
    aggression_level: str = "medium"

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name cannot be empty")
        if len(v) > 200:
            raise ValueError("name must be under 200 characters")
        return v

    @field_validator("base_instruction")
    @classmethod
    def validate_instruction(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("base_instruction cannot be empty")
        return v

    @field_validator("aggression_level")
    @classmethod
    def validate_aggression(cls, v: str) -> str:
        if v not in VALID_AGGRESSION_LEVELS:
            raise ValueError(
                f"aggression_level must be one of: {', '.join(sorted(VALID_AGGRESSION_LEVELS))}"
            )
        return v

    @field_validator("available_actions")
    @classmethod
    def validate_actions(cls, v: List[str]) -> List[str]:
        invalid = set(v) - VALID_ACTIONS
        if invalid:
            raise ValueError(
                f"Invalid actions: {', '.join(invalid)}. "
                f"Valid: {', '.join(sorted(VALID_ACTIONS))}"
            )
        return v

    @field_validator("default_wake_interval_minutes")
    @classmethod
    def validate_wake_interval(cls, v: int) -> int:
        if v < 1 or v > 1440:
            raise ValueError("default_wake_interval_minutes must be between 1 and 1440")
        return v

    @field_validator("max_age_hours")
    @classmethod
    def validate_max_age(cls, v: int) -> int:
        if v < 1 or v > 8760:  # 1 year
            raise ValueError("max_age_hours must be between 1 and 8760")
        return v


@router.get("/supervisors")
async def list_supervisors():
    """List all supervisor templates."""
    async with get_db() as db:
        rows = await db.fetch("SELECT * FROM supervisors ORDER BY created_at DESC")
        return [dict(r) for r in rows]


@router.post("/supervisors", status_code=201)
async def create_supervisor(body: SupervisorCreate):
    """Create a new supervisor template."""
    async with get_db() as db:
        row = await db.fetchrow(
            """
            INSERT INTO supervisors
              (name, base_instruction, available_actions, default_wake_interval_minutes,
               max_age_hours, model_config, aggression_level)
            VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)
            RETURNING *
        """,
            body.name,
            body.base_instruction,
            body.available_actions,
            body.default_wake_interval_minutes,
            body.max_age_hours,
            json.dumps(body.model_config_data),
            body.aggression_level,
        )
        logger.info(f"Created supervisor '{body.name}' ({row['id']})")
        return dict(row)


@router.get("/supervisors/{supervisor_id}")
async def get_supervisor(supervisor_id: str):
    """Get a single supervisor template by ID."""
    async with get_db() as db:
        row = await db.fetchrow(
            "SELECT * FROM supervisors WHERE id=$1", supervisor_id
        )
        if not row:
            raise HTTPException(404, "Supervisor not found")
        return dict(row)


@router.delete("/supervisors/{supervisor_id}", status_code=204)
async def delete_supervisor(supervisor_id: str):
    """Delete a supervisor template by ID."""
    async with get_db() as db:
        res = await db.execute("DELETE FROM supervisors WHERE id=$1", supervisor_id)
        if res == "DELETE 0":
            raise HTTPException(404, "Supervisor not found")
