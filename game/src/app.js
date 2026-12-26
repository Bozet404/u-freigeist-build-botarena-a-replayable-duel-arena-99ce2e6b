// BotArena screens: arena, replay, leaderboard, version comparison, developer.
// Every screen is driven by the real engine in engine.js — no canned results.
import {
  BUILT_IN_BOTS, botById, botLabel, runDuel, runLeaderboard,
  compareBotVersions, exportDuelLogJSON, importDuelLogJSON,
  botInterfaceExample, START_CAPACITY,
} from "./engine.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function fillBotSelect(el, selectedId) {
  el.innerHTML = BUILT_IN_BOTS.map((b) =>
    `<option value="${b.id}"${b.id === selectedId ? " selected" : ""}>` +
    `${esc(botLabel(b))} — ${esc(b.tagline)}</option>`).join("");
}

// Flattened 60 rows with running totals per named bot (A/B), for stepping.
function duelSteps(duel) {
  const steps = [];
  let totalA = 0;
  let totalB = 0;
  for (const row of duel.halves.flat()) {
    if (row.winnerId === duel.botA) totalA += row.profit;
    if (row.winnerId === duel.botB) totalB += row.profit;
    steps.push({ row, totalA, totalB });
  }
  return steps;
}

function botCard(bot, seat, score, capacity) {
  const pct = Math.round((capacity / START_CAPACITY) * 100);
  return `<div class="botcard" style="border-top:10px solid ${bot.color}">
    <div class="name">${esc(botLabel(bot))}</div>
    <div class="sub">seat ${seat}${seat === 0 ? " · tie priority" : ""} · ${esc(bot.tagline)}</div>
    <div class="bigscore">${score}<span style="font-size:20px"> pts</span></div>
    <div class="capbar"><div class="capfill" style="width:${pct}%;background:${bot.color}"></div></div>
    <div class="captext">capacity left: ${capacity} / ${START_CAPACITY}</div>
  </div>`;
}

// Render one revealed order (cursor = how many of the 60 rows are shown).
function renderStage(el, duel, cursor) {
  const steps = duelSteps(duel);
  const botA = botById(duel.botA);
  const botB = botById(duel.botB);
  if (cursor === 0) {
    el.innerHTML = `<div class="panel"><div class="versus">
      ${botCard(botA, 0, 0, START_CAPACITY)}
      <div class="mid"><div class="orderbox"><div class="ord">Ready</div>
        <div class="nums">30 orders, twice.<br>Press Play or Step.</div></div></div>
      ${botCard(botB, 1, 0, START_CAPACITY)}</div></div>`;
    return;
  }
  const { row, totalA, totalB } = steps[cursor - 1];
  const seatBots = row.seatBotIds.map(botById);
  const capOf = (id) => row.capacityAfter[row.seatBotIds.indexOf(id)];
  const seatOf = (id) => row.seatBotIds.indexOf(id);
  const bidBox = (seat) => {
    const won = row.winnerSeat === seat;
    const bid = row.bids[seat];
    return `<div class="bid${won ? " won" : ""}">
      <div class="who">${esc(botLabel(seatBots[seat]))} · seat ${seat} sealed bid</div>
      <div class="amt">${bid === null ? "PASS" : bid}</div>
      <div class="why">${esc(row.bidNotes[seat])}${won ? ` · earns ${bid} − cost ${row.cost} = <b>+${row.profit} pts</b>, spends ${row.size} capacity` : ""}</div>
    </div>`;
  };
  el.innerHTML = `<div class="panel">
    <div class="versus">
      ${botCard(botA, seatOf(duel.botA), totalA, capOf(duel.botA))}
      <div class="mid"><div class="orderbox">
        <div class="ord">Half ${row.half} of 2 · order ${row.order} / 30</div>
        <div class="nums">needs ${row.size} capacity<br>ceiling ${row.ceiling} pts<br>cost ${row.cost} pts</div>
      </div></div>
      ${botCard(botB, seatOf(duel.botB), totalB, capOf(duel.botB))}
    </div>
    <div class="bidrow">${bidBox(0)}${bidBox(1)}</div>
    <div class="reason">${esc(row.reason)}</div>
  </div>`;
}

