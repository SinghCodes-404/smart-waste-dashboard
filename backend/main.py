from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse

from clock import today_start_utc
from database import init_db, SessionLocal
from models import Bin, Truck, WasteEvent
from seed import DEMO_FILLS, is_empty, seed
from services.fleet_manager import cancel_all_routes, recover_interrupted_routes
from services.simulation_engine import engine as sim_engine
from services.websocket_manager import manager
from routes import bins, fleet, yard, analytics, simulation


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    if is_empty():
        seed(DEMO_FILLS)
    recover_interrupted_routes()
    sim_engine.queue_full_bins()
    yield
    await sim_engine.stop()
    await cancel_all_routes()


app = FastAPI(
    title="Chandigarh Waste API",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(bins.router, prefix="/api", tags=["bins"])
app.include_router(fleet.router, prefix="/api", tags=["fleet"])
app.include_router(yard.router, prefix="/api", tags=["yard"])
app.include_router(analytics.router, prefix="/api", tags=["analytics"])
app.include_router(simulation.router, prefix="/api", tags=["simulation"])


@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Server pushes data to client; this keeps the connection alive
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


@app.get("/api/system/status", tags=["system"])
def system_status():
    db = SessionLocal()
    try:
        today_start = today_start_utc()
        return {
            "status": "ok",
            "bins_total": db.query(Bin).count(),
            "bins_critical": db.query(Bin).filter(Bin.current_fill_pct >= 80).count(),
            "trucks_total": db.query(Truck).count(),
            "trucks_idle": db.query(Truck).filter(Truck.status == "idle").count(),
            "events_today": db.query(WasteEvent).filter(WasteEvent.timestamp >= today_start).count(),
            "ws_clients": len(manager.active_connections),
        }
    finally:
        db.close()


# ── Built dashboard ───────────────────────────────────────────────────────────
# start.sh builds the frontend, and the API serves it so there is one address to open.
# During development, run Vite instead (see README).

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@app.get("/{path:path}", include_in_schema=False)
def dashboard(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not found")
    if not (DIST / "index.html").is_file():
        raise HTTPException(status_code=404, detail="Dashboard not built. Run start.sh from the project folder.")
    file = (DIST / path).resolve()
    if path and file.is_relative_to(DIST) and file.is_file():
        return FileResponse(file)
    return FileResponse(DIST / "index.html")  # page addresses like /fleet are handled in the browser
