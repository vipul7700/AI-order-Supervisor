from fastapi import APIRouter, HTTPException, BackgroundTasks
from database import get_db
from pydantic import BaseModel, field_validator
from agent.runtime import trigger_agent
from agent.classifier import classify_event, VALID_EVENTS
from agent.summarizer import generate_final_summary
import json
import logging

router = APIRouter()
logger = logging.getLogger(__name__)


class EventCreate(BaseModel):
    event_type: str
    payload: dict = {}

    @field_validator("event_type")
    @classmethod
    def validate_event_type(cls, v: str) -> str:
        if v not in VALID_EVENTS:
            raise ValueError(
                f"Unknown event type: '{v}'. "
                f"Valid types: {', '.join(sorted(VALID_EVENTS))}"
            )
        return v


@router.post("/runs/{run_id}/events", status_code=202)
async def inject_event(
    run_id: str, body: EventCreate, background_tasks: BackgroundTasks
):
    """
    Inject an order lifecycle event into an active run.
    
    Flow:
    1. Validate event type and run status
    2. Store the event in activity_log
    3. Classify event importance using rule-based classifier
    4. If terminal → system completes the run + generates summary
    5. If should_wake → trigger agent as background task
    6. Otherwise → store silently, agent sees it on next wake
    """
    async with get_db() as db:
        run = await db.fetchrow(
            """
            SELECT r.*, s.aggression_level FROM runs r
            JOIN supervisors s ON s.id = r.supervisor_id
            WHERE r.id = $1
        """,
            run_id,
        )

        if not run:
            raise HTTPException(404, "Run not found")
        if run["status"] in ("completed", "terminated"):
            raise HTTPException(400, f"Run is {run['status']} — cannot inject events")

        # Store the event
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, event_type, content, payload)
            VALUES ($1, 'event', $2, $3, $4::jsonb)
        """,
            run_id,
            body.event_type,
            f"Event received: {body.event_type}",
            json.dumps(body.payload),
        )

        # Classify
        classification = classify_event(body.event_type, run["aggression_level"])

        # Log classifier decision
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content, payload)
            VALUES ($1, 'classifier', $2, $3::jsonb)
        """,
            run_id,
            classification["reason"],
            json.dumps(classification),
        )

        logger.info(
            f"Event '{body.event_type}' on run {run_id}: {classification['reason']}"
        )

        # Handle terminal events — system owns this, not the agent
        if classification["is_terminal"]:
            await db.execute(
                """
                UPDATE runs SET status='completed', completed_at=NOW(), updated_at=NOW() WHERE id=$1
            """,
                run_id,
            )
            await db.execute(
                """
                INSERT INTO activity_log (run_id, type, content)
                VALUES ($1, 'system', $2)
            """,
                run_id,
                f"Run completed — terminal event '{body.event_type}' received",
            )
            background_tasks.add_task(generate_final_summary, run_id)
            return {
                "result": "terminal_event",
                "action": "run_completed_and_summarizing",
                "classification": classification,
            }

        # Wake agent if needed and not already running or paused
        if classification["should_wake"] and run["status"] not in (
            "running",
            "paused",
        ):
            await db.execute(
                """
                UPDATE runs SET status='running', updated_at=NOW() WHERE id=$1
            """,
                run_id,
            )
            background_tasks.add_task(
                trigger_agent,
                run_id,
                "event",
                {"event_type": body.event_type, "payload": body.payload},
            )
            return {
                "result": "classified",
                "classification": classification,
                "action": "agent_triggered",
            }

        return {
            "result": "classified",
            "classification": classification,
            "action": "stored_no_wake",
        }
