import asyncio
import json
import os
import logging
from datetime import datetime, timedelta, timezone
from database import get_db
from agent.context import build_agent_context
from agent.tools import BUSINESS_ACTION_TOOLS
from google import genai
from google.genai import types

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
logger = logging.getLogger(__name__)

# Safety constants
MAX_TOOL_ITERATIONS = 10
LLM_TIMEOUT_SECONDS = 90
TERMINAL_STATUSES = ("completed", "terminated")
NON_RUNNABLE_STATUSES = ("completed", "terminated", "paused")
BUSINESS_ACTIONS = frozenset({
    "message_fulfillment_team",
    "message_payments_team",
    "message_logistics_team",
    "message_customer",
    "create_internal_note",
})


async def trigger_agent(run_id: str, trigger_type: str, current_event: dict = None):
    """
    Main agent entry point.
    Called on: run start, incoming event (if classifier says wake), scheduled wake-up, resume.
    
    Safety guarantees:
    - Re-checks run status before executing (race condition guard)
    - Limits tool iterations to MAX_TOOL_ITERATIONS
    - Applies timeout to each LLM call
    - Gracefully handles errors without corrupting run state
    """
    try:
        async with get_db() as db:
            # ── Guard: re-check status before proceeding ──
            run = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
            if not run or run["status"] in NON_RUNNABLE_STATUSES:
                actual = run["status"] if run else "not_found"
                logger.info(
                    f"Run {run_id} is '{actual}', skipping agent trigger (requested: {trigger_type})"
                )
                return

            # Log wake event
            await db.execute(
                """
                INSERT INTO activity_log (run_id, type, trigger_type, content)
                VALUES ($1, 'wake', $2, $3)
            """,
                run_id,
                trigger_type,
                f"Agent woke up — trigger: {trigger_type}",
            )

            # Build context prompt
            context = await build_agent_context(run_id, trigger_type, db)

            messages = [
                types.Content(role="user", parts=[types.Part.from_text(text=context)])
            ]
            wake_minutes = 60  # default fallback

            # ── Agentic tool-use loop with iteration guard ──
            for iteration in range(MAX_TOOL_ITERATIONS):
                try:
                    response = await asyncio.wait_for(
                        client.aio.models.generate_content(
                            model=os.getenv("AGENT_MODEL", "gemini-2.5-flash"),
                            contents=messages,
                            config=types.GenerateContentConfig(
                                tools=BUSINESS_ACTION_TOOLS,
                                temperature=0.2,
                            ),
                        ),
                        timeout=LLM_TIMEOUT_SECONDS,
                    )
                except asyncio.TimeoutError:
                    logger.warning(f"Run {run_id}: LLM call timed out after {LLM_TIMEOUT_SECONDS}s (iteration {iteration})")
                    await db.execute(
                        """
                        INSERT INTO activity_log (run_id, type, content)
                        VALUES ($1, 'system', $2)
                    """,
                        run_id,
                        f"LLM call timed out after {LLM_TIMEOUT_SECONDS}s — agent will sleep and retry on next wake",
                    )
                    break

                has_tool_calls = False
                tool_results_parts = []

                if response.candidates and response.candidates[0].content:
                    assistant_parts = response.candidates[0].content.parts or []
                    # Add assistant message to history
                    messages.append(
                        types.Content(role="model", parts=assistant_parts)
                    )

                    for part in assistant_parts:
                        if part.function_call:
                            has_tool_calls = True
                            tool_name = part.function_call.name
                            tool_input = {}
                            if part.function_call.args:
                                tool_input = dict(part.function_call.args)

                            result = await _execute_tool(
                                db, run_id, tool_name, tool_input
                            )

                            tool_results_parts.append(
                                types.Part.from_function_response(
                                    name=tool_name, response={"result": result}
                                )
                            )

                            if tool_name == "set_wake_up":
                                wake_minutes = tool_input.get(
                                    "minutes_from_now", 60
                                )

                if not has_tool_calls:
                    break

                # Add tool results as user message (only if we have results)
                if tool_results_parts:
                    messages.append(
                        types.Content(role="user", parts=tool_results_parts)
                    )
            else:
                # Hit max iterations — log warning
                logger.warning(
                    f"Run {run_id}: hit max tool iterations ({MAX_TOOL_ITERATIONS})"
                )
                await db.execute(
                    """
                    INSERT INTO activity_log (run_id, type, content)
                    VALUES ($1, 'system', $2)
                """,
                    run_id,
                    f"Agent hit max iterations limit ({MAX_TOOL_ITERATIONS}) — forced to sleep",
                )

            # ── Re-check status before writing sleep state ──
            # Another event/action may have changed the status while we were running
            current = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
            if current and current["status"] in TERMINAL_STATUSES:
                logger.info(f"Run {run_id} became {current['status']} during agent execution, not overwriting to sleeping")
                return

            # Set run to sleeping
            wake_at = (
                None
                if wake_minutes == 0
                else datetime.now(timezone.utc) + timedelta(minutes=wake_minutes)
            )
            await db.execute(
                """
                UPDATE runs SET status='sleeping', wake_at=$1, updated_at=NOW() WHERE id=$2
            """,
                wake_at,
                run_id,
            )

            await db.execute(
                """
                INSERT INTO activity_log (run_id, type, content)
                VALUES ($1, 'sleep', $2)
            """,
                run_id,
                f"Agent sleeping. Next wake: {wake_at.isoformat() if wake_at else 'on next event'}",
            )

    except Exception as e:
        logger.error(f"Agent error for run {run_id}: {e}", exc_info=True)
        try:
            async with get_db() as db:
                # Only set back to sleeping if not already in a terminal state
                current = await db.fetchrow("SELECT status FROM runs WHERE id=$1", run_id)
                if current and current["status"] not in TERMINAL_STATUSES:
                    await db.execute(
                        """
                        UPDATE runs SET status='sleeping', updated_at=NOW() WHERE id=$1
                    """,
                        run_id,
                    )
                await db.execute(
                    """
                    INSERT INTO activity_log (run_id, type, content)
                    VALUES ($1, 'system', $2)
                """,
                    run_id,
                    f"Agent error: {str(e)[:500]} — run set back to sleeping",
                )
        except Exception as inner_e:
            logger.critical(
                f"Failed to log agent error for run {run_id}: {inner_e}", exc_info=True
            )


