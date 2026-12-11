// main.ts — hand-in program for When the Mountain Calls (Node 22, stdlib only, no network).
// Copies game/ and screenshots/ beside this file to /output and writes
// /output/dossier.json with make.fun's vendored library, unchanged.
// Locally: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(out, { recursive: true });
// Clear stale copies first: reusing an output dir must not leak old files
// (e.g. renamed screenshots) into the dossier. Two runs stay byte-identical.
for (const sub of ['game', 'screenshots']) rmSync(join(out, sub), { recursive: true, force: true });
rmSync(join(out, 'dossier.json'), { force: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = existsSync(join(here, 'screenshots')) ? readdirSync(join(here, 'screenshots')).sort() : [];
  console.log(`dossier.json written; screenshots: ${shots.join(', ')}`);
} catch (err) {
  if (err instanceof DossierError) console.error('dossier refused:', err.message);
  process.exitCode = 1;
}
