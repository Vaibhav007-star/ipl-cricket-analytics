"""Pandas + SQLite Exploratory Data Analysis (EDA) engine for IPL Cricket Analytics."""

from __future__ import annotations

from functools import lru_cache
import math
import re
import sqlite3
from pathlib import Path
from typing import Any

import pandas as pd

from data.generate_ipl_data import DB_PATH, TEAM_SHORT, build_database

FORBIDDEN_SQL_PATTERN = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|PRAGMA|VACUUM)\b",
    re.IGNORECASE,
)


def _get_conn(db_path: Path = DB_PATH) -> sqlite3.Connection:
    if not db_path.exists():
        build_database()
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


@lru_cache(maxsize=32)
def _load_frames_cached(
    season: int | None = None,
    team: str | None = None,
    db_path_str: str = str(DB_PATH),
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Load matches and deliveries from SQLite with optional season/team filters (cached)."""
    db_path = Path(db_path_str)
    with _get_conn(db_path) as conn:
        if season is None and not team:
            matches = pd.read_sql_query("SELECT * FROM matches", conn)
            deliveries = pd.read_sql_query("SELECT * FROM deliveries", conn)
            return matches, deliveries

        m_clauses = []
        m_params: list[Any] = []
        if season is not None:
            m_clauses.append("season = ?")
            m_params.append(season)
        if team:
            m_clauses.append("(team1 = ? OR team2 = ?)")
            m_params.extend([team, team])

        m_where = f"WHERE {' AND '.join(m_clauses)}" if m_clauses else ""
        matches = pd.read_sql_query(f"SELECT * FROM matches {m_where}", conn, params=m_params)

        if matches.empty:
            deliveries = pd.read_sql_query("SELECT * FROM deliveries WHERE 1=0", conn)
            return matches, deliveries

        match_ids = matches["match_id"].tolist()
        placeholders = ",".join("?" for _ in match_ids)
        deliveries = pd.read_sql_query(
            f"SELECT * FROM deliveries WHERE match_id IN ({placeholders})",
            conn,
            params=match_ids,
        )
        if team:
            deliveries = deliveries[
                (deliveries["batting_team"] == team) | (deliveries["bowling_team"] == team)
            ]

    return matches, deliveries


def _load_frames(
    season: int | None = None,
    team: str | None = None,
    db_path: Path = DB_PATH,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    return _load_frames_cached(season=season, team=team, db_path_str=str(db_path))


def get_filter_options(db_path: Path = DB_PATH) -> dict[str, Any]:
    """Return available seasons, teams, and batters for UI dropdowns."""
    with _get_conn(db_path) as conn:
        seasons = [r[0] for r in conn.execute("SELECT DISTINCT season FROM matches ORDER BY season DESC").fetchall()]
        teams = [r[0] for r in conn.execute("SELECT DISTINCT team1 FROM matches ORDER BY team1").fetchall()]
        batters = [r[0] for r in conn.execute("SELECT DISTINCT batter FROM deliveries ORDER BY batter").fetchall()]
    return {
        "seasons": seasons,
        "teams": teams,
        "team_short": TEAM_SHORT,
        "batters": batters,
    }


def get_overview_kpis(
    season: int | None = None,
    team: str | None = None,
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    """Compute high-level KPI metrics using Pandas."""
    matches, deliveries = _load_frames(season=season, team=team, db_path=db_path)
    if matches.empty:
        return {
            "total_matches": 0,
            "total_runs": 0,
            "total_sixes": 0,
            "total_fours": 0,
            "total_wickets": 0,
            "avg_first_innings": 0.0,
            "highest_team_score": 0,
            "orange_cap": {"player": "-", "runs": 0},
            "purple_cap": {"player": "-", "wickets": 0},
        }

    bat_df = deliveries[deliveries["batting_team"] == team] if team else deliveries
    bowl_df = deliveries[deliveries["bowling_team"] == team] if team else deliveries

    batter_runs = bat_df.groupby("batter")["batsman_runs"].sum().sort_values(ascending=False)
    bowler_wkts = bowl_df.groupby("bowler")["is_wicket"].sum().sort_values(ascending=False)

    if team:
        t1 = matches.loc[matches["team1"] == team, "team1_score"]
        t2 = matches.loc[matches["team2"] == team, "team2_score"]
        team_scores = pd.concat([t1, t2])
        highest_score = int(team_scores.max()) if not team_scores.empty else 0
    else:
        highest_score = int(max(matches["team1_score"].max(), matches["team2_score"].max()))

    return {
        "total_matches": int(len(matches)),
        "total_runs": int(bat_df["total_runs"].sum()),
        "total_sixes": int((bat_df["batsman_runs"] == 6).sum()),
        "total_fours": int((bat_df["batsman_runs"] == 4).sum()),
        "total_wickets": int(bowl_df["is_wicket"].sum()),
        "avg_first_innings": round(float(matches["team1_score"].mean()), 1),
        "highest_team_score": highest_score,
        "orange_cap": {
            "player": str(batter_runs.index[0]) if not batter_runs.empty else "-",
            "runs": int(batter_runs.iloc[0]) if not batter_runs.empty else 0,
        },
        "purple_cap": {
            "player": str(bowler_wkts.index[0]) if not bowler_wkts.empty else "-",
            "wickets": int(bowler_wkts.iloc[0]) if not bowler_wkts.empty else 0,
        },
    }


def get_team_standings(season: int | None = None, db_path: Path = DB_PATH) -> list[dict[str, Any]]:
    """Compute team standings table using SQL aggregation + Pandas enrichment."""
    with _get_conn(db_path) as conn:
        where = "WHERE season = ?" if season is not None else ""
        params = [season] if season is not None else []
        sql = f"""
            WITH all_apps AS (
                SELECT team1 AS team, winner, team1_score AS runs_for, team2_score AS runs_against FROM matches {where}
                UNION ALL
                SELECT team2 AS team, winner, team2_score AS runs_for, team1_score AS runs_against FROM matches {where}
            )
            SELECT
                team,
                COUNT(*) AS played,
                SUM(CASE WHEN winner = team THEN 1 ELSE 0 END) AS won,
                SUM(CASE WHEN winner != team THEN 1 ELSE 0 END) AS lost,
                ROUND(AVG(runs_for), 1) AS avg_score,
                ROUND(AVG(runs_against), 1) AS avg_conceded
            FROM all_apps
            GROUP BY team
            ORDER BY won DESC, avg_score DESC
        """
        df = pd.read_sql_query(sql, conn, params=params * 2)

    if df.empty:
        return []

    df["short"] = df["team"].map(lambda t: TEAM_SHORT.get(t, t[:4].upper()))
    df["points"] = df["won"] * 2
    df["win_pct"] = (df["won"] / df["played"] * 100).round(1)
    return df.to_dict(orient="records")


def get_top_batters(
    season: int | None = None,
    team: str | None = None,
    limit: int = 10,
    db_path: Path = DB_PATH,
) -> list[dict[str, Any]]:
    """Return top batters with runs, strike rate, average, 4s, 6s."""
    _, deliveries = _load_frames(season=season, team=team, db_path=db_path)
    if deliveries.empty:
        return []

    df = deliveries[deliveries["batting_team"] == team] if team else deliveries
    if df.empty:
        return []

    grouped = (
        df.groupby(["batter", "batting_team"], as_index=False)
        .agg(
            runs=("batsman_runs", "sum"),
            balls=("ball", "count"),
            fours=("batsman_runs", lambda s: int((s == 4).sum())),
            sixes=("batsman_runs", lambda s: int((s == 6).sum())),
            dismissals=("is_wicket", "sum"),
            matches=("match_id", "nunique"),
        )
        .sort_values(by=["runs", "sixes"], ascending=False)
        .head(limit)
    )
    grouped["strike_rate"] = (grouped["runs"] / grouped["balls"].clip(lower=1) * 100).round(1)
    grouped["average"] = (grouped["runs"] / grouped["dismissals"].clip(lower=1)).round(1)
    grouped["team_short"] = grouped["batting_team"].map(lambda t: TEAM_SHORT.get(t, t))
    return grouped.to_dict(orient="records")


def get_top_bowlers(
    season: int | None = None,
    team: str | None = None,
    limit: int = 10,
    db_path: Path = DB_PATH,
) -> list[dict[str, Any]]:
    """Return top bowlers with wickets, economy, average, dot ball %."""
    _, deliveries = _load_frames(season=season, team=team, db_path=db_path)
    if deliveries.empty:
        return []

    df = deliveries[deliveries["bowling_team"] == team] if team else deliveries
    if df.empty:
        return []

    grouped = (
        df.groupby(["bowler", "bowling_team"], as_index=False)
        .agg(
            wickets=("is_wicket", "sum"),
            runs_conceded=("total_runs", "sum"),
            balls=("ball", "count"),
            dots=("total_runs", lambda s: int((s == 0).sum())),
            matches=("match_id", "nunique"),
        )
        .sort_values(by=["wickets", "runs_conceded"], ascending=[False, True])
        .head(limit)
    )
    grouped["overs"] = (grouped["balls"] / 6.0).round(1)
    grouped["economy"] = (grouped["runs_conceded"] / (grouped["balls"] / 6.0).clip(lower=0.1)).round(2)
    grouped["dot_pct"] = (grouped["dots"] / grouped["balls"].clip(lower=1) * 100).round(1)
    grouped["team_short"] = grouped["bowling_team"].map(lambda t: TEAM_SHORT.get(t, t))
    return grouped.to_dict(orient="records")


def get_phase_analysis(
    season: int | None = None,
    team: str | None = None,
    db_path: Path = DB_PATH,
) -> list[dict[str, Any]]:
    """Analyze run rate and wicket rate across Powerplay, Middle, and Death overs."""
    _, deliveries = _load_frames(season=season, team=team, db_path=db_path)
    if deliveries.empty:
        return []

    df = deliveries[deliveries["batting_team"] == team] if team else deliveries
    if df.empty:
        return []

    order = ["Powerplay", "Middle", "Death"]
    grouped = df.groupby("phase", as_index=False).agg(
        runs=("total_runs", "sum"),
        balls=("ball", "count"),
        wickets=("is_wicket", "sum"),
        fours=("batsman_runs", lambda s: int((s == 4).sum())),
        sixes=("batsman_runs", lambda s: int((s == 6).sum())),
    )
    grouped["run_rate"] = (grouped["runs"] / (grouped["balls"] / 6.0).clip(lower=0.1)).round(2)
    grouped["boundary_pct"] = ((grouped["fours"] + grouped["sixes"]) / grouped["balls"].clip(lower=1) * 100).round(1)
    grouped["phase_order"] = grouped["phase"].map(lambda p: order.index(p) if p in order else 99)
    grouped = grouped.sort_values("phase_order").drop(columns=["phase_order"])
    return grouped.to_dict(orient="records")


def get_venue_insights(season: int | None = None, db_path: Path = DB_PATH) -> list[dict[str, Any]]:
    """Analyze venue scoring and chasing win rates via SQL + Pandas."""
    matches, _ = _load_frames(season=season, db_path=db_path)
    if matches.empty:
        return []

    matches = matches.copy()
    matches["chased_win"] = (matches["winner"] == matches["team2"]).astype(int)

    grouped = (
        matches.groupby(["venue", "city"], as_index=False)
        .agg(
            matches=("match_id", "count"),
            avg_1st_score=("team1_score", "mean"),
            avg_2nd_score=("team2_score", "mean"),
            chase_wins=("chased_win", "sum"),
        )
        .sort_values("avg_1st_score", ascending=False)
    )
    grouped["avg_1st_score"] = grouped["avg_1st_score"].round(1)
    grouped["avg_2nd_score"] = grouped["avg_2nd_score"].round(1)
    grouped["chase_win_pct"] = (grouped["chase_wins"] / grouped["matches"] * 100).round(1)
    return grouped.to_dict(orient="records")


def get_toss_impact(season: int | None = None, db_path: Path = DB_PATH) -> dict[str, Any]:
    """Compute toss decision distribution and win conversion rate."""
    matches, _ = _load_frames(season=season, db_path=db_path)
    if matches.empty:
        return {"field_count": 0, "bat_count": 0, "toss_win_match_win_pct": 0.0, "field_win_pct": 0.0, "bat_win_pct": 0.0}

    toss_won_match = (matches["toss_winner"] == matches["winner"]).sum()
    field_df = matches[matches["toss_decision"] == "field"]
    bat_df = matches[matches["toss_decision"] == "bat"]

    field_win_pct = round(float((field_df["toss_winner"] == field_df["winner"]).mean() * 100), 1) if not field_df.empty else 0.0
    bat_win_pct = round(float((bat_df["toss_winner"] == bat_df["winner"]).mean() * 100), 1) if not bat_df.empty else 0.0

    return {
        "field_count": int(len(field_df)),
        "bat_count": int(len(bat_df)),
        "toss_win_match_win_pct": round(float(toss_won_match / len(matches) * 100), 1),
        "field_win_pct": field_win_pct,
        "bat_win_pct": bat_win_pct,
    }


def get_3d_shot_data(
    batter: str | None = None,
    season: int | None = None,
    team: str | None = None,
    outcome: str = "all",
    limit: int = 160,
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    """Return 3D shot trajectory coordinates for the Three.js 3D stadium wagon wheel."""
    _, deliveries = _load_frames(season=season, team=team, db_path=db_path)
    if deliveries.empty:
        return {"shots": [], "summary": {"total": 0, "sixes": 0, "fours": 0, "wickets": 0}}

    df = deliveries.copy()
    if batter:
        df = df[df["batter"] == batter]
    elif team:
        df = df[df["batting_team"] == team]

    if outcome == "sixes":
        df = df[df["batsman_runs"] == 6]
    elif outcome == "fours":
        df = df[df["batsman_runs"] == 4]
    elif outcome == "wickets":
        df = df[df["is_wicket"] == 1]
    elif outcome == "boundaries":
        df = df[df["batsman_runs"].isin([4, 6])]

    summary = {
        "total": int(len(df)),
        "sixes": int((df["batsman_runs"] == 6).sum()),
        "fours": int((df["batsman_runs"] == 4).sum()),
        "wickets": int((df["is_wicket"] == 1).sum()),
    }

    # Prioritize boundaries & wickets when sampling so the 3D view looks dynamic
    if len(df) > limit:
        df = df.sort_values(by=["batsman_runs", "is_wicket"], ascending=False).head(limit)

    shots = []
    for row in df.itertuples(index=False):
        angle_rad = math.radians(float(row.shot_angle_deg))
        dist = float(row.shot_distance_m)
        elev_rad = math.radians(float(row.shot_elevation_deg))
        # Convert polar (distance, angle) to 3D stadium meters (pitch center at 0,0,0)
        end_x = round(dist * math.cos(angle_rad), 2)
        end_z = round(dist * math.sin(angle_rad), 2)
        peak_y = round(max(0.8, dist * math.tan(elev_rad) * 0.38), 2)

        shots.append(
            {
                "batter": row.batter,
                "bowler": row.bowler,
                "team": TEAM_SHORT.get(row.batting_team, row.batting_team),
                "season": int(row.season),
                "over": int(row.over),
                "ball": int(row.ball),
                "runs": int(row.batsman_runs),
                "is_wicket": bool(row.is_wicket),
                "phase": row.phase,
                "distance_m": round(dist, 1),
                "end_x": end_x,
                "end_z": end_z,
                "peak_y": min(peak_y, 34.0),
            }
        )

    return {"shots": shots, "summary": summary}


def run_custom_sql(query: str, db_path: Path = DB_PATH) -> dict[str, Any]:
    """Execute a safe read-only SELECT query against the IPL SQLite database."""
    cleaned = query.strip().rstrip(";")
    if not cleaned:
        raise ValueError("SQL query cannot be empty.")
    if not re.match(r"^(SELECT|WITH)\b", cleaned, re.IGNORECASE):
        raise ValueError("Only read-only SELECT / WITH queries are allowed.")
    if FORBIDDEN_SQL_PATTERN.search(cleaned):
        raise ValueError("Mutating or administrative SQL statements are blocked.")
    if ";" in cleaned:
        raise ValueError("Multiple SQL statements are not allowed.")

    with _get_conn(db_path) as conn:
        df = pd.read_sql_query(f"SELECT * FROM ({cleaned}) LIMIT 100", conn)

    return {
        "columns": list(df.columns),
        "rows": df.to_dict(orient="records"),
        "row_count": len(df),
    }
