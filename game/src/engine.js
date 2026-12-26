// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Bot interface: a bot is { id, name, bid(state) } where bid returns an
// integer bid in points, or null to pass. See botInterfaceExample below.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 0; // seat 0 wins equal bids, always

export function hashSeedText(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seedNumber) {
  let a = seedNumber >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 orders of a duel: size 1-5 capacity, ceiling 8-28 points.
export function generateOrders(seed) {
  const rng = makeRng(hashSeedText("orders:" + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

function clampBid(state, wanted) {
  const low = state.cost + 1;
  if (low > state.ceiling) return null;
  return Math.max(low, Math.min(state.ceiling, Math.round(wanted)));
}

// --- Built-in deterministic bots -------------------------------------------
export const BUILT_IN_BOTS = [
  {
    id: "sprint",
    name: "Sprint",
    version: "1.0",
    color: "#0e7c86",
    tagline: "Bids cost+1 to win volume",
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      return clampBid(state, state.cost + 1);
    },
  },
  {
    id: "marge",
    name: "Marge",
    version: "1.0",
    color: "#c2510a",
    tagline: "Bids high, keeps most of the ceiling",
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      const span = state.ceiling - state.cost;
      if (span < 4) return null; // margin too thin, pass
      return clampBid(state, state.cost + Math.ceil(span * 0.78));
    },
  },
  {
    id: "taktik-v1",
    name: "Taktik",
    version: "1.0",
    color: "#5b4bc4",
    tagline: "Adapts to capacity left and orders left",
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      const span = state.ceiling - state.cost;
      if (span < 2) return null;
      const pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
      const share = pressure > 1.1 ? 0.3 : pressure > 0.7 ? 0.45 : 0.62;
      return clampBid(state, state.cost + Math.max(1, Math.round(span * share)));
    },
  },
  {
    id: "taktik-v2",
    name: "Taktik",
    version: "2.0",
    color: "#9333a6",
    tagline: "v2: firmer margin, guards capacity late",
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      const span = state.ceiling - state.cost;
      if (span < 2) return null;
      const late = state.orderIndex >= 20;
      if (late && state.size >= 4 && span < 7) return null;
      const pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
      let share = pressure > 1.1 ? 0.42 : pressure > 0.7 ? 0.52 : 0.66;
      if (state.size <= 2) share *= 0.9; // small orders: bid a touch leaner
      return clampBid(state, state.cost + Math.max(1, Math.round(span * share)));
    },
  },
  {
    id: "zufall-fix",
    name: "Zufall-fix",
    version: "1.0",
    color: "#8a6d00",
    tagline: "Seeded pseudo-random bids, same every replay",
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      if (state.random < 0.14) return null;
      const span = state.ceiling - state.cost;
      if (span < 1) return null;
      return clampBid(state, state.cost + 1 + Math.floor(state.random * span));
    },
  },
  {
    id: "sparsam",
    name: "Sparsam",
    version: "1.0",
    color: "#2e7d32",
    tagline: "Only small orders, mid bids, never wastes capacity",
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      if (state.size > 3 && state.ordersLeft > 6) return null;
      const span = state.ceiling - state.cost;
      if (span < 3) return null;
      return clampBid(state, state.cost + Math.ceil(span * 0.5));
    },
  },
];

export function botById(id) {
  const bot = BUILT_IN_BOTS.find((b) => b.id === id);
  if (!bot) throw new Error("unknown bot: " + id);
  return bot;
}

export function botLabel(bot) {
  return bot.name + " v" + bot.version;
}

// Why a bid counts or not, in plain words for the replay screen.
export function judgeBid(bid, state) {
  if (bid === null || bid === undefined) return { valid: false, why: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, why: "not an integer" };
  if (state.capacityLeft < state.size)
    return { valid: false, why: "not enough capacity left" };
  if (bid <= state.cost)
    return { valid: false, why: "bid " + bid + " is not above cost " + state.cost };
  if (bid > state.ceiling)
    return { valid: false, why: "bid " + bid + " is above ceiling " + state.ceiling };
  return { valid: true, why: "valid bid" };
}

function visibleState(bot, seat, half, order, capacityLeft, score, seed) {
  return {
    botId: bot.id,
    seat,
    half,
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.size * COST_PER_UNIT,
    capacityLeft,
    score,
    seed: String(seed),
    random: makeRng(
      hashSeedText(seed + "|" + bot.id + "|" + half + "|" + order.index)
    )(),
  };
}

