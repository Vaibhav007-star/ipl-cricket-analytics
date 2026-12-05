import { Stadium3D } from "/static/stadium3d.js";

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  season: "",
  team: "",
  batter: "",
  outcome: "boundaries",
  autoRotate: !motionQuery.matches,
  lastSqlResult: null,
};

const charts = {};
let stadium = null;

const qs = (id) => document.getElementById(id);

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

function announceStatus(msg) {
  qs("liveStatus").textContent = msg;
}

function renderShotDetail(shot) {
  const card = qs("selectedShotCard");
  card.replaceChildren();

  const h4 = document.createElement("h4");
  h4.textContent = `${shot.batter} (${shot.team})`;
  card.appendChild(h4);

  const label = shot.is_wicket ? "WICKET" : `${shot.runs} Run${shot.runs === 1 ? "" : "s"}`;
  const rows = [
    ["Outcome", label],
    ["Bowler", shot.bowler],
    ["Over", `${shot.over}.${shot.ball} (${shot.phase})`],
    ["Season", `IPL ${shot.season}`],
    ["Distance", `${shot.distance_m} m`],
    ["Peak Height", `${shot.peak_y} m`],
  ];

  rows.forEach(([k, v]) => {
    const div = document.createElement("div");
    div.className = "shot-kv";
    const sp = document.createElement("span");
    sp.textContent = k;
    const b = document.createElement("b");
    b.textContent = v;
    div.append(sp, b);
    card.appendChild(div);
  });
}

function renderActiveFilters() {
  const container = qs("activeFilters");
  const row = qs("activeFiltersRow");
  container.replaceChildren();

  const entries = [
    { key: "season", label: "Season", value: state.season ? `IPL ${state.season}` : "", elId: "seasonFilter" },
    { key: "team", label: "Franchise", value: state.team, elId: "teamFilter" },
  ].filter((e) => Boolean(e.value));

  if (!entries.length) {
    row.classList.add("hidden");
  } else {
    row.classList.remove("hidden");
    entries.forEach((entry) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-chip";
      btn.setAttribute("aria-label", `Remove ${entry.label} ${entry.value} filter`);
      btn.textContent = `${entry.label}: ${entry.value} ×`;
      btn.addEventListener("click", () => {
        state[entry.key] = "";
        qs(entry.elId).value = "";
        refreshDashboard();
      });
      container.appendChild(btn);
    });
  }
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

  if (!state.season && !state.team && data.total_matches) {
    qs("heroMatchCount").textContent = `${data.total_matches.toLocaleString()} Matches`;
  }
  announceStatus(`Showing ${data.total_matches.toLocaleString()} matches, ${data.total_runs.toLocaleString()} runs.`);
}

function renderShotsTable(shots) {
  const tbody = qs("shotsTableBody");
  tbody.replaceChildren();

  shots.forEach((s) => {
    const tr = document.createElement("tr");
    const outcome = s.is_wicket ? "Wicket" : `${s.runs} Run${s.runs === 1 ? "" : "s"}`;
    const cells = [s.batter, s.team, s.bowler, `IPL ${s.season}`, `${s.over}.${s.ball}`, s.phase, outcome, `${s.distance_m}m`];
    cells.forEach((val, idx) => {
      const el = document.createElement(idx === 0 ? "th" : "td");
      if (idx === 0) el.scope = "row";
      el.textContent = val;
      tr.appendChild(el);
    });
    tbody.appendChild(tr);
  });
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

  stadium?.setShots(data.shots);
  renderShotsTable(data.shots);
}

function makeVerticalGradient(ctx, topColor, bottomColor) {
  const grad = ctx.createLinearGradient(0, 0, 0, 280);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  return grad;
}

const TOOLTIP_STYLE = {
  backgroundColor: "rgba(4, 8, 15, 0.94)",
  borderColor: "rgba(255, 255, 255, 0.14)",
  borderWidth: 1,
  titleColor: "#f8fafc",
  bodyColor: "#cbd5e1",
  padding: 10,
  cornerRadius: 10,
};

function upsertChart(key, canvasId, configBuilder) {
  if (charts[key]) charts[key].destroy();
  const ctx = qs(canvasId).getContext("2d");
  charts[key] = new Chart(ctx, configBuilder(ctx));
}

