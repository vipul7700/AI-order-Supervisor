# Design Decisions

This document records key design decisions, the alternatives considered, and the rationale for each choice.

---

## DD-1: Orchestration — APScheduler + PostgreSQL State Machine

### Context
We need a mechanism to schedule agent wake-ups and manage long-running run lifecycles that survive process restarts.

### Options Considered
1. **Celery + Redis**: Industry standard for task queues. Adds Redis dependency, Celery worker management, and message broker complexity.
2. **APScheduler (in-process) + PostgreSQL**: Lightweight scheduler running inside the FastAPI process, with PostgreSQL as the durable state store.
3. **Temporal.io / Prefect**: Full workflow orchestration platforms. Production-grade but massive dependency for a POC.

### Decision
**APScheduler + PostgreSQL**

### Rationale
- **Simplicity**: No external broker needed. Scheduler runs in the same process as the API.
- **Durability**: State machine lives in PostgreSQL, not in scheduler memory. Process restart = scheduler restarts, polls DB, picks up where it left off.
- **Sufficient for POC**: The 60-second poll interval is fast enough for a demo. Real production would upgrade to Redis-backed APScheduler or Celery.
- **Exit strategy clear**: Upgrading to Celery later means only changing the `scheduler.py` and `trigger_agent` call sites — the state machine and agent runtime are untouched.

---

## DD-2: Rule-Based Classifier vs. LLM Classifier

### Context
When an event arrives, we need to decide whether it's important enough to wake the agent.

### Options Considered
1. **LLM classifier**: Send event details to the LLM and ask "should the agent wake up?"
2. **Rule-based classifier**: Deterministic rules mapping event types to importance levels, parameterized by aggression level.

### Decision
**Rule-based classifier**

### Rationale
- **Speed**: Rule-based classification is <1ms vs. 1-3 seconds for an LLM call.
- **Cost**: Zero API calls vs. one per event.
- **Determinism**: Same event + same aggression level = same decision. No stochastic behavior.
- **Sufficient for known events**: We have a fixed set of 9 event types. Rules handle them perfectly.
- **Unknown event escalation**: The classifier correctly wakes the agent for unknown event types on medium/high aggression, providing a safe fallback.

---

## DD-3: Context Reconstruction vs. Conversation History

### Context
The agent sleeps between wake-ups. We need to give it context about what happened.

### Options Considered
1. **Persistent conversation history**: Store full message history and replay it on each wake-up.
2. **Context reconstruction**: Rebuild a fresh prompt from activity_log + current state on each wake-up.

### Decision
**Context reconstruction**

### Rationale
- **Token efficiency**: A multi-day order could accumulate thousands of turns. Replaying them all would be extremely expensive and eventually exceed context windows.
- **Freshness**: Each wake-up gets a clean, current view of the situation — latest state, last N activities, current instructions.
- **Simplicity**: No need to manage conversation history serialization/deserialization.
- **Tunable**: `MAX_CONTEXT_ACTIVITIES` (default: 50) controls how much history the agent sees. This can be adjusted without changing the architecture.

---

## DD-4: System-Owned Terminal Events

### Context
When a terminal event like `delivered` arrives, should the agent decide to complete the run, or should the system?

### Decision
**System-owned completion**

### Rationale
- **Reliability**: The system always completes the run on terminal events. An LLM might hallucinate, call the wrong tool, or take too long.
- **Separation of concerns**: The agent decides *how to act* during the order lifecycle. The system decides *when the lifecycle ends*.
- **Speed**: No LLM call needed for terminal events. The run completes immediately.

---

## DD-5: Single `activity_log` Table for All Activity Types

### Context
Events, actions, reasoning, classifier decisions, system messages — where do they go?

### Decision
**Single `activity_log` table** with a `type` column to discriminate.

### Rationale
- **Single source of truth**: All activity for a run is in one place, chronologically ordered.
- **Simple queries**: "Show me everything that happened" is one query.
- **Context building**: The agent's context prompt is built from this single table.
- **Flexible**: Adding new activity types requires no schema changes — just add a new `type` value.

---

## DD-6: JSONB for `current_state`

### Context
The agent maintains state across wake-ups (order_status, risk_level, reasoning, etc.). Where does this live?

### Decision
**JSONB column on `runs` table**

### Rationale
- **Flexible schema**: The state shape can evolve without migrations.
- **Atomic updates**: One UPDATE sets the entire state, no partial update issues.
- **Queryable**: PostgreSQL JSONB is indexable and queryable if needed.
- **Self-contained**: The run row contains everything needed to reconstruct the agent's context.

---

## DD-7: Frontend Polling (3s) vs. WebSockets

### Context
The run detail page needs near-real-time updates of activity log and state.

### Decision
**Polling every 3 seconds**

### Rationale
- **Simplicity**: No WebSocket server, no connection management, no reconnection logic.
- **Sufficient latency**: 3 seconds is fast enough for a monitoring dashboard.
- **Resilient**: If a request fails, the next poll automatically retries.
- **Exit strategy**: Adding WebSockets later is an optimization, not a structural change.

---

## DD-8: Interrupt Endpoint

### Context
The assignment mentions the ability to interrupt a running agent. We need to define what this means.

### Decision
**`POST /runs/{run_id}/interrupt`** — forces an immediate agent wake-up, bypassing the scheduled `wake_at`.

### Rationale
- **User control**: If an operator sees something urgent, they shouldn't have to wait for the next scheduled wake-up.
- **Non-destructive**: Unlike terminate, interrupt just forces the agent to re-evaluate. The run continues normally afterward.
- **Clear semantics**: Resume = un-pause. Interrupt = force wake from sleeping. These are different operations.