// One playing of the order sequence. seatBots[0] sits in seat 0 (priority).
function playHalf(seed, orders, seatBots, half) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const states = seatBots.map((bot, seat) =>
      visibleState(bot, seat, half, order, capacity[seat], score[seat], seed)
    );
    const bids = seatBots.map((bot, seat) => {
      const raw = bot.bid(states[seat]);
      return raw === undefined ? null : raw;
    });
    const verdicts = bids.map((bid, seat) => judgeBid(bid, states[seat]));
    let winnerSeat = null;
    let reason;
    const validSeats = [0, 1].filter((seat) => verdicts[seat].valid);
    if (validSeats.length === 0) {
      reason = "No valid bid — order goes to nobody.";
    } else if (validSeats.length === 1) {
      winnerSeat = validSeats[0];
      reason =
        botLabel(seatBots[winnerSeat]) +
        " wins: the only valid bid (" +
        bids[winnerSeat] +
        ").";
    } else if (bids[0] === bids[1]) {
      winnerSeat = SEAT_PRIORITY;
      reason =
        "Equal bids " + bids[0] + " — seat " + SEAT_PRIORITY +
        " priority gives it to " + botLabel(seatBots[winnerSeat]) + ".";
    } else {
      winnerSeat = bids[0] < bids[1] ? 0 : 1;
      reason =
        botLabel(seatBots[winnerSeat]) + " wins: lowest valid bid " +
        bids[winnerSeat] + " beats " + bids[1 - winnerSeat] + ".";
    }
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - order.size * COST_PER_UNIT;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    rows.push({
      half,
      order: order.index + 1,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.size * COST_PER_UNIT,
      seatBotIds: seatBots.map((b) => b.id),
      bids,
      bidNotes: verdicts.map((v) => v.why),
      winnerSeat,
      winnerId: winnerSeat === null ? null : seatBots[winnerSeat].id,
      profit,
      reason,
      capacityAfter: capacity.slice(),
      scoreAfter: score.slice(),
    });
  }
  return { rows, score, capacity };
}

// A full duel: same 30 orders twice, seats swapped, capacity reset to 24.
export function runDuel(botAId, botBId, seed) {
  const botA = botById(botAId);
  const botB = botById(botBId);
  const orders = generateOrders(seed);
  const first = playHalf(seed, orders, [botA, botB], 1);
  const second = playHalf(seed, orders, [botB, botA], 2);
  const totalA = first.score[0] + second.score[1];
  const totalB = first.score[1] + second.score[0];
  const duel = {
    game: "BotArena",
    version: 1,
    seed: String(seed),
    botA: botAId,
    botB: botBId,
    seatPriority: SEAT_PRIORITY,
    orders,
    halves: [first.rows, second.rows],
    halfScores: [
      { botA: first.score[0], botB: first.score[1] },
      { botA: second.score[1], botB: second.score[0] },
    ],
    totals: { botA: totalA, botB: totalB },
    winnerId: totalA === totalB ? null : totalA > totalB ? botAId : botBId,
  };
  duel.hash = duelLogHash(duel);
  return duel;
}

export function canonicalDuelLog(duel) {
  const slim = {
    seed: duel.seed,
    botA: duel.botA,
    botB: duel.botB,
    orders: duel.orders,
    rows: duel.halves.flat().map((r) => [
      r.half, r.order, r.bids, r.winnerId, r.profit,
      r.capacityAfter, r.scoreAfter,
    ]),
    totals: duel.totals,
  };
  return JSON.stringify(slim);
}

// Short readable hash of the whole duel log (cyrb53, hex).
export function duelLogHash(duel) {
  const text = canonicalDuelLog(duel);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return n.toString(16).padStart(13, "0");
}

// --- Leaderboard: round-robin, each pair in both seat orders --------------
export function runLeaderboard(seed) {
  const table = new Map(
    BUILT_IN_BOTS.map((b) => [
      b.id,
      { botId: b.id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0 },
    ])
  );
  const matches = [];
  for (let i = 0; i < BUILT_IN_BOTS.length; i++) {
    for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
      const a = BUILT_IN_BOTS[i].id;
      const b = BUILT_IN_BOTS[j].id;
      // runDuel already plays both seat orders (two halves).
      const duel = runDuel(a, b, seed + ":" + a + "-vs-" + b);
      matches.push({
        botA: a, botB: b, seed: duel.seed, hash: duel.hash,
        totalA: duel.totals.botA, totalB: duel.totals.botB, winnerId: duel.winnerId,
      });
      const rowA = table.get(a);
      const rowB = table.get(b);
      rowA.played++; rowB.played++;
      rowA.scoreSum += duel.totals.botA;
      rowB.scoreSum += duel.totals.botB;
      if (duel.winnerId === null) {
        rowA.draws++; rowB.draws++; rowA.points += 1; rowB.points += 1;
      } else if (duel.winnerId === a) {
        rowA.wins++; rowB.losses++; rowA.points += 3;
      } else {
        rowB.wins++; rowA.losses++; rowB.points += 3;
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, averageScore: r.scoreSum / Math.max(1, r.played) }))
    .sort((x, y) => y.points - x.points || y.averageScore - x.averageScore);
  return { seed: String(seed), rows, matches };
}

