"""
Mock database for local development and testing when PostgreSQL is unavailable.
Implements the same interface as database.py using in-memory storage.
"""
import uuid
import json
import logging
from datetime import datetime, timezone
from collections import defaultdict

logger = logging.getLogger(__name__)

# In-memory storage
_supervisors = {}
_runs = {}
_activity_log = defaultdict(list)
_initialized = False


class MockRecord(dict):
    """Dict that supports attribute access like asyncpg Record."""
    def __getattr__(self, key):
        try:
            return self[key]
        except KeyError:
            raise AttributeError(key)


def _seed_data():
    """Seed default supervisor templates."""
    global _initialized
    if _initialized:
        return
    
    sup1_id = str(uuid.uuid4())
    sup2_id = str(uuid.uuid4())
    
    _supervisors[sup1_id] = MockRecord({
        "id": sup1_id,
        "name": "Standard Order Supervisor",
        "base_instruction": "You are an order supervisor responsible for monitoring order lifecycle events. Decide when to take action, communicate with teams, and maintain order health. Be proactive about delays and payment issues.",
        "available_actions": ["message_fulfillment_team", "message_payments_team", "message_logistics_team", "message_customer", "create_internal_note"],
        "default_wake_interval_minutes": 60,
        "max_age_hours": 168,
        "model_config": {},
        "aggression_level": "medium",
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    })
    
    _supervisors[sup2_id] = MockRecord({
        "id": sup2_id,
        "name": "High-Priority Supervisor",
        "base_instruction": "You are a high-priority order supervisor. Treat every delay or issue as urgent. Escalate immediately. Contact the customer proactively for any issue.",
        "available_actions": ["message_fulfillment_team", "message_payments_team", "message_logistics_team", "message_customer", "create_internal_note"],
        "default_wake_interval_minutes": 30,
        "max_age_hours": 168,
        "model_config": {},
        "aggression_level": "high",
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    })
    
    _initialized = True
    logger.info(f"Mock DB seeded with {len(_supervisors)} supervisors")


