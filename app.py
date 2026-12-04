"""FastAPI application for IPL Cricket Analytics & 3D Stadium Explorer."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from analytics.eda import (
    get_3d_shot_data,
    get_filter_options,
    get_overview_kpis,
    get_phase_analysis,
    get_team_standings,
    get_top_batters,
    get_top_bowlers,
    get_toss_impact,
    get_venue_insights,
    run_custom_sql,
)
from data.generate_ipl_data import build_database

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    build_database(force=False)
    yield


app = FastAPI(title="IPL Cricket Analytics & 3D Stadium", version="1.0.0", lifespan=lifespan)


class SQLRequest(BaseModel):
    query: str


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/filters")
def api_filters():
    return get_filter_options()


@app.get("/api/overview")
def api_overview(
    season: Optional[int] = Query(default=None),
    team: Optional[str] = Query(default=None),
):
    return get_overview_kpis(season=season, team=team)


@app.get("/api/standings")
def api_standings(season: Optional[int] = Query(default=None)):
    return {"standings": get_team_standings(season=season)}


@app.get("/api/batters")
def api_batters(
    season: Optional[int] = Query(default=None),
    team: Optional[str] = Query(default=None),
    limit: int = Query(default=10, ge=1, le=50),
):
    return {"batters": get_top_batters(season=season, team=team, limit=limit)}


@app.get("/api/bowlers")
def api_bowlers(
    season: Optional[int] = Query(default=None),
    team: Optional[str] = Query(default=None),
    limit: int = Query(default=10, ge=1, le=50),
):
    return {"bowlers": get_top_bowlers(season=season, team=team, limit=limit)}


@app.get("/api/phases")
def api_phases(
    season: Optional[int] = Query(default=None),
    team: Optional[str] = Query(default=None),
):
    return {"phases": get_phase_analysis(season=season, team=team)}


@app.get("/api/venues")
def api_venues(season: Optional[int] = Query(default=None)):
    return {"venues": get_venue_insights(season=season)}


@app.get("/api/toss")
def api_toss(season: Optional[int] = Query(default=None)):
    return get_toss_impact(season=season)


@app.get("/api/shots-3d")
def api_shots_3d(
    batter: Optional[str] = Query(default=None),
    season: Optional[int] = Query(default=None),
    team: Optional[str] = Query(default=None),
    outcome: str = Query(default="boundaries"),
    limit: int = Query(default=150, ge=10, le=400),
):
    return get_3d_shot_data(
        batter=batter,
        season=season,
        team=team,
        outcome=outcome,
        limit=limit,
    )


@app.post("/api/sql")
def api_sql(payload: SQLRequest):
    try:
        return run_custom_sql(payload.query)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"SQL Error: {exc}") from exc


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(str(STATIC_DIR / "index.html"))


if __name__ == "__main__":
    import uvicorn

    build_database(force=False)
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=False)
