"""Generate a realistic, deterministic IPL dataset and load it into SQLite."""

from __future__ import annotations

import math
import sqlite3
from pathlib import Path
import numpy as np
import pandas as pd

DATA_DIR = Path(__file__).resolve().parent
DB_PATH = DATA_DIR / "ipl_analytics.db"
MATCHES_CSV = DATA_DIR / "matches.csv"
DELIVERIES_CSV = DATA_DIR / "deliveries.csv"

TEAMS = [
    "Chennai Super Kings",
    "Mumbai Indians",
    "Royal Challengers Bengaluru",
    "Kolkata Knight Riders",
    "Rajasthan Royals",
    "Sunrisers Hyderabad",
    "Delhi Capitals",
    "Punjab Kings",
    "Gujarat Titans",
    "Lucknow Super Giants",
]

TEAM_SHORT = {
    "Chennai Super Kings": "CSK",
    "Mumbai Indians": "MI",
    "Royal Challengers Bengaluru": "RCB",
    "Kolkata Knight Riders": "KKR",
    "Rajasthan Royals": "RR",
    "Sunrisers Hyderabad": "SRH",
    "Delhi Capitals": "DC",
    "Punjab Kings": "PBKS",
    "Gujarat Titans": "GT",
    "Lucknow Super Giants": "LSG",
    "Rising Pune Supergiant": "RPS",
    "Deccan Chargers": "DCG",
    "Gujarat Lions": "GL",
    "Pune Warriors": "PW",
    "Kochi Tuskers Kerala": "KTK",
}

VENUES = [
    ("Wankhede Stadium", "Mumbai", 0.56),
    ("MA Chidambaram Stadium", "Chennai", 0.44),
    ("M Chinnaswamy Stadium", "Bengaluru", 0.62),
    ("Eden Gardens", "Kolkata", 0.54),
    ("Narendra Modi Stadium", "Ahmedabad", 0.52),
    ("Sawai Mansingh Stadium", "Jaipur", 0.50),
    ("Rajiv Gandhi Intl Stadium", "Hyderabad", 0.55),
    ("Arun Jaitley Stadium", "Delhi", 0.53),
]

ROSTERS = {
    "Chennai Super Kings": {
        "batters": ["Ruturaj Gaikwad", "Devon Conway", "Shivam Dube", "MS Dhoni", "Ravindra Jadeja", "Ajinkya Rahane"],
        "bowlers": ["Matheesha Pathirana", "Deepak Chahar", "Ravindra Jadeja", "Tushar Deshpande", "Maheesh Theekshana"],
    },
    "Mumbai Indians": {
        "batters": ["Rohit Sharma", "Ishan Kishan", "Suryakumar Yadav", "Tilak Varma", "Hardik Pandya", "Tim David"],
        "bowlers": ["Jasprit Bumrah", "Gerald Coetzee", "Piyush Chawla", "Hardik Pandya", "Akash Madhwal"],
    },
    "Royal Challengers Bengaluru": {
        "batters": ["Virat Kohli", "Faf du Plessis", "Rajat Patidar", "Glenn Maxwell", "Dinesh Karthik", "Cameron Green"],
        "bowlers": ["Mohammed Siraj", "Yash Dayal", "Lockie Ferguson", "Karn Sharma", "Glenn Maxwell"],
    },
    "Kolkata Knight Riders": {
        "batters": ["Sunil Narine", "Phil Salt", "Shreyas Iyer", "Venkatesh Iyer", "Rinku Singh", "Andre Russell"],
        "bowlers": ["Mitchell Starc", "Sunil Narine", "Varun Chakaravarthy", "Harshit Rana", "Andre Russell"],
    },
    "Rajasthan Royals": {
        "batters": ["Yashasvi Jaiswal", "Jos Buttler", "Sanju Samson", "Riyan Parag", "Shimron Hetmyer", "Dhruv Jurel"],
        "bowlers": ["Trent Boult", "Yuzvendra Chahal", "Ravichandran Ashwin", "Sandeep Sharma", "Avesh Khan"],
    },
    "Sunrisers Hyderabad": {
        "batters": ["Travis Head", "Abhishek Sharma", "Aiden Markram", "Heinrich Klaasen", "Nitish Reddy", "Abdul Samad"],
        "bowlers": ["Pat Cummins", "Bhuvneshwar Kumar", "T Natarajan", "Mayank Markande", "Shahbaz Ahmed"],
    },
    "Delhi Capitals": {
        "batters": ["David Warner", "Jake Fraser-McGurk", "Rishabh Pant", "Tristan Stubbs", "Axar Patel", "Abishek Porel"],
        "bowlers": ["Kuldeep Yadav", "Khaleel Ahmed", "Mukesh Kumar", "Axar Patel", "Anrich Nortje"],
    },
    "Punjab Kings": {
        "batters": ["Shikhar Dhawan", "Jonny Bairstow", "Prabhsimran Singh", "Liam Livingstone", "Shashank Singh", "Jitesh Sharma"],
        "bowlers": ["Arshdeep Singh", "Kagiso Rabada", "Harshal Patel", "Rahul Chahar", "Sam Curran"],
    },
    "Gujarat Titans": {
        "batters": ["Shubman Gill", "Sai Sudharsan", "Wriddhiman Saha", "David Miller", "Rahul Tewatia", "Rashid Khan"],
        "bowlers": ["Rashid Khan", "Mohammed Shami", "Mohit Sharma", "Noor Ahmad", "Umesh Yadav"],
    },
    "Lucknow Super Giants": {
        "batters": ["KL Rahul", "Quinton de Kock", "Nicholas Pooran", "Marcus Stoinis", "Ayush Badoni", "Krunal Pandya"],
        "bowlers": ["Ravi Bishnoi", "Mayank Yadav", "Naveen-ul-Haq", "Mohsin Khan", "Krunal Pandya"],
    },
}

