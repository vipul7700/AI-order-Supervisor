from fastapi import APIRouter, HTTPException, BackgroundTasks
from database import get_db
from pydantic import BaseModel, field_validator
from typing import Optional
from agent.runtime import trigger_agent
from agent.summarizer import generate_final_summary
import json
import uuid as uuid_lib
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

# ── Helpers ──

def validate_uuid(value: str, name: str = "id") -> str:
    """Validate and normalize a UUID string."""
    try:
        uuid_lib.UUID(value)
        return value
    except (ValueError, AttributeError):
        raise HTTPException(400, f"Invalid UUID for {name}: {value}")


# ── Models ──

class RunCreate(BaseModel):
    supervisor_id: str
    order_id: str
    order_context: dict = {}

    @field_validator("order_id")
    @classmethod
    def validate_order_id(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("order_id cannot be empty")
        return v.strip()


class InstructionCreate(BaseModel):
    instruction: str

    @field_validator("instruction")
    @classmethod
    def validate_instruction(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("instruction cannot be empty")
        if len(v) > 2000:
            raise ValueError("instruction must be under 2000 characters")
        return v.strip()


# ── Endpoints ──

@router.post("/runs", status_code=201)
async def create_run(body: RunCreate, background_tasks: BackgroundTasks):
    """Create a new order supervision run and trigger the agent."""
    validate_uuid(body.supervisor_id, "supervisor_id")

    async with get_db() as db:
        # Verify supervisor exists
        supervisor = await db.fetchrow(
            "SELECT id, name FROM supervisors WHERE id=$1", body.supervisor_id
        )
        if not supervisor:
            raise HTTPException(404, f"Supervisor not found: {body.supervisor_id}")

        run_id = str(uuid_lib.uuid4())
        await db.execute(
            """
            INSERT INTO runs (id, supervisor_id, order_id, order_context, status, started_at)
            VALUES ($1, $2, $3, $4::jsonb, 'running', NOW())
        """,
            run_id,
            body.supervisor_id,
            body.order_id,
            json.dumps(body.order_context),
        )

        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'system', $2)
        """,
            run_id,
            f"Run started with supervisor '{supervisor['name']}'",
        )

    logger.info(f"Created run {run_id} for order {body.order_id}")
    background_tasks.add_task(trigger_agent, run_id, "start")
    return {"run_id": run_id, "status": "running"}


@router.get("/runs")
async def list_runs(status: Optional[str] = None):
    """List all runs, optionally filtered by status."""
    valid_statuses = {"pending", "running", "sleeping", "paused", "completed", "terminated"}
    if status and status not in valid_statuses:
        raise HTTPException(400, f"Invalid status filter: {status}. Valid: {', '.join(sorted(valid_statuses))}")

    async with get_db() as db:
        if status:
            rows = await db.fetch(
                "SELECT * FROM runs WHERE status=$1 ORDER BY created_at DESC",
                status,
            )
        else:
            rows = await db.fetch("SELECT * FROM runs ORDER BY created_at DESC")
        return [dict(r) for r in rows]


@router.get("/runs/{run_id}")
async def get_run(run_id: str):
    """Get run details with full activity log."""
    validate_uuid(run_id, "run_id")

    async with get_db() as db:
        run = await db.fetchrow("SELECT * FROM runs WHERE id=$1", run_id)
        if not run:
            raise HTTPException(404, "Run not found")
        activities = await db.fetch(
            """
            SELECT * FROM activity_log WHERE run_id=$1 ORDER BY created_at DESC
        """,
            run_id,
        )
        return {"run": dict(run), "activities": [dict(a) for a in activities]}


@router.post("/runs/{run_id}/instructions")
async def add_instruction(run_id: str, body: InstructionCreate):
    """Add a run-specific instruction to an active run."""
    validate_uuid(run_id, "run_id")

    async with get_db() as db:
        run = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
        if not run:
            raise HTTPException(404, "Run not found")
        if run["status"] in ("completed", "terminated"):
            raise HTTPException(400, f"Run is {run['status']} — cannot add instructions")

        await db.execute(
            """
            UPDATE runs
            SET extra_instructions = array_append(extra_instructions, $1), updated_at=NOW()
            WHERE id=$2
        """,
            body.instruction,
            run_id,
        )
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'instruction', $2)
        """,
            run_id,
            body.instruction,
        )
        logger.info(f"Instruction added to run {run_id}")
        return {"status": "instruction added"}