function renderTimeline(el, duel, cursor) {
  const rows = duel.halves.flat();
  let html = "";
  for (let half = 0; half < 2; half++) {
    html += `<div class="halflabel">Half ${half + 1} — ${half === 0
      ? esc(botLabel(botById(duel.botA))) + " in seat 0"
      : "seats swapped: " + esc(botLabel(botById(duel.botB))) + " in seat 0"}</div><div class="timeline">`;
    for (let i = 0; i < 30; i++) {
      const idx = half * 30 + i;
      const row = rows[idx];
      let bg = "#efe7d3";
      let mark = "·";
      if (idx < cursor && row.winnerId) {
        bg = botById(row.winnerId).color;
        mark = "+" + row.profit;
      } else if (idx < cursor) {
        bg = "#cfc8b4"; mark = "—";
      }
      const fg = idx < cursor && row.winnerId ? "#fff" : "#17202b";
      html += `<div class="cell${idx === cursor - 1 ? " cur" : ""}" title="order ${row.order}: size ${row.size}, ceiling ${row.ceiling}" style="background:${bg};color:${fg}">${mark}</div>`;
    }
    html += "</div>";
  }
  el.innerHTML = html;
}

function resultText(duel) {
  if (duel.winnerId === null)
    return `Draw ${duel.totals.botA} – ${duel.totals.botB}`;
  return `${botLabel(botById(duel.winnerId))} wins ${duel.totals.botA} – ${duel.totals.botB}`;
}

// --- Arena ------------------------------------------------------------------
const arena = { duel: null, cursor: 0, timer: null };
function arenaDraw() {
  renderStage($("arena-stage"), arena.duel, arena.cursor);
  renderTimeline($("arena-timeline"), arena.duel, arena.cursor);
  $("arena-progress").textContent =
    `order ${arena.cursor} / 60 revealed` +
    (arena.cursor === 60 ? " · duel finished" : "");
  $("arena-result").textContent = arena.cursor === 60 ? resultText(arena.duel) : "";
  $("arena-back").disabled = arena.cursor === 0;
  $("arena-fwd").disabled = arena.cursor === 60;
}
function arenaNew(stepTo) {
  arenaStop();
  arena.duel = runDuel($("arena-a").value, $("arena-b").value, $("arena-seed").value || "arena-42");
  arena.cursor = Math.max(0, Math.min(60, stepTo || 0));
  $("arena-seed-big").textContent = arena.duel.seed;
  $("arena-hash-big").textContent = arena.duel.hash;
  arenaDraw();
}
function arenaStop() {
  if (arena.timer) { clearInterval(arena.timer); arena.timer = null; }
  $("arena-play").textContent = "▶ Play";
}
function arenaPlay() {
  if (arena.timer) { arenaStop(); return; }
  if (arena.cursor >= 60) arena.cursor = 0;
  $("arena-play").textContent = "❚❚ Playing…";
  arena.timer = setInterval(() => {
    if (arena.cursor >= 60) { arenaStop(); return; }
    arena.cursor++;
    arenaDraw();
    if (arena.cursor >= 60) arenaStop();
  }, 650);
}

// --- Replay -----------------------------------------------------------------
const replay = { duel: null, cursor: 1 };
function replayDraw() {
  renderStage($("replay-stage"), replay.duel, replay.cursor);
  renderTimeline($("replay-timeline"), replay.duel, replay.cursor);
  const row = replay.duel.halves.flat()[replay.cursor - 1];
  $("replay-progress").textContent =
    `half ${row.half}, order ${row.order} / 30 · step ${replay.cursor} / 60`;
  $("replay-result").textContent = resultText(replay.duel);
  $("replay-back").disabled = replay.cursor <= 1;
  $("replay-fwd").disabled = replay.cursor >= 60;
}
function replayOpen(duel, stepTo) {
  replay.duel = duel || runDuel(
    $("replay-a").value, $("replay-b").value, $("replay-seed").value || "arena-42");
  replay.cursor = Math.max(1, Math.min(60, stepTo || 1));
  $("replay-seed-big").textContent = replay.duel.seed;
  $("replay-hash-big").textContent = replay.duel.hash;
  replayDraw();
}

