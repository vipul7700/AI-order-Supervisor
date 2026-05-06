from apscheduler.schedulers.asyncio import AsyncIOScheduler
from database import get_db
import logging

scheduler = AsyncIOScheduler()
logger = logging.getLogger(__name__)


async def check_sleeping_runs():
    """Every 60s: wake sleeping runs whose wake_at has passed."""
    from agent.runtime import trigger_agent

    try:
        async with get_db() as db:
            runs = await db.fetch(
                """
                SELECT id FROM runs
                WHERE status = 'sleeping'
                AND wake_at IS NOT NULL
                AND wake_at <= NOW()
            """
            )
            for run in runs:
                run_id = str(run["id"])
                await db.execute(
                    "UPDATE runs SET status='running', updated_at=NOW() WHERE id=$1",
                    run["id"],
                )
                # Process sequentially to avoid overwhelming the LLM with concurrent runs
                try:
                    await trigger_agent(run_id, trigger_type="scheduled")
                except Exception as e:
                    logger.error(f"Scheduler: agent trigger failed for run {run_id}: {e}")

            if runs:
                logger.info(f"Scheduler: woke {len(runs)} sleeping run(s).")
    except Exception as e:
        logger.error(f"Scheduler wake check error: {e}", exc_info=True)


async def check_max_age_runs():
    """Every hour: complete runs that exceed max_age_hours."""
    from agent.summarizer import generate_final_summary

    try:
        async with get_db() as db:
            expired = await db.fetch(
                """
                SELECT r.id FROM runs r
                JOIN supervisors s ON s.id = r.supervisor_id
                WHERE r.status NOT IN ('completed', 'terminated')
                AND r.started_at IS NOT NULL
                AND r.started_at + (s.max_age_hours * INTERVAL '1 hour') < NOW()
            """
            )
            for run in expired:
                run_id = str(run["id"])
                await db.execute(
                    """
                    UPDATE runs SET status='completed', completed_at=NOW(), updated_at=NOW() WHERE id=$1
                """,
                    run["id"],
                )
                await db.execute(
                    """
                    INSERT INTO activity_log (run_id, type, content)
                    VALUES ($1, 'system', $2)
                """,
                    run_id,
                    "Run completed — max age exceeded",
                )
                try:
                    await generate_final_summary(run_id)
                except Exception as e:
                    logger.error(f"Scheduler: summary generation failed for expired run {run_id}: {e}")

            if expired:
                logger.info(f"Scheduler: expired {len(expired)} run(s) past max age.")
    except Exception as e:
        logger.error(f"Scheduler max age check error: {e}", exc_info=True)


def start_scheduler():
    scheduler.add_job(check_sleeping_runs, "interval", seconds=60, id="wake_check")
    scheduler.add_job(check_max_age_runs, "interval", hours=1, id="max_age_check")
    scheduler.start()
    logger.info("Scheduler started — wake check every 60s, max age check every 1h.")


def stop_scheduler():
    scheduler.shutdown()
    logger.info("Scheduler stopped.")