function populateTable(tbodyId, rowsData) {
  const tbody = qs(tbodyId);
  tbody.replaceChildren();
  rowsData.forEach((cols) => {
    const tr = document.createElement("tr");
    cols.forEach((val, idx) => {
      const td = document.createElement(idx === 1 ? "th" : "td");
      if (idx === 1) td.scope = "row";
      td.textContent = String(val);
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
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

  const anim = motionQuery.matches ? false : { duration: 350 };
  const standings = standingsRes.standings;

  upsertChart("team", "teamChart", (ctx) => ({
    type: "bar",
    data: {
      labels: standings.map((s) => s.short),
      datasets: [
        {
          label: "Win %",
          data: standings.map((s) => s.win_pct),
          backgroundColor: makeVerticalGradient(ctx, "rgba(16, 185, 129, 0.85)", "rgba(16, 185, 129, 0.18)"),
          borderRadius: 7,
          yAxisID: "y",
        },
        {
          label: "Avg Score",
          data: standings.map((s) => s.avg_score),
          type: "line",
          borderColor: "#fbbf24",
          backgroundColor: "#fbbf24",
          borderWidth: 2.5,
          pointRadius: 3.5,
          tension: 0.35,
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      plugins: { legend: { labels: { color: "#cbd5e1" } }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.04)" } },
        y: { position: "left", ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } },
        y1: { position: "right", ticks: { color: "#fbbf24" }, grid: { drawOnChartArea: false } },
      },
    },
  }));

  const phases = phasesRes.phases;
  upsertChart("phase", "phaseChart", () => ({
    type: "bar",
    data: {
      labels: phases.map((p) => p.phase),
      datasets: [
        {
          label: "Run Rate (RPO)",
          data: phases.map((p) => p.run_rate),
          backgroundColor: ["rgba(56, 189, 248, 0.85)", "rgba(16, 185, 129, 0.85)", "rgba(245, 158, 11, 0.9)"],
          borderRadius: 10,
          barPercentage: 0.55,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      plugins: { legend: { display: false }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#cbd5e1" }, grid: { display: false } },
        y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  }));

  const venues = venuesRes.venues.slice(0, 10);
  upsertChart("venue", "venueChart", () => ({
    type: "bar",
    data: {
      labels: venues.map((v) => v.city),
      datasets: [
        { label: "Avg 1st Inn", data: venues.map((v) => v.avg_1st_score), backgroundColor: "#38bdf8", borderRadius: 5 },
        { label: "Chase Win %", data: venues.map((v) => v.chase_win_pct), backgroundColor: "#10b981", borderRadius: 5 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      plugins: { legend: { labels: { color: "#cbd5e1" } }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
        y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  }));

  upsertChart("toss", "tossChart", () => ({
    type: "doughnut",
    data: {
      labels: ["Field First", "Bat First"],
      datasets: [
        {
          data: [tossRes.field_count, tossRes.bat_count],
          backgroundColor: ["#10b981", "#fbbf24"],
          borderColor: "#0c1522",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      cutout: "62%",
      plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1" } }, tooltip: TOOLTIP_STYLE },
    },
  }));
  qs("tossSummary").textContent = `Toss winners won ${tossRes.toss_win_match_win_pct}% of matches (Fielding: ${tossRes.field_win_pct}% · Batting: ${tossRes.bat_win_pct}%)`;

  populateTable(
    "battersTableBody",
    battersRes.batters.map((b, i) => [i + 1, b.batter, b.team, b.runs.toLocaleString(), b.strike_rate, `${b.fours} / ${b.sixes}`])
  );
  populateTable(
    "bowlersTableBody",
    bowlersRes.bowlers.map((b, i) => [i + 1, b.bowler, b.team, b.wickets, b.economy, `${b.dot_pct}%`])
  );
  populateTable(
    "standingsTableBody",
    standings.map((s, i) => [i + 1, `${s.team} (${s.short})`, s.played, s.won, s.lost, `${s.win_pct}%`, s.avg_score, s.avg_conceded, s.points])
  );
}

async function runCustomSql() {
  const errBox = qs("sqlError");
  const statusEl = qs("sqlStatus");
  const exportBtn = qs("exportSqlCsvBtn");
  errBox.classList.add("hidden");
  statusEl.textContent = "Running query…";

  try {
    const res = await fetchJSON("/api/sql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: qs("sqlInput").value }),
    });
    state.lastSqlResult = res;

    const head = qs("sqlResultHead");
    const body = qs("sqlResultBody");
    head.replaceChildren();
    body.replaceChildren();

    const hRow = document.createElement("tr");
    res.columns.forEach((c) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = c;
      hRow.appendChild(th);
    });
    head.appendChild(hRow);

    res.rows.forEach((r) => {
      const tr = document.createElement("tr");
      res.columns.forEach((c) => {
        const td = document.createElement("td");
        td.textContent = r[c] ?? "—";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });

    exportBtn.disabled = res.rows.length === 0;
    statusEl.textContent = `Showing ${res.rows.length} rows`;
  } catch (e) {
    state.lastSqlResult = null;
    exportBtn.disabled = true;
    errBox.textContent = e.message;
    errBox.classList.remove("hidden");
    statusEl.textContent = "Query error";
  }
}

function exportSqlCsv() {
  const res = state.lastSqlResult;
  if (!res || !res.rows || !res.rows.length) return;
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [res.columns.map(esc).join(","), ...res.rows.map((r) => res.columns.map((c) => esc(r[c])).join(","))];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ipl_sql_results.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function setStadiumMode(isStadium) {
  qs("stadium3dPanel").classList.toggle("hidden", !isStadium);
  qs("shotsTablePanel").classList.toggle("hidden", isStadium);
  qs("btnViewStadium").classList.toggle("is-active", isStadium);
  qs("btnViewStadium").setAttribute("aria-pressed", String(isStadium));
  qs("btnViewShotsTable").classList.toggle("is-active", !isStadium);
  qs("btnViewShotsTable").setAttribute("aria-pressed", String(!isStadium));
}

function resetAllFilters() {
  state.season = "";
  state.team = "";
  qs("seasonFilter").value = "";
  qs("teamFilter").value = "";
  refreshDashboard();
}

async function refreshDashboard() {
  qs("dashboardError").classList.add("hidden");
  renderActiveFilters();
  try {
    await Promise.all([loadOverview(), load3DShots(), loadChartsAndTables()]);
  } catch (e) {
    qs("dashboardErrorText").textContent = `Could not refresh IPL analytics: ${e.message}`;
    qs("dashboardError").classList.remove("hidden");
  }
}

function bindUI() {
  const navBtn = qs("navToggleBtn");
  const navEl = qs("primaryNav");
  navBtn.addEventListener("click", () => {
    const open = navEl.classList.toggle("is-open");
    navBtn.setAttribute("aria-expanded", String(open));
  });
  navEl.querySelectorAll(".nav-link").forEach((l) => l.addEventListener("click", () => {
    navEl.classList.remove("is-open");
    navBtn.setAttribute("aria-expanded", "false");
  }));

  qs("seasonFilter").addEventListener("change", (e) => { state.season = e.target.value; refreshDashboard(); });
  qs("teamFilter").addEventListener("change", (e) => { state.team = e.target.value; refreshDashboard(); });
  qs("resetFiltersBtn").addEventListener("click", resetAllFilters);
  qs("headerResetBtn").addEventListener("click", resetAllFilters);
  qs("footerResetBtn").addEventListener("click", resetAllFilters);
  qs("retryLoadBtn").addEventListener("click", refreshDashboard);

  qs("btnViewStadium").addEventListener("click", () => setStadiumMode(true));
  qs("btnViewShotsTable").addEventListener("click", () => setStadiumMode(false));

  qs("batter3dFilter").addEventListener("change", (e) => { state.batter = e.target.value; load3DShots(); });
  qs("outcome3dFilter").addEventListener("change", (e) => { state.outcome = e.target.value; load3DShots(); });
  qs("btnCamBroadcast").addEventListener("click", () => stadium?.setCameraPreset("broadcast"));
  qs("btnCamBowler").addEventListener("click", () => stadium?.setCameraPreset("bowler"));
  qs("btnCamAerial").addEventListener("click", () => stadium?.setCameraPreset("aerial"));
  qs("btnReplay3d").addEventListener("click", () => stadium?.replayShots());
  qs("btnAutoRotate").addEventListener("click", (e) => {
    state.autoRotate = !state.autoRotate;
    e.currentTarget.classList.toggle("is-active", state.autoRotate);
    e.currentTarget.setAttribute("aria-pressed", String(state.autoRotate));
    e.currentTarget.textContent = state.autoRotate ? "Pause Orbit" : "Auto-Orbit";
    stadium?.setAutoRotate(state.autoRotate);
  });
  qs("btnPrevShot").addEventListener("click", () => stadium?.stepShot(-1));
  qs("btnNextShot").addEventListener("click", () => stadium?.stepShot(1));

  qs("runSqlBtn").addEventListener("click", runCustomSql);
  qs("exportSqlCsvBtn").addEventListener("click", exportSqlCsv);
  qs("sqlInput").addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runCustomSql();
    }
  });

  const presets = Array.from(document.querySelectorAll(".sql-preset"));
  presets.forEach((b) => b.addEventListener("click", () => {
    presets.forEach((p) => p.classList.remove("is-active"));
    b.classList.add("is-active");
    qs("sqlInput").value = b.dataset.sql;
    runCustomSql();
  }));
}

async function init() {
  stadium = new Stadium3D(qs("stadium3dCanvas"), qs("shotTooltip"), renderShotDetail);
  stadium.setAutoRotate(state.autoRotate);
  bindUI();

  try {
    await loadFilters();
    await Promise.all([refreshDashboard(), runCustomSql()]);
  } catch (e) {
    qs("dashboardErrorText").textContent = `Could not initialize IPL dashboard: ${e.message}`;
    qs("dashboardError").classList.remove("hidden");
  }
}

init();
