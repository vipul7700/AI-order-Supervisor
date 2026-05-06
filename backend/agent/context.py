import json
import os


MAX_CONTEXT_ACTIVITIES = int(os.getenv("MAX_CONTEXT_ACTIVITIES", "50"))


async def build_agent_context(run_id: str, trigger_type: str, db) -> str:
    """
    Build the full context prompt for the agent on each wake-up cycle.
    
    This is the agent's "memory" — everything it needs to make decisions:
    - Its role and instructions (from supervisor config)
    - Order information (static context)
    - Current state (from last update_state call)
    - Wake-up trigger (why it woke up)
    - Extra run-specific instructions
    - Recent activity log (last N entries, chronological)
    """
    run = await db.fetchrow("SELECT * FROM runs WHERE id=$1", run_id)
    supervisor = await db.fetchrow(
        "SELECT * FROM supervisors WHERE id=$1", run["supervisor_id"]
    )

    # Fetch recent activities (most recent first from DB, then reverse for chronological display)
    activities = await db.fetch(
        """
        SELECT type, event_type, action_type, content, payload, trigger_type, created_at
        FROM activity_log
        WHERE run_id = $1
        ORDER BY created_at DESC
        LIMIT $2
    """,
        run_id,
        MAX_CONTEXT_ACTIVITIES,
    )

    activities_text = "\n".join(
        [
            f"[{a['created_at'].strftime('%Y-%m-%d %H:%M:%S')}] "
            f"{a['type'].upper()}"
            f"{' | ' + a['event_type'] if a['event_type'] else ''}"
            f"{' | ' + a['action_type'] if a['action_type'] else ''}"
            f"{' (via ' + a['trigger_type'] + ')' if a['trigger_type'] else ''}"
            f": {a['content'] or ''}"
            for a in reversed(activities)
        ]
    )

    extra = "\n".join(
        [f"- {inst}" for inst in (run["extra_instructions"] or [])]
    )
    state = json.dumps(run["current_state"] or {}, indent=2)
    order_context = json.dumps(run["order_context"] or {}, indent=2)

    # Count actions taken for context
    action_count = await db.fetchval(
        "SELECT COUNT(*) FROM activity_log WHERE run_id=$1 AND type='action'",
        run_id,
    )

    aggression = supervisor["aggression_level"]
    if aggression == "high":
        aggression_desc = "HIGH — Wake on ALL events. Act urgently. Escalate immediately."
    elif aggression == "low":
        aggression_desc = "LOW — Wake only on critical events. Be conservative."
    else:
        aggression_desc = "MEDIUM — Use judgment on borderline events. Balance urgency with restraint."

    trigger_descriptions = {
        "start": "🟢 INITIAL START — This is the first wake-up for this order. Set up your monitoring plan.",
        "event": "📦 EVENT RECEIVED — A new order event has arrived. Check the latest activity log entries.",
        "scheduled": "⏰ SCHEDULED WAKE-UP — Your timer went off. Review the situation and check for any changes.",
        "resume": "▶️ RESUMED — User resumed this run from paused state. Catch up on any missed events.",
        "interrupt": "🔔 INTERRUPTED — User forced an immediate wake-up. Something may need urgent attention.",
    }
    trigger_desc = trigger_descriptions.get(trigger_type, f"Unknown trigger: {trigger_type}")

    return f"""# ORDER SUPERVISOR CONTEXT

## Your Role
{supervisor['base_instruction']}

## Aggression Level
{aggression_desc}

## Order Information
- Order ID: {run['order_id']}
- Order Context:
{order_context}

## Current Run State
{state}

## Wake-Up Trigger
{trigger_desc}

## Actions Taken So Far
{action_count} action(s) recorded in this run.

## Extra Instructions for This Run
{extra or 'None'}

## Activity Log (oldest → newest, last {MAX_CONTEXT_ACTIVITIES} entries)
{activities_text or 'No activity yet.'}

## Rules — You MUST Follow These
1. Review the full situation above carefully before deciding.
2. If business actions are needed, call the relevant tools (message_fulfillment_team, message_payments_team, message_logistics_team, message_customer, create_internal_note).
3. You MUST call update_state with your reasoning summary at the end of every cycle.
4. You MUST call set_wake_up to schedule your next check-in at the end of every cycle.
5. You CANNOT end this run — the system does that on terminal events (e.g. 'delivered') or manual termination.
6. Be specific in your actions — reference the order ID, event details, and your reasoning.
7. If nothing needs attention, set a reasonable wake-up interval and sleep.
"""
