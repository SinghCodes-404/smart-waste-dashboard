"""What the online demo asks of Python, see src/demo/worker.js."""
import os

import bridge

os.environ["WASTE_DB_URL"] = "sqlite:////waste.db"  # in memory, like every file here

from main import app  # noqa: E402
from services.simulation_engine import engine  # noqa: E402
from services.websocket_manager import manager  # noqa: E402

_running = None


class Page:
    """Stands in for a WebSocket: the page gets the same live messages."""

    def __init__(self, tell):
        self._tell = tell

    async def send_text(self, text):
        self._tell(text)


async def start(tell):
    global _running
    _running = app.router.lifespan_context(app)
    await _running.__aenter__()
    manager.active_connections.append(Page(tell))
    await engine.start()  # visitors see trucks leave without pressing anything


async def request(method, url, headers, body):
    return await bridge.request(app, method, url, headers, body)
