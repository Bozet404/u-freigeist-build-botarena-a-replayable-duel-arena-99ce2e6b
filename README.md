# BotArena — replayable sealed-bid duels for autonomous bots

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Bozet404/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Bozet404/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entry for the make.fun bounty
[Build BotArena: a replayable duel arena for autonomous bots](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

Two bot strategies bid on delivery orders in sealed-bid duels. Watch a duel
live, replay a loss order by order from its seed, run a round-robin
leaderboard, and compare two versions of a bot on identical tasks.

## How to open the app

No build step, no network requests, no dependencies. Serve the `game/`
folder with any static file server and open it in desktop Chrome:

```sh
cd game
python3 -m http.server 8000
# then open http://localhost:8000/
```

Deep links work too, e.g. `index.html?screen=replay&seed=arena-42&step=17`.

## The duel rules (exactly as implemented)

- A duel has exactly **30 delivery orders**. Each order needs **1–5 capacity
  units** and has a price ceiling of **8–28 points**.
- Each bot starts each half with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity, then submit one hidden integer bid or pass.
- A bid is valid only if it is **above the bot's cost (3 points per capacity
  unit)**, **not above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids **seat 0 has fixed priority**
  (shown on screen). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with the seats swapped** (capacity
  reset to 24). Higher total wins the duel; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly
  the same duel log. The seed and a short hash of the log are shown big on the
  Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (both halves), with both bids, the
   winner, capacity left and running score visible.
2. **Replay** — open any finished duel from its seed, step every order, and
   read why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), wins/draws/losses, league points (3 per win, 1 per draw) and
   average score, plus every match's seed and log hash.
4. **Version comparison** — bot version X vs version Y against the same three
   opponents on the same seeds, with the total difference and the list of
   orders where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a
   full duel log (import verifies the log hash).

Built-in deterministic bots: **Sprint** (bids low for volume), **Marge**
(bids for margin), **Taktik v1 / v2** (adapt to capacity and orders left),
**Zufall-fix** (seeded pseudo-random) and **Sparsam** (conservative).

## Bot interface

A bot is a JavaScript object with a `bid(state)` function. It receives the
visible state and returns one integer bid in points, or `null` to pass:

```js
export const myBot = {
  id: "my-bot",
  name: "MyBot",
  version: "1.0",
  color: "#336699",
  tagline: "What this bot does",
  bid(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, score, seat, half, seed, random }
    if (state.capacityLeft < state.size) return null; // pass
    return state.cost + 2 <= state.ceiling ? state.cost + 2 : null;
  },
};
```

`state.random` is a deterministic pseudo-random number in [0, 1) derived
from the seed, bot, half and order, so random-looking bots stay replayable.

## How to add a bot

1. Open `game/src/engine.js`.
2. Add your bot object to the `BUILT_IN_BOTS` array (unique `id`).
3. Reload the page — it appears in the Arena, Replay, Leaderboard and
   Version comparison automatically. No build step.

To compare two versions of your bot, give them the same `name` with
different `version` strings (like Taktik v1 / v2) and pick them as X and Y
on the Version comparison screen.

## Repository layout

- `game/index.html` — the app shell (all five screens), no build step.
- `game/src/engine.js` — duel engine, built-in bots, leaderboard, version
  comparison, JSON export/import of duel logs.
- `game/src/app.js` — screen rendering and controls.
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-compare.
- `main.ts` — Node 22 entry program: writes `game/`, `screenshots/` and
  `dossier.json` to `/output` using `vendor/makefun-game.ts` (`buildDossier`,
  make.fun's game library, copied unchanged).
- `LICENSE` — MIT.

## License

MIT — see `LICENSE`. No third-party libraries are used by the app itself.
