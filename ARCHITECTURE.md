# Architecture Note

## High-Level Design

The Order Supervisor is a **long-running AI agent system** where each order gets a dedicated supervisor that persists across multiple wake/sleep cycles. The system is event-driven with three trigger types: start, event, and scheduled wake-up.

### Core Pattern: State Machine + Scheduled Wake-ups

```
                    ┌──────────┐
                    │  START   │
                    └────┬─────┘
                         │ POST /api/runs
                         ▼
                    ┌──────────┐
              ┌─────│ RUNNING  │◄────────────────┐
              │     └────┬─────┘                 │
              │          │ Agent finishes         │ Event/Timer/Resume/Interrupt
              │          ▼                        │
              │     ┌──────────┐                 │
              │     │ SLEEPING │─────────────────┘
              │     └────┬─────┘
              │          │ User pauses
              │          ▼
              │     ┌──────────┐
              │     │  PAUSED  │───► (resume) → RUNNING
              │     └──────────┘
              │
              │ Terminal event (delivered) OR user terminate
              ▼
         ┌──────────────┐
         │  COMPLETED/  │
         │  TERMINATED  │
         └──────────────┘
```

The key insight is that **the state machine lives in PostgreSQL, not in memory**. This means:
- The system survives process restarts
- Multiple backend instances could theoretically coordinate (not implemented, but the design allows it)
- Every state transition is atomic and auditable

### Component Responsibilities

| Component | Responsibility | Design Choice |
|-----------|---------------|---------------|
| **FastAPI + Routers** | API surface, request validation | Chosen for async support and Pydantic integration |
| **APScheduler** | Periodic wake-up checks (60s) | In-process scheduler sufficient for POC; Redis-backed for production |
| **Agent Runtime** | LLM tool-use loop | Iterative tool calling with safety guards |
| **Classifier** | Event importance scoring | Rule-based (not LLM) for speed and determinism |
| **Summarizer** | End-of-run report generation | LLM-powered for narrative quality |
| **PostgreSQL** | Source of truth for all state | JSONB for flexible state, activity_log for audit trail |

### Why Not [Alternative]?

| Alternative | Why We Didn't Use It | 
|-------------|---------------------|
| Celery + Redis | Overengineered for single-order POC. APScheduler is simpler and sufficient. |
| LLM-based classifier | Too slow (1-2s per classification) and expensive. Rule-based is deterministic and free. |
| In-memory state | Doesn't survive restarts. PostgreSQL gives durability and queryability. |
| WebSockets for UI updates | Polling at 3s is simpler and sufficient for a monitoring dashboard. |
| Multi-turn conversation history | Token-expensive. Instead, we rebuild context from activity_log each wake-up. |

### Data Flow: Event Injection

```
Client                  API                  Classifier          Agent
  │                      │                      │                  │
  │ POST /runs/{id}/events                      │                  │
  │─────────────────────▶│                      │                  │
  │                      │ classify_event()     │                  │
  │                      │─────────────────────▶│                  │
  │                      │◄─────────────────────│                  │
  │                      │ {should_wake, is_terminal}              │
  │                      │                      │                  │
  │                      │ if terminal:         │                  │
  │                      │   complete run       │                  │
  │                      │   generate_summary() ──────────────────▶│
  │                      │                      │                  │
  │                      │ if should_wake:      │                  │
  │                      │   trigger_agent()    │                  │
  │                      │─────────────────────────────────────────▶│
  │                      │                      │                  │
  │◄─────────────────────│                      │                  │
  │  202 Accepted        │                      │                  │
```

### Agent Safety Guarantees

1. **Race condition protection**: Status is re-checked before executing the agent loop AND after completing it, preventing state corruption from concurrent operations.

2. **Bounded execution**: Tool loop is hard-capped at 10 iterations. Each LLM call has a 90-second timeout.

3. **Terminal state protection**: Once a run is `completed` or `terminated`, no operation can change its status back.

4. **Graceful degradation**: If the agent errors, it logs the failure to `activity_log` and sets the run back to `sleeping` — never losing state.

5. **System-owned termination**: Terminal events (e.g., `delivered`) are handled by the system, not the agent. The agent cannot decide when an order is "done" — it's told.
