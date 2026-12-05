"""Unit and API tests for IPL Cricket Analytics."""

from __future__ import annotations

import sqlite3
import pytest
from fastapi.testclient import TestClient

from analytics.eda import (
    get_3d_shot_data,
    get_overview_kpis,
    get_phase_analysis,
    get_team_standings,
    get_top_batters,
    get_top_bowlers,
    get_toss_impact,
    get_venue_insights,
    run_custom_sql,
)
from app import app
from data.generate_ipl_data import DB_PATH, build_database


@pytest.fixture(scope="session", autouse=True)
def ensure_db():
    build_database(force=False)


def test_sqlite_schema_and_counts():
    with sqlite3.connect(DB_PATH) as conn:
        matches_cnt = conn.execute("SELECT COUNT(*) FROM matches").fetchone()[0]
        deliveries_cnt = conn.execute("SELECT COUNT(*) FROM deliveries").fetchone()[0]
    assert matches_cnt == 1095
    assert deliveries_cnt > 260000


def test_overview_kpis_and_filters():
    all_kpis = get_overview_kpis()
    assert all_kpis["total_matches"] == 1095
    assert all_kpis["total_runs"] > 0
    assert all_kpis["orange_cap"]["runs"] > 0
    assert all_kpis["purple_cap"]["wickets"] > 0

    season_kpis = get_overview_kpis(season=2024)
    assert season_kpis["total_matches"] == 71

    team_kpis = get_overview_kpis(team="Mumbai Indians")
    assert 0 < team_kpis["total_matches"] < 1095


def test_standings_phases_venues_toss():
    standings = get_team_standings()
    assert len(standings) >= 10
    assert all(s["played"] > 0 for s in standings)

    phases = get_phase_analysis()
    assert [p["phase"] for p in phases] == ["Powerplay", "Middle", "Death"]

    venues = get_venue_insights()
    assert len(venues) >= 10

    toss = get_toss_impact()
    assert toss["field_count"] + toss["bat_count"] == 1095


def test_batters_bowlers_and_3d_shots():
    batters = get_top_batters(limit=5)
    assert len(batters) == 5
    assert batters[0]["runs"] >= batters[1]["runs"]

    bowlers = get_top_bowlers(limit=5)
    assert len(bowlers) == 5
    assert bowlers[0]["wickets"] >= bowlers[1]["wickets"]

    shots = get_3d_shot_data(outcome="sixes", limit=50)
    assert len(shots["shots"]) <= 50
    assert all(s["runs"] == 6 for s in shots["shots"])


def test_sql_guardrails():
    res = run_custom_sql("SELECT season, COUNT(*) AS cnt FROM matches GROUP BY season")
    assert res["row_count"] >= 15

    with pytest.raises(ValueError):
        run_custom_sql("DROP TABLE matches")

    with pytest.raises(ValueError):
        run_custom_sql("DELETE FROM deliveries")


def test_fastapi_endpoints():
    client = TestClient(app)
    assert client.get("/").status_code == 200
    assert client.get("/api/health").json() == {"status": "ok"}
    assert len(client.get("/api/filters").json()["seasons"]) >= 15
    assert client.get("/api/overview?season=2025").status_code == 200
    assert client.get("/api/standings").status_code == 200
    assert client.get("/api/batters").status_code == 200
    assert client.get("/api/bowlers").status_code == 200
    assert client.get("/api/phases").status_code == 200
    assert client.get("/api/venues").status_code == 200
    assert client.get("/api/toss").status_code == 200
    assert client.get("/api/shots-3d?outcome=boundaries").status_code == 200

    bad_sql = client.post("/api/sql", json={"query": "DELETE FROM matches"})
    assert bad_sql.status_code == 400
    good_sql = client.post("/api/sql", json={"query": "SELECT COUNT(*) AS n FROM matches"})
    assert good_sql.status_code == 200
    assert good_sql.json()["rows"][0]["n"] == 1095
