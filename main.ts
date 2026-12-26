// BotArena entry program (Node 22, standard library only).
// Copies game/ and screenshots/ into /output and writes dossier.json there
// with make.fun's buildDossier, unchanged. Deterministic: two runs write
// byte-identical output. Never deletes /output (it is a mount point).
import { cpSync, mkdirSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.OUTPUT_DIR || "/output";

// Fail loudly on a broken checkout instead of handing in an empty dossier:
// the app shell must exist and the brief wants 3-4 screenshots.
if (!existsSync(join(root, "game", "index.html"))) {
  throw new Error("game/index.html is missing");
}
const shots = readdirSync(join(root, "screenshots"))
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  throw new Error("expected 3-4 screenshots, found " + shots.length);
}

for (const part of ["game", "screenshots"]) {
  const dest = join(out, part);
  if (!existsSync(dest)) mkdirSync(dest, { recursive: true });
  cpSync(join(root, part), dest, { recursive: true, force: true });
}

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, "dossier.json"), dossier);
console.log(
  "BotArena: wrote game/, screenshots/ (" + shots.join(", ") +
  ") and dossier.json (" + dossier.length + " bytes) to " + out
);
