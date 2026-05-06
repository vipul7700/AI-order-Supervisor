import asyncio
import os
import logging
from google import genai
from database import get_db

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
logger = logging.getLogger(__name__)

LLM_TIMEOUT_SECONDS = 120


async def generate_final_summary(run_id: str):
    """
    Called when run completes or is terminated. Generates final report.
    
    Produces 4 mandatory sections:
    1. WHAT HAPPENED — narrative of the order lifecycle
    2. ACTIONS TAKEN — every action + reasoning
    3. KEY LEARNINGS — patterns and issues
    4. RECOMMENDATIONS — improvements for similar orders
    """
    try:
        async with get_db() as db:
            run = await db.fetchrow("SELECT * FROM runs WHERE id=$1", run_id)
            if not run:
                logger.error(f"Cannot generate summary — run {run_id} not found")
                return None

            activities = await db.fetch(
                """
                SELECT type, event_type, action_type, content, created_at
                FROM activity_log WHERE run_id=$1 ORDER BY created_at
            """,
                run_id,
            )

            log_text = "\n".join(
                [
                    f"[{a['created_at']}] {a['type'].upper()}"
                    f"{' | ' + a['event_type'] if a['event_type'] else ''}"
                    f"{' | ' + a['action_type'] if a['action_type'] else ''}"
                    f": {a['content'] or ''}"
                    for a in activities
                ]
            )

            prompt = f"""You supervised order {run['order_id']}.

Order context: {run['order_context'] or '{}'}

Full activity log ({len(activities)} entries):
{log_text}

Write a final summary with exactly these 4 sections:
1. WHAT HAPPENED: Brief narrative of the order lifecycle from start to finish
2. ACTIONS TAKEN: List every action you took, the target team/person, and the reason
3. KEY LEARNINGS: What patterns or issues emerged during supervision
4. RECOMMENDATIONS: What to do differently for similar orders in the future

Be specific and reference actual events and actions from the log."""

            try:
                response = await asyncio.wait_for(
                    client.aio.models.generate_content(
                        model=os.getenv("AGENT_MODEL", "gemini-2.5-flash"),
                        contents=prompt,
                    ),
                    timeout=LLM_TIMEOUT_SECONDS,
                )
                summary = response.text
            except asyncio.TimeoutError:
                logger.warning(f"Summary generation timed out for run {run_id}")
                summary = (
                    "## Summary Generation Timed Out\n\n"
                    f"The LLM did not respond within {LLM_TIMEOUT_SECONDS}s. "
                    "Please review the activity log manually."
                )

            await db.execute(
                "UPDATE runs SET final_summary=$1, updated_at=NOW() WHERE id=$2",
                summary,
                run_id,
            )
            await db.execute(
                """
                INSERT INTO activity_log (run_id, type, content)
                VALUES ($1, 'final_output', $2)
            """,
                run_id,
                summary,
            )

            logger.info(f"Final summary generated for run {run_id}")
            return summary

    except Exception as e:
        logger.error(f"Failed to generate summary for run {run_id}: {e}", exc_info=True)
        # Still try to record the failure
        try:
            async with get_db() as db:
                await db.execute(
                    """
                    INSERT INTO activity_log (run_id, type, content)
                    VALUES ($1, 'system', $2)
                """,
                    run_id,
                    f"Summary generation failed: {str(e)[:500]}",
                )
        except Exception:
            pass
        return None
