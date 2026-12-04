import { Stadium3D } from "/static/stadium3d.js";

const state = {
  season: "",
  team: "",
  batter: "",
  outcome: "boundaries",
  autoRotate: true,
};

const charts = {};
let stadium = null;

function qs(id) {
  return document.getElementById(id);
}

function buildParams(extra = {}) {
  const params = new URLSearchParams();
  if (state.season) params.set("season", state.season);
  if (state.team) params.set("team", state.team);
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, v);
  });
  const s = params.toString();
  return s ? `?${s}` : "";
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Request failed");
  return data;
}

function renderShotDetail(shot) {
  const label = shot.is_wicket ? "WICKET" : `${shot.runs} Run${shot.runs === 1 ? "" : "s"}`;
  qs("selectedShotCard").innerHTML = `
    <h4>${shot.batter} (${shot.team})</h4>
    <p><b>Outcome:</b> ${label}</p>
    <p><b>Bowler:</b> ${shot.bowler}</p>
    <p><b>Over:</b> ${shot.over}.${shot.ball} (${shot.phase})</p>
    <p><b>Season:</b> ${shot.season}</p>
    <p><b>Distance:</b> ${shot.distance_m} m</p>
    <p><b>Peak Height:</b> ${shot.peak_y} m</p>
  `;
}

async function loadFilters() {
  const data = await fetchJSON("/api/filters");
  const seasonSel = qs("seasonFilter");
  data.seasons.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = `IPL ${s}`;
    seasonSel.appendChild(opt);
  });

  const teamSel = qs("teamFilter");
  data.teams.forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = `${t} (${data.team_short[t] || t})`;
    teamSel.appendChild(opt);
  });

  const batterSel = qs("batter3dFilter");
  data.batters.forEach((b) => {
    const opt = document.createElement("option");
    opt.value = b;
    opt.textContent = b;
    batterSel.appendChild(opt);
  });
}

async function loadOverview() {
  const data = await fetchJSON(`/api/overview${buildParams()}`);
  qs("kpiMatches").textContent = data.total_matches.toLocaleString();
  qs("kpiAvg1st").textContent = data.avg_first_innings;
  qs("kpiRuns").textContent = data.total_runs.toLocaleString();
  qs("kpiHighest").textContent = data.highest_team_score;
  qs("kpiSixes").textContent = data.total_sixes.toLocaleString();
  qs("kpiFours").textContent = data.total_fours.toLocaleString();
  qs("kpiWickets").textContent = data.total_wickets.toLocaleString();
  qs("kpiOrangePlayer").textContent = data.orange_cap.player;
  qs("kpiOrangeRuns").textContent = data.orange_cap.runs.toLocaleString();
  qs("kpiPurplePlayer").textContent = data.purple_cap.player;
  qs("kpiPurpleWkts").textContent = data.purple_cap.wickets.toLocaleString();
}

async function load3DShots() {
  const params = buildParams({
    batter: state.batter,
    outcome: state.outcome,
    limit: 160,
  });
  const data = await fetchJSON(`/api/shots-3d${params}`);
  qs("teleTotal").textContent = data.shots.length;
  qs("teleSixes").textContent = data.summary.sixes;
  qs("teleFours").textContent = data.summary.fours;
  qs("teleWickets").textContent = data.summary.wickets;

  if (stadium) {
    stadium.setShots(data.shots);
  }
}

function upsertChart(key, canvasId, config) {
  if (charts[key]) {
    charts[key].destroy();
  }
  const ctx = qs(canvasId).getContext("2d");
  charts[key] = new Chart(ctx, config);
}