// --- Leaderboard ------------------------------------------------------------
function boardRun() {
  const league = runLeaderboard($("board-seed").value || "league-7");
  const head = `<tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>
    <th>League points</th><th>Average score</th></tr>`;
  const body = league.rows.map((r, i) => {
    const bot = botById(r.botId);
    return `<tr class="${i === 0 ? "top" : ""}"><td>${i + 1}</td>
      <td><b style="color:${bot.color}">●</b> ${esc(botLabel(bot))}</td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b>${r.points}</b></td><td>${r.averageScore.toFixed(1)}</td></tr>`;
  }).join("");
  $("board-table").innerHTML =
    `<h2 style="margin:2px 0 10px">Round-robin leaderboard · seed ${esc(league.seed)}</h2>
     <table>${head}${body}</table>`;
  $("board-matches").innerHTML = `<table>
    <tr><th>Match</th><th>Score</th><th>Winner</th><th>Seed</th><th>Log hash</th></tr>` +
    league.matches.map((m) => `<tr>
      <td>${esc(botLabel(botById(m.botA)))} vs ${esc(botLabel(botById(m.botB)))}</td>
      <td><b>${m.totalA} – ${m.totalB}</b></td>
      <td>${m.winnerId ? esc(botLabel(botById(m.winnerId))) : "draw"}</td>
      <td><code>${esc(m.seed)}</code></td><td><code>${esc(m.hash)}</code></td></tr>`).join("") +
    "</table>";
}

// --- Version comparison -----------------------------------------------------
function compareRun() {
  const x = $("cmp-x").value;
  const y = $("cmp-y").value;
  const base = $("cmp-seed").value || "compare-3";
  const opponents = BUILT_IN_BOTS.map((b) => b.id)
    .filter((id) => id !== x && id !== y).slice(0, 3);
  const seeds = [base + "-1", base + "-2", base + "-3"];
  const cmp = compareBotVersions(x, y, opponents, seeds);
  const sign = cmp.difference > 0 ? "+" : "";
  $("cmp-summary").innerHTML = `
    <h2 style="margin:2px 0 8px">${esc(botLabel(botById(x)))} (X) vs ${esc(botLabel(botById(y)))} (Y)</h2>
    <div class="diff">X total ${cmp.totalX} · Y total ${cmp.totalY} ·
      difference <span style="color:${cmp.difference >= 0 ? "var(--good)" : "var(--bad)"}">${sign}${cmp.difference} pts for Y</span></div>
    <p style="font-size:15px">Same three opponents (${opponents.map((id) => esc(botLabel(botById(id)))).join(", ")})
      on the same seeds (${seeds.map(esc).join(", ")}). ${cmp.changedOrders.length} orders changed outcome or profit.</p>
    <table><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>Y score</th><th>Δ (Y−X)</th><th>Log hashes X / Y</th></tr>
    ${cmp.runs.map((r) => `<tr><td>${esc(botLabel(botById(r.opponentId)))}</td>
      <td><code>${esc(r.seed)}</code></td><td>${r.scoreX} (opp ${r.oppScoreX})</td>
      <td>${r.scoreY} (opp ${r.oppScoreY})</td><td><b>${r.scoreY - r.scoreX >= 0 ? "+" : ""}${r.scoreY - r.scoreX}</b></td>
      <td><code>${esc(r.hashX)}</code> / <code>${esc(r.hashY)}</code></td></tr>`).join("")}
    </table>`;
  $("cmp-changed").innerHTML = cmp.changedOrders.length === 0
    ? "<p>No order changed — the two versions played identically on these seeds.</p>"
    : `<table><tr><th>Opponent</th><th>Seed</th><th>Half·order</th><th>Size / ceiling</th>
       <th>X bid → outcome</th><th>Y bid → outcome</th></tr>` +
      cmp.changedOrders.map((c) => `<tr>
        <td>${esc(botLabel(botById(c.opponentId)))}</td><td><code>${esc(c.seed)}</code></td>
        <td>${c.half}·${c.order}</td><td>${c.size} / ${c.ceiling}</td>
        <td>${c.bidX === null ? "PASS" : c.bidX} → ${c.outcomeX}${c.profitX ? " (+" + c.profitX + ")" : ""}</td>
        <td>${c.bidY === null ? "PASS" : c.bidY} → ${c.outcomeY}${c.profitY ? " (+" + c.profitY + ")" : ""}</td>
      </tr>`).join("") + "</table>";
}

