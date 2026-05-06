# Order Supervisor — AI-Powered Order Lifecycle Management

An AI supervisor POC where each e-commerce order gets a dedicated long-running agent that monitors, reasons, and acts autonomously throughout the order lifecycle.

## Architecture Overview

```
┌─────────────────────┐     ┌─────────────────────────────────────┐
│  Next.js Frontend   │────▶│       FastAPI Backend               │
│  (Port 3000)        │     │  ┌─────────────┐ ┌──────────────┐  │
│                     │     │  │ API Routers  │ │  APScheduler │  │
│  • Dashboard        │     │  │ supervisors  │ │  wake_check  │  │
│  • Supervisor CRUD  │     │  │ runs         │ │  max_age     │  │
│  • Run Monitor      │     │  │ events       │ └──────┬───────┘  │
│  • Event Injector   │     │  └──────┬───────┘        │          │
│  • Instructions     │     │         │                │          │
│  • Run Controls     │     │  ┌──────▼────────────────▼───────┐  │
└─────────────────────┘     │  │       Agent Runtime            │  │
                            │  │  ┌──────────┐ ┌────────────┐  │  │
                            │  │  │Classifier│ │ Context    │  │  │
                            │  │  │(rule)    │ │ Builder    │  │  │
                            │  │  └──────────┘ └────────────┘  │  │
                            │  │  ┌──────────┐ ┌────────────┐  │  │
                            │  │  │Tool Loop │ │ Summarizer │  │  │
                            │  │  │(Gemini)  │ │ (Gemini)   │  │  │
                            │  │  └──────────┘ └────────────┘  │  │
                            │  └───────────────┬───────────────┘  │
                            └──────────────────┼──────────────────┘
                                               │
                            ┌──────────────────▼──────────────────┐
                            │     PostgreSQL (Supabase)           │
                            │  • supervisors (templates)          │
                            │  • runs (state machine)             │
                            │  • activity_log (unified log)       │
                            └─────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Python 3.11+
- Node.js 20+
- PostgreSQL (or Supabase account)
- Google Gemini API key

### 1. Database Setup

Run the schema in your PostgreSQL/Supabase SQL Editor:

```bash
# If using local PostgreSQL:
psql -U postgres -d your_db -f backend/schema.sql

# If using Supabase: paste backend/schema.sql into the SQL Editor
```

### 2. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# or: venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL and GEMINI_API_KEY

# Start the server
uvicorn main:app --reload --port 8000
```

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Configure environment
echo 'NEXT_PUBLIC_API_URL=http://localhost:8000' > .env.local

# Start the dev server
npm run dev
```

### 4. Open the Application

Navigate to [http://localhost:3000](http://localhost:3000)

## How It Works

### Agent Lifecycle

1. **Create Run** → Agent triggers on `start` → reasons → takes actions → calls `set_wake_up` → sleeps
2. **Event Arrives** → Classifier decides importance → if important, agent wakes → reasons → acts → sleeps
3. **Timer Fires** → APScheduler polls sleeping runs → wakes expired ones → agent runs
4. **Terminal Event** → System (not agent) completes the run → generates final summary

### Three Triggers

| Trigger | Source | Example |
|---------|--------|---------|
| `start` | Run creation | Agent initializes, sets up monitoring plan |
| `event` | Event injection API | `payment_failed` → agent escalates to payments team |
| `scheduled` | APScheduler (60s poll) | Periodic check-in, proactive follow-up |
| `resume` | User resumes paused run | Agent catches up on missed events |
| `interrupt` | User forces immediate wake | Urgent manual intervention |

### Status State Machine

```
pending → running → sleeping → running → sleeping → ... → completed
                  ↕                                        ↑
               paused                              (terminal event)
                  ↓
            terminated
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/supervisors | List all supervisor templates |
| POST | /api/supervisors | Create supervisor template |
| GET | /api/supervisors/{id} | Get single supervisor |
| POST | /api/runs | Create run + trigger agent |
| GET | /api/runs | List all runs (filter: ?status=) |
| GET | /api/runs/{run_id} | Get run + activities |
| POST | /api/runs/{run_id}/events | Inject event into run |
| POST | /api/runs/{run_id}/instructions | Add extra instruction |
| POST | /api/runs/{run_id}/pause | Pause run |
| POST | /api/runs/{run_id}/resume | Resume paused run |
| POST | /api/runs/{run_id}/interrupt | Force immediate wake-up |
| POST | /api/runs/{run_id}/terminate | Terminate run |
| GET | /health | Health check (DB connectivity) |

## Agent Actions

| Action | Description |
|--------|-------------|
| `message_fulfillment_team` | Send message to fulfillment team |
| `message_payments_team` | Send message to payments team |
| `message_logistics_team` | Send message to logistics team |
| `message_customer` | Send message to customer |
| `create_internal_note` | Create internal note |
| `update_state` | Update order status, risk level, reasoning |
| `set_wake_up` | Schedule next wake-up time |

## Event Types

| Event | Importance | Terminal |
|-------|-----------|----------|
| `order_created` | HIGH | No |
| `payment_confirmed` | HIGH | No |
| `payment_failed` | HIGH | No |
| `shipment_created` | HIGH | No |
| `shipment_delayed` | HIGH | No |
| `refund_requested` | HIGH | No |
| `customer_message_received` | MEDIUM | No |
| `no_update_for_n_hours` | MEDIUM | No |
| `delivered` | TERMINAL | Yes |

## Project Structure

```
order-supervisor/
├── backend/
│   ├── main.py              # FastAPI app + lifespan
│   ├── database.py          # asyncpg connection pool
│   ├── scheduler.py         # APScheduler (wake + max-age)
│   ├── schema.sql           # PostgreSQL schema + seeds
│   ├── agent/
│   │   ├── runtime.py       # Agent tool-use loop (Gemini)
│   │   ├── classifier.py    # Rule-based event classifier
│   │   ├── context.py       # Context prompt builder
│   │   ├── summarizer.py    # End-of-run summary generator
│   │   └── tools.py         # Tool definitions for Gemini
│   └── routers/
│       ├── supervisors.py   # Supervisor CRUD
│       ├── runs.py          # Run lifecycle management
│       └── events.py        # Event injection + classification
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx           # Dashboard
        │   ├── supervisors/       # Supervisor management
        │   └── runs/              # Run list + detail
        ├── components/
        │   ├── StatusBadge.tsx     # Shared status indicator
        │   ├── ActivityLog.tsx     # Activity timeline
        │   ├── EventInjector.tsx   # Event injection panel
        │   ├── InstructionPanel.tsx # Extra instructions
        │   ├── RunControls.tsx     # Pause/Resume/Terminate/Interrupt
        │   ├── StatePanel.tsx      # Current agent state
        │   └── CreateRunModal.tsx  # New run form
        └── lib/
            └── api.ts             # API client
```

## Safety Features

- **Race condition guard**: Agent re-checks run status before and after execution
- **Max iteration limit**: Tool loop capped at 10 iterations to prevent token burn
- **LLM timeout**: 90s per LLM call, 120s for summary generation
- **Input validation**: Pydantic validators on all API inputs
- **UUID validation**: All path parameters validated
- **Terminal status protection**: Cannot overwrite completed/terminated runs
- **Graceful error recovery**: Errors logged to activity_log, run returns to sleeping