async function loadChartsAndTables() {
  const [standingsRes, phasesRes, venuesRes, tossRes, battersRes, bowlersRes] = await Promise.all([
    fetchJSON(`/api/standings${state.season ? `?season=${state.season}` : ""}`),
    fetchJSON(`/api/phases${buildParams()}`),
    fetchJSON(`/api/venues${state.season ? `?season=${state.season}` : ""}`),
    fetchJSON(`/api/toss${state.season ? `?season=${state.season}` : ""}`),
    fetchJSON(`/api/batters${buildParams({ limit: 8 })}`),
    fetchJSON(`/api/bowlers${buildParams({ limit: 8 })}`),
  ]);

  const standings = standingsRes.standings;
  upsertChart("team", "teamChart", {
    type: "bar",
    data: {
      labels: standings.map((s) => s.short),
      datasets: [
        {
          label: "Win %",
          data: standings.map((s) => s.win_pct),
          backgroundColor: "rgba(16, 185, 129, 0.72)",
          borderRadius: 6,
          yAxisID: "y",
        },
        {
          label: "Avg Score",
          data: standings.map((s) => s.avg_score),
          type: "line",
          borderColor: "#f59e0b",
          backgroundColor: "#f59e0b",
          tension: 0.3,
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "#cbd5e1" } } },
      scales: {
        x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } },
        y: { position: "left", ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } },
        y1: { position: "right", ticks: { color: "#f59e0b" }, grid: { drawOnChartArea: false } },
      },
    },
  });

  const phases = phasesRes.phases;
  upsertChart("phase", "phaseChart", {
    type: "bar",
    data: {
      labels: phases.map((p) => p.phase),
      datasets: [
        {
          label: "Run Rate",
          data: phases.map((p) => p.run_rate),
          backgroundColor: ["#38bdf8", "#10b981", "#f59e0b"],
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#cbd5e1" }, grid: { display: false } },
        y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.06)" } },
      },
    },
  });

  const venues = venuesRes.venues;
  upsertChart("venue", "venueChart", {
    type: "bar",
    data: {
      labels: venues.map((v) => v.city),
      datasets: [
        {
          label: "Avg 1st Inn",
          data: venues.map((v) => v.avg_1st_score),
          backgroundColor: "rgba(56, 189, 248, 0.75)",
          borderRadius: 6,
        },
        {
          label: "Chase Win %",
          data: venues.map((v) => v.chase_win_pct),
          backgroundColor: "rgba(245, 158, 11, 0.75)",
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "#cbd5e1" } } },
      scales: {
        x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
        y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.06)" } },
      },
    },
  });

  upsertChart("toss", "tossChart", {
    type: "doughnut",
    data: {
      labels: ["Chose to Field", "Chose to Bat"],
      datasets: [
        {
          data: [tossRes.field_count, tossRes.bat_count],
          backgroundColor: ["#10b981", "#f59e0b"],
          borderColor: "#0d1923",
          borderWidth: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "66%",
      plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1" } } },
    },
  });
  qs("tossSummary").innerHTML = `
    <span>Field Win%: <b>${tossRes.field_win_pct}%</b></span>
    <span>Bat Win%: <b>${tossRes.bat_win_pct}%</b></span>
    <span>Overall Toss->Win: <b>${tossRes.toss_win_match_win_pct}%</b></span>
  `;

  qs("battersTableBody").innerHTML = battersRes.batters
    .map(
      (b) => `<tr>
        <td><b>${b.batter}</b></td>
        <td>${b.team_short}</td>
        <td><b>${b.runs}</b></td>
        <td>${b.strike_rate}</td>
        <td>${b.fours}/${b.sixes}</td>
      </tr>`
    )
    .join("");

  qs("bowlersTableBody").innerHTML = bowlersRes.bowlers
    .map(
      (b) => `<tr>
        <td><b>${b.bowler}</b></td>
        <td>${b.team_short}</td>
        <td><b>${b.wickets}</b></td>
        <td>${b.economy}</td>
        <td>${b.dot_pct}%</td>
      </tr>`
    )
    .join("");

  qs("standingsTableBody").innerHTML = standings
    .map(
      (s) => `<tr>
        <td><b>${s.team}</b></td>
        <td>${s.played}</td>
        <td>${s.won}</td>
        <td>${s.lost}</td>
        <td>${s.win_pct}%</td>
        <td>${s.avg_score}</td>
        <td>${s.avg_conceded}</td>
        <td><b>${s.points}</b></td>
      </tr>`
    )
    .join("");
}

async function runSqlQuery() {
  const errEl = qs("sqlError");
  errEl.classList.add("hidden");
  try {
    const res = await fetchJSON("/api/sql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: qs("sqlInput").value }),
    });
    qs("sqlResultHead").innerHTML = `<tr>${res.columns.map((c) => `<th>${c}</th>`).join("")}</tr>`;
    qs("sqlResultBody").innerHTML = res.rows
      .map((r) => `<tr>${res.columns.map((c) => `<td>${r[c]}</td>`).join("")}</tr>`)
      .join("");
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
}

async function refreshAll() {
  await Promise.all([loadOverview(), loadChartsAndTables(), load3DShots()]);
}

function bindUI() {
  qs("seasonFilter").addEventListener("change", (e) => {
    state.season = e.target.value;
    refreshAll();
  });

  qs("teamFilter").addEventListener("change", (e) => {
    state.team = e.target.value;
    refreshAll();
  });

  qs("resetFiltersBtn").addEventListener("click", () => {
    state.season = "";
    state.team = "";
    state.batter = "";
    state.outcome = "boundaries";
    qs("seasonFilter").value = "";
    qs("teamFilter").value = "";
    qs("batter3dFilter").value = "";
    qs("outcome3dFilter").value = "boundaries";
    refreshAll();
  });

  qs("batter3dFilter").addEventListener("change", (e) => {
    state.batter = e.target.value;
    load3DShots();
  });

  qs("outcome3dFilter").addEventListener("change", (e) => {
    state.outcome = e.target.value;
    load3DShots();
  });

  qs("btnCamBroadcast").addEventListener("click", () => stadium?.setCameraPreset("broadcast"));
  qs("btnCamAerial").addEventListener("click", () => stadium?.setCameraPreset("aerial"));
  qs("btnReplay3d").addEventListener("click", () => stadium?.replay());
  qs("btnAutoRotate").addEventListener("click", (e) => {
    state.autoRotate = !state.autoRotate;
    e.target.classList.toggle("active", state.autoRotate);
    stadium?.setAutoRotate(state.autoRotate);
  });

  qs("runSqlBtn").addEventListener("click", runSqlQuery);
  document.querySelectorAll(".sql-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      qs("sqlInput").value = btn.dataset.sql;
      runSqlQuery();
    });
  });
}

async function init() {
  stadium = new Stadium3D(qs("stadium3dCanvas"), qs("shotTooltip"), renderShotDetail);
  bindUI();
  await loadFilters();
  await Promise.all([refreshAll(), runSqlQuery()]);
}

init();