class MockConnection:
    """Mock asyncpg connection with SQL-like interface."""
    
    async def fetchval(self, query, *args):
        if "SELECT 1" in query:
            return 1
        if "SELECT COUNT" in query and "activity_log" in query:
            run_id = args[0]
            if "type='action'" in query:
                return sum(1 for a in _activity_log.get(run_id, []) if a["type"] == "action")
            return len(_activity_log.get(run_id, []))
        return 0
    
    async def fetchrow(self, query, *args):
        # Most specific patterns FIRST to avoid false matches

        # JOIN query: runs + supervisors (used by events.py inject_event)
        if "JOIN supervisors" in query:
            run_id = str(args[0])
            run = _runs.get(run_id)
            if run:
                sup = _supervisors.get(str(run["supervisor_id"]))
                if sup:
                    return MockRecord({**run, "aggression_level": sup["aggression_level"]})
            return None

        # Single supervisor lookup
        if "FROM supervisors" in query and "WHERE" in query:
            sup_id = str(args[0])
            return _supervisors.get(sup_id)

        # Single run lookup
        if "FROM runs" in query and "WHERE" in query:
            run_id = str(args[0])
            return _runs.get(run_id)

        # Generic runs table fallback
        if "runs" in query and "WHERE" in query:
            run_id = str(args[0])
            return _runs.get(run_id)
        
        # Handle INSERT INTO supervisors ... RETURNING *
        if "INSERT INTO supervisors" in query and "RETURNING" in query:
            now = datetime.now(timezone.utc)
            sup_id = str(uuid.uuid4())
            record = MockRecord({
                "id": sup_id,
                "name": str(args[0]),
                "base_instruction": str(args[1]),
                "available_actions": list(args[2]),
                "default_wake_interval_minutes": int(args[3]),
                "max_age_hours": int(args[4]),
                "model_config": json.loads(args[5]) if isinstance(args[5], str) else args[5],
                "aggression_level": str(args[6]),
                "created_at": now,
                "updated_at": now,
            })
            _supervisors[sup_id] = record
            return record
        
        return None
    
    async def fetch(self, query, *args):
        if "supervisors" in query and "WHERE" not in query:
            return list(_supervisors.values())
        
        if "activity_log" in query and "run_id" in query:
            run_id = str(args[0])
            activities = _activity_log.get(run_id, [])
            if "DESC" in query:
                activities = sorted(activities, key=lambda a: a["created_at"], reverse=True)
            else:
                activities = sorted(activities, key=lambda a: a["created_at"])
            if "LIMIT" in query and len(args) > 1:
                limit = args[1]
                activities = activities[:limit]
            return [MockRecord(a) for a in activities]
        
        if "runs" in query:
            runs = list(_runs.values())
            if args and "status" in query and "WHERE" in query:
                status = str(args[0])
                runs = [r for r in runs if r["status"] == status]
            if "NOT IN" in query and "max_age" in query.lower():
                return []  # No expired runs in mock
            if "sleeping" in query and "wake_at" in query:
                now = datetime.now(timezone.utc)
                return [MockRecord(r) for r in runs if r["status"] == "sleeping" and r.get("wake_at") and r["wake_at"] <= now]
            return [MockRecord(r) for r in sorted(runs, key=lambda r: r["created_at"], reverse=True)]
        
        return []
    
    async def execute(self, query, *args):
        now = datetime.now(timezone.utc)
        
        if "INSERT INTO runs" in query:
            run_id = str(args[0])
            _runs[run_id] = MockRecord({
                "id": run_id,
                "supervisor_id": str(args[1]),
                "order_id": str(args[2]),
                "order_context": json.loads(args[3]) if isinstance(args[3], str) else args[3],
                "status": "running",
                "wake_at": None,
                "current_state": {},
                "extra_instructions": [],
                "final_summary": None,
                "started_at": now,
                "completed_at": None,
                "created_at": now,
                "updated_at": now,
            })
            return
        
        if "INSERT INTO activity_log" in query:
            run_id = str(args[0])
            activity = MockRecord({
                "id": str(uuid.uuid4()),
                "run_id": run_id,
                "type": str(args[1]) if len(args) > 1 else "system",
                "event_type": None,
                "action_type": None,
                "content": "",
                "payload": {},
                "trigger_type": None,
                "created_at": now,
            })
            # Parse different INSERT patterns
            q_lower = query.lower()
            if "event_type" in q_lower and "content" in q_lower:
                if len(args) >= 5:
                    activity["event_type"] = str(args[2])
                    activity["content"] = str(args[3])
                    activity["payload"] = json.loads(args[4]) if isinstance(args[4], str) else args[4]
            elif "trigger_type" in q_lower:
                if len(args) >= 3:
                    activity["trigger_type"] = str(args[2])
                    activity["content"] = str(args[3]) if len(args) > 3 else ""
            elif "action_type" in q_lower:
                if len(args) >= 5:
                    activity["action_type"] = str(args[2])
                    activity["content"] = str(args[3])
                    activity["payload"] = json.loads(args[4]) if isinstance(args[4], str) else args[4]
            elif "content" in q_lower and "payload" in q_lower:
                if len(args) >= 4:
                    activity["content"] = str(args[2])
                    activity["payload"] = json.loads(args[3]) if isinstance(args[3], str) else args[3]
            elif "content" in q_lower:
                if len(args) >= 3:
                    activity["content"] = str(args[2])
            
            _activity_log[run_id].append(activity)
            return
        
        if "UPDATE runs SET status" in query:
            for run_id, run in _runs.items():
                if str(run["id"]) == str(args[-1]) if args else False:
                    if "'sleeping'" in query:
                        run["status"] = "sleeping"
                        if args and len(args) >= 2:
                            run["wake_at"] = args[0]
                    elif "'running'" in query:
                        run["status"] = "running"
                        if "wake_at=NULL" in query:
                            run["wake_at"] = None
                    elif "'paused'" in query:
                        run["status"] = "paused"
                    elif "'completed'" in query:
                        run["status"] = "completed"
                        run["completed_at"] = now
                    elif "'terminated'" in query:
                        run["status"] = "terminated"
                        run["completed_at"] = now
                    run["updated_at"] = now
                    break
            return
        
        if "UPDATE runs SET current_state" in query:
            if args and len(args) >= 2:
                run_id = str(args[1])
                if run_id in _runs:
                    _runs[run_id]["current_state"] = json.loads(args[0]) if isinstance(args[0], str) else args[0]
                    _runs[run_id]["updated_at"] = now
            return
        
        if "UPDATE runs" in query and "extra_instructions" in query:
            if args and len(args) >= 2:
                run_id = str(args[1])
                if run_id in _runs:
                    _runs[run_id]["extra_instructions"] = _runs[run_id].get("extra_instructions", []) + [str(args[0])]
                    _runs[run_id]["updated_at"] = now
            return
        
        if "UPDATE runs SET final_summary" in query:
            if args and len(args) >= 2:
                run_id = str(args[1])
                if run_id in _runs:
                    _runs[run_id]["final_summary"] = str(args[0])
                    _runs[run_id]["updated_at"] = now
            return
        
        if "INSERT INTO supervisors" in query:
            sup_id = str(uuid.uuid4())
            _supervisors[sup_id] = MockRecord({
                "id": sup_id,
                "name": str(args[0]),
                "base_instruction": str(args[1]),
                "available_actions": list(args[2]),
                "default_wake_interval_minutes": int(args[3]),
                "max_age_hours": int(args[4]),
                "model_config": json.loads(args[5]) if isinstance(args[5], str) else args[5],
                "aggression_level": str(args[6]),
                "created_at": now,
                "updated_at": now,
            })
            return


class MockDBContext:
    """Replaces DBContext when using mock database."""
    def __init__(self):
        _seed_data()
        self.conn = MockConnection()
    
    async def __aenter__(self):
        return self.conn
    
    async def __aexit__(self, *args):
        pass


# Override the real database functions
async def mock_get_pool():
    return None

def mock_get_db():
    return MockDBContext()

async def mock_close_pool():
    pass
