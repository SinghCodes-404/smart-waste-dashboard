import time

import pytest
from fastapi.testclient import TestClient

from main import app
from models import Bin, DispatchRoute, Truck
from seed import seed
from services.simulation_engine import engine


def set_fill(db, **fills):
    for bin_id, fill in fills.items():
        db.get(Bin, bin_id.replace("_", "-")).current_fill_pct = fill
    db.commit()


def wait_until(check, seconds=15):
    deadline = time.time() + seconds
    while time.time() < deadline:
        if check():
            return
        time.sleep(0.05)
    pytest.fail("timed out")


def test_lists_all_bins_and_trucks(client):
    bins = client.get("/api/bins").json()
    assert len(bins) == 18
    assert [b["id"] for b in bins if b["is_hardware"]] == ["BIN-07"]
    assert [t["status"] for t in client.get("/api/trucks").json()] == ["idle"] * 3


def test_unknown_bin_is_404(client):
    assert client.get("/api/bins/BIN-99").status_code == 404
    assert client.post("/api/bins/BIN-99/event", json={"label": "paper"}).status_code == 404


def test_unknown_api_address_is_404(client):
    assert client.get("/api/nothing-here").status_code == 404


def test_event_fills_the_bin_and_is_logged(client):
    result = client.post("/api/bins/BIN-07/event", json={"label": "battery"}).json()
    assert result["fill_pct"] == 10
    assert client.get("/api/bins/BIN-07").json()["recent_events"][0]["label"] == "battery"
    assert client.get("/api/bins/BIN-07/events").json()["total"] == 1


@pytest.mark.parametrize("body", [{}, {"label": "banana"}, {"label": "paper", "confidence": 2}])
def test_bad_events_are_rejected(client, body):
    assert client.post("/api/bins/BIN-07/event", json=body).status_code == 422


def test_event_reaches_the_live_feed(client):
    with client.websocket_connect("/ws/live") as ws:
        client.post("/api/bins/BIN-07/event", json={"label": "paper"})
        assert ws.receive_json()["type"] == "waste_event"
        update = ws.receive_json()
        assert (update["type"], update["data"]["fill_pct"]) == ("bin_update", 10)


def test_full_bin_sends_a_truck(client, db):
    set_fill(db, BIN_07=75)
    assert client.post("/api/bins/BIN-07/event", json={"label": "paper"}).json()["threshold_crossed"]
    [route] = client.get("/api/dispatch/active").json()
    assert route["bin_sequence"] == ["BIN-07"]
    assert [leg["to"] for leg in route["legs"]] == ["BIN-07", "YARD"]
    assert len(route["legs"][0]["path"]) > 50  # follows the road, not a straight line


def test_full_bin_waits_in_the_queue_when_every_truck_is_out(client, db):
    db.query(Truck).update({"status": "en_route"})
    db.commit()
    set_fill(db, BIN_07=75)
    client.post("/api/bins/BIN-07/event", json={"label": "paper"})
    assert client.get("/api/simulation/status").json()["dispatch_queue"] == ["BIN-07"]


def test_manual_dispatch_does_not_send_two_trucks_to_one_bin(client, db):
    assert client.post("/api/dispatch/trigger").json()["status"] == "nothing_to_dispatch"
    set_fill(db, BIN_03=72, BIN_10=90)
    assert sorted(client.post("/api/dispatch/trigger").json()["dispatched_bins"]) == ["BIN-03", "BIN-10"]
    assert client.post("/api/dispatch/trigger").json()["status"] == "nothing_to_dispatch"


def test_truck_finishes_its_route_and_unloads(client, db):
    engine.speed_multiplier = 1e6
    set_fill(db, BIN_10=90)
    client.post("/api/dispatch/trigger")
    wait_until(lambda: client.get("/api/dispatch/history").json()["total"] == 1)

    assert client.get("/api/bins/BIN-10").json()["current_fill_pct"] == 5
    assert {t["status"] for t in client.get("/api/trucks").json()} == {"idle"}
    yard = client.get("/api/yard/today").json()
    assert yard["total_weight_kg"] == 54
    assert yard["ewaste_kg"] + yard["dry_waste_kg"] + yard["landfill_kg"] == pytest.approx(54, abs=0.2)

    [trip] = client.get("/api/dispatch/history").json()["routes"]
    assert trip["weight_kg"] == 54
    totals = client.get("/api/trucks/totals").json()["today"][trip["truck_id"]]
    assert totals == {"trips": 1, "km": round(trip["distance_km"], 1), "bins": 1, "kg": 54}
    days = client.get("/api/yard/daily").json()
    assert len(days) == 7
    assert sum(days[-1][k] for k in ("ewaste_kg", "dry_waste_kg", "landfill_kg")) == pytest.approx(54, abs=0.2)
    assert sum(days[0][k] for k in ("ewaste_kg", "dry_waste_kg", "landfill_kg")) == 0


def test_sample_trips_add_up(client, db):
    seed()
    week = client.get("/api/trucks/totals").json()["week"].values()
    trips = client.get("/api/dispatch/history?limit=100").json()
    assert sum(t["trips"] for t in week) == trips["total"] >= 48
    assert sum(t["kg"] for t in week) == pytest.approx(sum(t["weight_kg"] for t in trips["routes"]), abs=5)


def test_restart_frees_trucks_that_were_mid_route(client, db):
    db.get(Truck, "TRUCK-A").status = "en_route"
    db.add(DispatchRoute(truck_id="TRUCK-A", bin_sequence='["BIN-10"]', status="active"))
    set_fill(db, BIN_10=90)
    with TestClient(app) as restarted:
        assert {t["status"] for t in restarted.get("/api/trucks").json()} == {"idle"}
        assert restarted.get("/api/dispatch/active").json() == []
        assert restarted.get("/api/simulation/status").json()["dispatch_queue"] == ["BIN-10"]


def test_demo_reset_while_trucks_are_driving(client, db):
    set_fill(db, BIN_10=90)
    client.post("/api/dispatch/trigger")
    status = client.post("/api/simulation/demo-reset").json()
    assert status["running"] and status["dispatch_queue"] == ["BIN-02", "BIN-03", "BIN-15"]
    assert client.get("/api/dispatch/active").json() == []
    assert client.post("/api/simulation/stop").json()["running"] is False


@pytest.mark.parametrize("speed, code", [(20, 200), (0, 422), (1000, 422)])
def test_speed_limits(client, speed, code):
    assert client.post("/api/simulation/speed", json={"multiplier": speed}).status_code == code


def test_analytics(client):
    assert client.get("/api/analytics/summary").json()["avg_fill_pct"] == pytest.approx(20 * 17 / 18, abs=0.1)
    days = client.get("/api/analytics/daily?days=7").json()["data"]
    hours = client.get("/api/analytics/hourly?days=7").json()
    assert len(days) == 7 and len(hours) == 24
    assert sum(h["items"] for h in hours) == pytest.approx(sum(d["count"] for d in days) / 7, abs=2)
    assert sum(z["bins"] for z in client.get("/api/analytics/zones").json()) == 18
    assert client.get("/api/analytics/forecast").json()[0]["estimated_hours_to_full"] > 0
