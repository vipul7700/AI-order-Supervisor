from dotenv import load_dotenv

load_dotenv()  # Must be first — loads env vars before module imports

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from scheduler import start_scheduler, stop_scheduler
import database
from routers import supervisors, runs, events
import os
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

USE_MOCK_DB = os.getenv("USE_MOCK_DB", "false").lower() == "true"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifecycle: init DB pool + scheduler on start, cleanup on shutdown."""
    if USE_MOCK_DB:
        # Mock mode: swap database module functions with in-memory mocks
        from mock_db import mock_get_db, mock_get_pool, mock_close_pool
        database.get_db = mock_get_db
        database.get_pool = mock_get_pool
        database.close_pool = mock_close_pool
        # Also patch the imports in routers and agent modules
        import routers.runs as runs_mod
        import routers.events as events_mod
        import routers.supervisors as sup_mod
        import agent.runtime as runtime_mod
        import agent.summarizer as summarizer_mod
        import agent.context as context_mod
        for mod in [runs_mod, events_mod, sup_mod, runtime_mod, summarizer_mod, context_mod]:
            if hasattr(mod, 'get_db'):
                mod.get_db = mock_get_db
        logger.info("🧪 Running with MOCK DATABASE (in-memory)")
    else:
        # Production mode: verify real DB connection
        try:
            pool = await database.get_pool()
            async with pool.acquire() as conn:
                await conn.fetchval("SELECT 1")
            logger.info("Database connection verified.")
        except Exception as e:
            logger.error(f"Database connection failed: {e}")
            logger.info("💡 Tip: Set USE_MOCK_DB=true to run with in-memory mock database")
            raise

    start_scheduler()
    yield

    # Shutdown
    stop_scheduler()
    if not USE_MOCK_DB:
        await database.close_pool()
    logger.info("Application shutdown complete.")


app = FastAPI(
    title="Order Supervisor API",
    description="AI-powered order lifecycle supervision with long-running agent runs",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(supervisors.router, prefix="/api")
app.include_router(runs.router, prefix="/api")
app.include_router(events.router, prefix="/api")


@app.get("/")
async def root():
    return {
        "status": "ok",
        "service": "Order Supervisor API",
        "version": "1.0.0",
        "mock_db": USE_MOCK_DB,
    }


@app.get("/health")
async def health():
    """Health check endpoint — verifies DB connectivity."""
    if USE_MOCK_DB:
        return {"status": "healthy", "database": "mock (in-memory)"}
    try:
        pool = await database.get_pool()
        async with pool.acquire() as conn:
            await conn.fetchval("SELECT 1")
        return {"status": "healthy", "database": "connected"}
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        return JSONResponse(
            {"status": "unhealthy", "database": "disconnected", "error": str(e)},
            status_code=503,
        )