async def _execute_tool(db, run_id: str, tool_name: str, tool_input: dict) -> str:
    """Execute tool call and write result to activity_log."""

    if tool_name in BUSINESS_ACTIONS:
        content = tool_input.get("message") or tool_input.get("note", "")
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, action_type, content, payload)
            VALUES ($1, 'action', $2, $3, $4::jsonb)
        """,
            run_id,
            tool_name,
            content,
            json.dumps(tool_input),
        )
        return f"Action '{tool_name}' recorded successfully."

    elif tool_name == "set_wake_up":
        minutes = tool_input.get("minutes_from_now", 60)
        reason = tool_input.get("reason", "")
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content)
            VALUES ($1, 'sleep', $2)
        """,
            run_id,
            f"Wake-up in {minutes}min: {reason}",
        )
        return f"Wake-up scheduled in {minutes} minutes."

    elif tool_name == "update_state":
        # Count business actions taken so far
        action_count = await db.fetchval(
            "SELECT COUNT(*) FROM activity_log WHERE run_id=$1 AND type='action'",
            run_id,
        )
        state = {
            "order_status": tool_input.get("order_status"),
            "risk_level": tool_input.get("risk_level"),
            "last_reasoning": tool_input.get("reasoning_summary"),
            "next_action_hint": tool_input.get("next_action_hint", ""),
            "actions_taken_count": action_count,
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
        await db.execute(
            """
            UPDATE runs SET current_state=$1::jsonb, updated_at=NOW() WHERE id=$2
        """,
            json.dumps(state),
            run_id,
        )
        await db.execute(
            """
            INSERT INTO activity_log (run_id, type, content, payload)
            VALUES ($1, 'reasoning', $2, $3::jsonb)
        """,
            run_id,
            tool_input.get("reasoning_summary", ""),
            json.dumps(state),
        )
        return "State updated."

    return f"Unknown tool: {tool_name}"