DISMISSAL_KINDS = ["caught", "bowled", "lbw", "run out", "stumped", "caught and bowled"]


def _phase_for_over(over: int) -> str:
    if over <= 6:
        return "Powerplay"
    if over <= 15:
        return "Middle"
    return "Death"


def _shot_geometry(rng: np.random.Generator, runs: int, is_wicket: bool) -> tuple[float, float, float]:
    """Return (angle_deg, distance_m, elevation_deg) for 3D stadium wagon wheel."""
    angle = float(rng.uniform(0, 360))
    if is_wicket:
        return round(angle, 1), round(float(rng.uniform(2, 22)), 1), round(float(rng.uniform(5, 38)), 1)
    if runs == 6:
        return round(angle, 1), round(float(rng.uniform(74, 102)), 1), round(float(rng.uniform(28, 48)), 1)
    if runs == 4:
        return round(angle, 1), round(float(rng.uniform(66, 76)), 1), round(float(rng.uniform(2, 16)), 1)
    if runs in (1, 2, 3):
        return round(angle, 1), round(float(rng.uniform(22, 58)), 1), round(float(rng.uniform(4, 24)), 1)
    return round(angle, 1), round(float(rng.uniform(3, 18)), 1), round(float(rng.uniform(1, 10)), 1)


def generate_dataset(seed: int = 42) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Generate matches and ball-by-ball deliveries DataFrames."""
    rng = np.random.default_rng(seed)
    seasons = [2022, 2023, 2024, 2025]

    matches_rows = []
    deliveries_rows = []
    match_id = 1001

    for season in seasons:
        # 30 curated league + playoff matches per season = 120 matches
        pairings = []
        for i in range(len(TEAMS)):
            for j in range(i + 1, len(TEAMS)):
                pairings.append((TEAMS[i], TEAMS[j]))
        rng.shuffle(pairings)
        selected_pairings = pairings[:30]

        for idx, (team1, team2) in enumerate(selected_pairings):
            venue, city, chase_bias = VENUES[(idx + season) % len(VENUES)]
            toss_winner = team1 if rng.random() < 0.5 else team2
            toss_decision = "field" if rng.random() < 0.68 else "bat"

            if toss_decision == "bat":
                bat_first, bat_second = toss_winner, (team2 if toss_winner == team1 else team1)
            else:
                bat_second, bat_first = toss_winner, (team2 if toss_winner == team1 else team1)

            innings_totals = {1: 0, 2: 0}
            innings_wickets = {1: 0, 2: 0}
            player_points: dict[str, float] = {}

            # Simulate 2 innings
            for inning, (bat_team, bowl_team) in [(1, (bat_first, bat_second)), (2, (bat_second, bat_first))]:
                batters = ROSTERS[bat_team]["batters"]
                bowlers = ROSTERS[bowl_team]["bowlers"]
                striker_idx = 0
                non_striker_idx = 1
                wickets = 0
                total_score = 0
                target = innings_totals[1] + 1 if inning == 2 else None

                # Slight chasing advantage on high-scoring venues
                scoring_boost = 1.06 if (inning == 2 and rng.random() < chase_bias) else 1.0

                for over in range(1, 21):
                    if wickets >= 10 or (target is not None and total_score >= target):
                        break
                    phase = _phase_for_over(over)
                    bowler = bowlers[(over - 1) % len(bowlers)]

                    for ball in range(1, 7):
                        if wickets >= 10 or (target is not None and total_score >= target):
                            break

                        batter = batters[min(striker_idx, len(batters) - 1)]

                        # Phase-dependent outcome probabilities: [0, 1, 2, 3, 4, 6, W]
                        if phase == "Powerplay":
                            probs = np.array([0.34, 0.31, 0.08, 0.01, 0.14, 0.07, 0.05])
                        elif phase == "Middle":
                            probs = np.array([0.30, 0.39, 0.10, 0.02, 0.09, 0.05, 0.05])
                        else:
                            probs = np.array([0.23, 0.28, 0.11, 0.02, 0.14, 0.13, 0.09])

                        if scoring_boost > 1.0:
                            probs[4] += 0.02
                            probs[5] += 0.02
                            probs[0] -= 0.04

                        probs = probs / probs.sum()
                        outcome = rng.choice(["0", "1", "2", "3", "4", "6", "W"], p=probs)

                        is_wicket = 1 if outcome == "W" else 0
                        batsman_runs = 0 if is_wicket else int(outcome)
                        extra_runs = 1 if (not is_wicket and rng.random() < 0.04) else 0
                        ball_total = batsman_runs + extra_runs

                        total_score += ball_total
                        dismissal_kind = str(rng.choice(DISMISSAL_KINDS)) if is_wicket else ""
                        angle, dist, elev = _shot_geometry(rng, batsman_runs, bool(is_wicket))

                        deliveries_rows.append(
                            {
                                "match_id": match_id,
                                "season": season,
                                "inning": inning,
                                "batting_team": bat_team,
                                "bowling_team": bowl_team,
                                "over": over,
                                "ball": ball,
                                "batter": batter,
                                "bowler": bowler,
                                "batsman_runs": batsman_runs,
                                "extra_runs": extra_runs,
                                "total_runs": ball_total,
                                "is_wicket": is_wicket,
                                "dismissal_kind": dismissal_kind,
                                "phase": phase,
                                "shot_angle_deg": angle,
                                "shot_distance_m": dist,
                                "shot_elevation_deg": elev,
                            }
                        )

                        player_points[batter] = player_points.get(batter, 0.0) + batsman_runs * 1.0
                        if is_wicket:
                            wickets += 1
                            player_points[bowler] = player_points.get(bowler, 0.0) + 25.0
                            striker_idx = max(striker_idx, non_striker_idx) + 1
                        elif batsman_runs in (1, 3):
                            striker_idx, non_striker_idx = non_striker_idx, striker_idx

                    # Rotate strike at end of over
                    striker_idx, non_striker_idx = non_striker_idx, striker_idx

                innings_totals[inning] = total_score
                innings_wickets[inning] = wickets

            if innings_totals[1] > innings_totals[2]:
                winner = bat_first
                win_by_runs = innings_totals[1] - innings_totals[2]
                win_by_wickets = 0
            elif innings_totals[2] > innings_totals[1]:
                winner = bat_second
                win_by_runs = 0
                win_by_wickets = max(1, 10 - innings_wickets[2])
            else:
                winner = bat_second
                win_by_runs = 0
                win_by_wickets = 1

            potm = max(player_points.items(), key=lambda kv: kv[1])[0] if player_points else ROSTERS[winner]["batters"][0]
            day = 1 + (idx % 28)
            month = 3 + (idx // 10)
            match_date = f"{season}-{month:02d}-{day:02d}"

            matches_rows.append(
                {
                    "match_id": match_id,
                    "season": season,
                    "date": match_date,
                    "venue": venue,
                    "city": city,
                    "team1": bat_first,
                    "team2": bat_second,
                    "toss_winner": toss_winner,
                    "toss_decision": toss_decision,
                    "winner": winner,
                    "win_by_runs": win_by_runs,
                    "win_by_wickets": win_by_wickets,
                    "player_of_match": potm,
                    "team1_score": innings_totals[1],
                    "team2_score": innings_totals[2],
                }
            )
            match_id += 1

    matches_df = pd.DataFrame(matches_rows)
    deliveries_df = pd.DataFrame(deliveries_rows)
    return matches_df, deliveries_df


def build_database(force: bool = False) -> Path:
    """Create CSVs and SQLite database if missing or forced."""
    if DB_PATH.exists() and not force:
        return DB_PATH

    if MATCHES_CSV.exists() and DELIVERIES_CSV.exists() and not force:
        matches_df = pd.read_csv(MATCHES_CSV)
        deliveries_df = pd.read_csv(DELIVERIES_CSV)
    else:
        matches_df, deliveries_df = generate_dataset()
        matches_df.to_csv(MATCHES_CSV, index=False)
        deliveries_df.to_csv(DELIVERIES_CSV, index=False)

    with sqlite3.connect(DB_PATH) as conn:
        matches_df.to_sql("matches", conn, if_exists="replace", index=False)
        deliveries_df.to_sql("deliveries", conn, if_exists="replace", index=False)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_matches_season ON matches(season)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_deliveries_match ON deliveries(match_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_deliveries_batter ON deliveries(batter)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_deliveries_bowler ON deliveries(bowler)")
        conn.commit()

    return DB_PATH


if __name__ == "__main__":
    db_file = build_database(force=True)
    with sqlite3.connect(db_file) as conn:
        m_cnt = conn.execute("SELECT COUNT(*) FROM matches").fetchone()[0]
        d_cnt = conn.execute("SELECT COUNT(*) FROM deliveries").fetchone()[0]
    print(f"Built {db_file} -> matches={m_cnt}, deliveries={d_cnt}")
