# IPL Cricket Analytics — 3D Stadium & EDA Platform

An interactive **Python + Pandas + SQLite + Three.js** cricket analytics dashboard for IPL seasons 2022–2025.

## Features
- **3D Interactive Stadium Wagon Wheel (Three.js)**: Full 3D cricket ground, 22-yard pitch, floodlight towers, animated parabolic shot trajectories color-coded by outcome (6s, 4s, 1–3 runs, wickets), camera presets, and hover/click delivery inspection.
- **Pandas & SQLite EDA Engine**: Season and franchise filters for KPIs, Orange/Purple Cap leaderboards, team standings, phase run rates (Powerplay, Middle, Death), venue chase bias, and toss decision impact.
- **Live Read-Only SQL Explorer**: Execute custom `SELECT` queries directly against `data/ipl_analytics.db` (`matches` and `deliveries` tables) with one-click analytical presets.

## Quick Start
```bash
pip install -r requirements.txt
python app.py
```
Open `http://127.0.0.1:8000` in your browser.

## Run Tests
```bash
pytest -v
```
