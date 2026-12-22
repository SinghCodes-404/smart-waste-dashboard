from fastapi import APIRouter
from pydantic import BaseModel, Field

from seed import DEMO_FILLS, seed
from services.fleet_manager import cancel_all_routes
from services.simulation_engine import engine as sim_engine

router = APIRouter()

DEMO_SPEED = 20  # a half-hour round trip takes about a minute and a half


class SpeedRequest(BaseModel):
    multiplier: float = Field(1.0, gt=0, le=100)


@router.post("/simulation/start")
async def start_simulation():
    await sim_engine.start()
    return {"status": "ok", **sim_engine.get_status()}


@router.post("/simulation/stop")
async def stop_simulation():
    await sim_engine.stop()
    return {"status": "ok", **sim_engine.get_status()}


@router.post("/simulation/speed")
async def set_speed(req: SpeedRequest):
    sim_engine.set_speed(req.multiplier)
    return {"status": "ok", **sim_engine.get_status()}


@router.get("/simulation/status")
async def simulation_status():
    return sim_engine.get_status()


@router.post("/simulation/demo-reset")
async def demo_reset():
    """Starts over with three bins already full, so trucks leave within seconds."""
    await sim_engine.stop()
    await cancel_all_routes()
    seed(DEMO_FILLS)
    sim_engine.tick_count = 0
    sim_engine.set_speed(DEMO_SPEED)
    sim_engine.queue_full_bins()
    await sim_engine.start()
    return {"status": "ok", **sim_engine.get_status()}