@router.post("/runs/{run_id}/pause")
async def pause_run(run_id: str):
    """Pause an active run — agent will not wake on events or schedule."""
    validate_uuid(run_id, "run_id")

    async with get_db() as db:
        run = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
        if not run:
            raise HTTPException(404, "Run not found")
        if run["status"] in ("completed", "terminated"):
            raise HTTPException(400, f"Cannot pause — run is {run['status']}")
        if run["status"] == "paused":
            raise HTTPException(400, "Run is already paused")

        await db.execute(
            """
            UPDATE runs SET status='paused', updated_at=NOW() WHERE id=$1
        """,
            run_id,
        )
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'system', 'Run paused by user')
        """,
            run_id,
        )
        logger.info(f"Run {run_id} paused")
        return {"status": "paused"}


@router.post("/runs/{run_id}/resume")
async def resume_run(run_id: str, background_tasks: BackgroundTasks):
    """Resume a paused run — triggers agent immediately."""
    validate_uuid(run_id, "run_id")

    async with get_db() as db:
        run = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
        if not run:
            raise HTTPException(404, "Run not found")
        if run["status"] != "paused":
            raise HTTPException(400, f"Cannot resume — run is {run['status']}, not paused")

        await db.execute(
            """
            UPDATE runs SET status='running', updated_at=NOW() WHERE id=$1
        """,
            run_id,
        )
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'system', 'Run resumed by user')
        """,
            run_id,
        )
    logger.info(f"Run {run_id} resumed")
    background_tasks.add_task(trigger_agent, run_id, "resume")
    return {"status": "resumed"}


@router.post("/runs/{run_id}/terminate")
async def terminate_run(run_id: str, background_tasks: BackgroundTasks):
    """Terminate a run — generates final summary."""
    validate_uuid(run_id, "run_id")

    async with get_db() as db:
        run = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
        if not run:
            raise HTTPException(404, "Run not found")
        if run["status"] in ("completed", "terminated"):
            raise HTTPException(400, f"Run is already {run['status']}")

        await db.execute(
            """
            UPDATE runs SET status='terminated', completed_at=NOW(), updated_at=NOW() WHERE id=$1
        """,
            run_id,
        )
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'system', 'Run manually terminated by user')
        """,
            run_id,
        )
    logger.info(f"Run {run_id} terminated")
    background_tasks.add_task(generate_final_summary, run_id)
    return {"status": "terminated"}


@router.post("/runs/{run_id}/interrupt")
async def interrupt_run(run_id: str, background_tasks: BackgroundTasks):
    """
    Interrupt a run — forces immediate agent wake-up regardless of sleep schedule.
    Unlike resume, this works on sleeping runs (not just paused ones).
    """
    validate_uuid(run_id, "run_id")

    async with get_db() as db:
        run = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
        if not run:
            raise HTTPException(404, "Run not found")
        if run["status"] in ("completed", "terminated"):
            raise HTTPException(400, f"Cannot interrupt — run is {run['status']}")
        if run["status"] == "running":
            return {"status": "already_running", "message": "Agent is already awake"}

        await db.execute(
            """
            UPDATE runs SET status='running', wake_at=NULL, updated_at=NOW() WHERE id=$1
        """,
            run_id,
        )
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'system', 'Run interrupted by user — forcing immediate agent wake-up')
        """,
            run_id,
        )
    logger.info(f"Run {run_id} interrupted — forcing agent wake")
    background_tasks.add_task(trigger_agent, run_id, "interrupt")
    return {"status": "interrupted", "message": "Agent will wake immediately"}