// --- Version comparison -----------------------------------------------------
export function compareBotVersions(versionXId, versionYId, opponentIds, seeds) {
  const runs = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  for (const opponentId of opponentIds) {
    for (const seed of seeds) {
      const duelX = runDuel(versionXId, opponentId, seed);
      const duelY = runDuel(versionYId, opponentId, seed);
      totalX += duelX.totals.botA;
      totalY += duelY.totals.botA;
      runs.push({
        opponentId, seed: String(seed),
        scoreX: duelX.totals.botA, scoreY: duelY.totals.botA,
        oppScoreX: duelX.totals.botB, oppScoreY: duelY.totals.botB,
        hashX: duelX.hash, hashY: duelY.hash,
      });
      const rowsX = duelX.halves.flat();
      const rowsY = duelY.halves.flat();
      for (let k = 0; k < rowsX.length; k++) {
        const rx = rowsX[k];
        const ry = rowsY[k];
        const outcomeX = rx.winnerId === versionXId ? "won" : rx.winnerId === null ? "nobody" : "lost";
        const outcomeY = ry.winnerId === versionYId ? "won" : ry.winnerId === null ? "nobody" : "lost";
        if (outcomeX !== outcomeY || rx.profit !== ry.profit) {
          changedOrders.push({
            opponentId, seed: String(seed), half: rx.half, order: rx.order,
            size: rx.size, ceiling: rx.ceiling,
            bidX: rx.bids[rx.seatBotIds.indexOf(versionXId)],
            bidY: ry.bids[ry.seatBotIds.indexOf(versionYId)],
            outcomeX, outcomeY,
            profitX: outcomeX === "won" ? rx.profit : 0,
            profitY: outcomeY === "won" ? ry.profit : 0,
          });
        }
      }
    }
  }
  return {
    versionXId, versionYId, opponentIds, seeds: seeds.map(String),
    runs, changedOrders, totalX, totalY, difference: totalY - totalX,
  };
}

// --- Developer page: export / import a full duel log as JSON --------------
export function exportDuelLogJSON(duel) {
  return JSON.stringify(duel, null, 2);
}

export function importDuelLogJSON(text) {
  const duel = JSON.parse(text);
  if (!duel || duel.game !== "BotArena") throw new Error("not a BotArena duel log");
  if (!Array.isArray(duel.orders) || duel.orders.length !== ORDERS_PER_DUEL)
    throw new Error("duel log must hold exactly 30 orders");
  if (!Array.isArray(duel.halves) || duel.halves.length !== 2)
    throw new Error("duel log must hold two halves (seats swapped)");
  for (const half of duel.halves) {
    if (!Array.isArray(half) || half.length !== ORDERS_PER_DUEL)
      throw new Error("each half must hold 30 order rows");
  }
  botById(duel.botA);
  botById(duel.botB);
  const recomputed = duelLogHash(duel);
  if (duel.hash && duel.hash !== recomputed)
    throw new Error("hash mismatch: log says " + duel.hash + ", recomputed " + recomputed);
  duel.hash = recomputed;
  return duel;
}

export const botInterfaceExample = [
  "// A bot is a plain object with a bid(state) function.",
  "// state: { orderIndex, ordersLeft, size, ceiling, cost,",
  "//          capacityLeft, score, seat, half, seed, random }",
  "// Return an integer bid in points, or null to pass.",
  "// A bid counts only if cost < bid <= ceiling and",
  "// capacityLeft >= size. Lowest valid bid wins;",
  "// seat 0 wins equal bids. Winner earns bid - cost.",
  "export const myBot = {",
  "  id: 'my-bot', name: 'MyBot', version: '1.0',",
  "  bid(state) {",
  "    if (state.capacityLeft < state.size) return null;",
  "    return state.cost + 2 <= state.ceiling",
  "      ? state.cost + 2 : null;",
  "  },",
  "};",
].join("\n");