// --- Developer --------------------------------------------------------------
function devInit() {
  $("dev-interface").textContent = botInterfaceExample;
  $("dev-bots").innerHTML = "<b>Built-in bots:</b> " + BUILT_IN_BOTS.map((b) =>
    `<span style="color:${b.color}">●</span> ${esc(botLabel(b))} (${esc(b.tagline)})`
  ).join(" · ");
}
function devExport() {
  $("dev-json").value = exportDuelLogJSON(arena.duel);
  $("dev-msg").textContent =
    `Exported duel seed ${arena.duel.seed}, hash ${arena.duel.hash} (${$("dev-json").value.length} chars).`;
}
function devDownload() {
  if (!$("dev-json").value) devExport();
  const blob = new Blob([$("dev-json").value], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "botarena-duel-" + arena.duel.seed + ".json";
  a.click();
  URL.revokeObjectURL(a.href);
  $("dev-msg").textContent = "Downloaded " + a.download;
}
function devImport() {
  try {
    const duel = importDuelLogJSON($("dev-json").value);
    $("replay-a").value = duel.botA;
    $("replay-b").value = duel.botB;
    $("replay-seed").value = duel.seed;
    replayOpen(duel, 1);
    showScreen("replay");
    $("dev-msg").textContent = "Imported and hash-verified: " + duel.hash;
  } catch (err) {
    $("dev-msg").textContent = "Import failed: " + err.message;
  }
}

// --- Tabs + wiring ----------------------------------------------------------
function showScreen(name) {
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("on", b.dataset.screen === name));
  document.querySelectorAll(".screen").forEach((s) =>
    s.classList.toggle("on", s.id === "screen-" + name));
}

function init() {
  fillBotSelect($("arena-a"), "taktik-v2");
  fillBotSelect($("arena-b"), "zufall-fix");
  fillBotSelect($("replay-a"), "taktik-v2");
  fillBotSelect($("replay-b"), "zufall-fix");
  fillBotSelect($("cmp-x"), "taktik-v1");
  fillBotSelect($("cmp-y"), "taktik-v2");

  document.querySelectorAll("#tabs button").forEach((b) =>
    b.addEventListener("click", () => showScreen(b.dataset.screen)));

  $("arena-new").addEventListener("click", () => arenaNew(0));
  $("arena-play").addEventListener("click", arenaPlay);
  $("arena-pause").addEventListener("click", arenaStop);
  $("arena-fwd").addEventListener("click", () => {
    arenaStop(); if (arena.cursor < 60) arena.cursor++; arenaDraw();
  });
  $("arena-back").addEventListener("click", () => {
    arenaStop(); if (arena.cursor > 0) arena.cursor--; arenaDraw();
  });
  $("arena-restart").addEventListener("click", () => arenaNew(0));
  $("arena-a").addEventListener("change", () => arenaNew(0));
  $("arena-b").addEventListener("change", () => arenaNew(0));

  $("replay-open").addEventListener("click", () => replayOpen(null, 1));
  $("replay-fwd").addEventListener("click", () => {
    if (replay.cursor < 60) replay.cursor++; replayDraw();
  });
  $("replay-back").addEventListener("click", () => {
    if (replay.cursor > 1) replay.cursor--; replayDraw();
  });
  $("replay-first").addEventListener("click", () => { replay.cursor = 1; replayDraw(); });
  $("replay-last").addEventListener("click", () => { replay.cursor = 60; replayDraw(); });

  $("board-run").addEventListener("click", boardRun);
  $("cmp-run").addEventListener("click", compareRun);

  $("dev-export").addEventListener("click", devExport);
  $("dev-download").addEventListener("click", devDownload);
  $("dev-import").addEventListener("click", devImport);
  $("dev-file").addEventListener("change", async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    $("dev-json").value = await file.text();
    devImport();
  });

  devInit();
  boardRun();
  compareRun();

  // Deep links (also used for screenshots): ?screen=replay&seed=x&step=17
  const q = new URLSearchParams(location.search);
  if (q.get("seed")) {
    $("arena-seed").value = q.get("seed");
    $("replay-seed").value = q.get("seed");
  }
  if (q.get("a")) { $("arena-a").value = q.get("a"); $("replay-a").value = q.get("a"); }
  if (q.get("b")) { $("arena-b").value = q.get("b"); $("replay-b").value = q.get("b"); }
  const step = parseInt(q.get("step") || "", 10);
  arenaNew(Number.isFinite(step) ? step : 37);
  replayOpen(null, Number.isFinite(step) ? Math.max(1, step) : 44);
  const screen = q.get("screen");
  if (screen && $("screen-" + screen)) showScreen(screen);
}

init();
