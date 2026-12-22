import os
import tempfile

# Point the app at a throwaway database before anything imports it
os.environ["WASTE_DB_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"

import pytest
from fastapi.testclient import TestClient

import seed as seed_data
from database import SessionLocal
from main import app
from services.simulation_engine import engine


@pytest.fixture
def client():
    seed_data.init_db()
    seed_data.seed({b["id"]: 20 for b in seed_data.BINS}, past_trips=False)
    engine.tick_count = 0
    engine.speed_multiplier = 1.0
    with TestClient(app) as c:  # runs startup and shutdown
        yield c


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()
