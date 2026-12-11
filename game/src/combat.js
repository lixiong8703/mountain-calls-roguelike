// combat.js — telegraphed intents and the priced-choice panel. No hidden numbers:
// every legal answer to an ordinary encounter shows its exact cost before you pay it.
import { SOLID, ENEMY_TYPES } from './world.js';
import { counterVerb } from './gear.js';

export const dist = (a, b) => Math.abs(a.x - (b.x ?? b.px)) + Math.abs(a.y - (b.y ?? b.py));
export const tileAt = (s, x, y) => (s.grid[y] && s.grid[y][x]) || '#';
export const enemyAt = (s, x, y) => s.enemies.find((e) => e.x === x && e.y === y && e.hp > 0);
export function lineClear(s, x0, y0, x1, y1) {
  const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
  let x = x0 + dx, y = y0 + dy;
  while (x !== x1 || y !== y1) { if (SOLID.has(tileAt(s, x, y))) return false; x += dx; y += dy; }
  return true;
}
// What will this enemy do next turn if you do nothing? Shown, never hidden.
export function computeIntent(s, e) {
  if (e.hp <= 0 || e.pinned > 0 || e.fleeing > 0) return null;
  const d = dist(e, { x: s.px, y: s.py }), t = ENEMY_TYPES[e.type];
  const aligned = e.x === s.px || e.y === s.py;
  if (e.type === 'crow') {
    if (aligned && d <= 6 && lineClear(s, e.x, e.y, s.px, s.py))
      return { kind: 'SHOOT', dmg: 2, tx: s.px, ty: s.py, text: `SHOOT you for 2 (line is clear)` };
    return { kind: 'WATCH', dmg: 0, text: 'watching — step into its row/column and it shoots' };
  }
  if (e.type === 'goat' && aligned && d >= 2 && d <= 4 && lineClear(s, e.x, e.y, s.px, s.py))
    return { kind: 'CHARGE', dmg: 3, tx: s.px, ty: s.py, text: 'CHARGE you for 3 and knock you back' };
  if (d === 1) return { kind: t.intent, dmg: t.dmg, tx: s.px, ty: s.py,
    text: e.type === 'shade' ? 'GRAB: steal 1 gear use and hurt you 1' : `${t.intent} you for ${t.dmg}` };
  if (d <= 7) return { kind: 'STALK', dmg: 0, text: `stalking closer (${d} away)` };
  return null;
}
export function refreshIntents(s) { for (const e of s.enemies) e.intent = computeIntent(s, e); }
// The enemy whose intent matters most right now (damaging first, then nearest).
export function threat(s) {
  const live = s.enemies.filter((e) => e.hp > 0 && e.intent);
  live.sort((a, b) => (b.intent.dmg - a.intent.dmg) || (dist(a, s) - dist(b, s)));
  return live[0] || null;
}
function shoveOutcome(s, e) {
  const dx = Math.sign(e.x - s.px), dy = Math.sign(e.y - s.py);
  const nx = e.x + dx, ny = e.y + dy, tile = tileAt(s, nx, ny);
  if (tile === ' ') return `SHOVE ${e.name} into the chasm: it dies, its loot is lost${tileAt(s, e.x, e.y) === '=' ? ', and the span cracks behind it' : ''}`;
  if (SOLID.has(tile)) return `SHOVE ${e.name} into rock: stunned, its intent is cancelled`;
  if (tile === '~' || tile === '≈') return `SHOVE ${e.name} onto ice: it slides 3 tiles, intent ruined`;
  if (tile === '*') return `SHOVE ${e.name} into bramble: 2 damage, it is tangled a turn`;
  if (tile === '=') return `SHOVE ${e.name} along the bridge: ground gained, but it still faces you`;
  return `SHOVE ${e.name} back: space bought, its intent may miss`;
}
// THE panel: four priced answers to the current ordinary encounter.
export function choicesNow(s) {
  const e = threat(s);
  if (!e) return ['No threat in reach — walk, loot, read the clue stone (?).'];
  const lines = [];
  const kills = e.hp <= 2;
  const adjacent = dist(e, { x: s.px, y: s.py }) === 1;
  if (adjacent) lines.push(`[F] STRIKE ${e.name} (HP ${e.hp}): ${kills ? 'kills it — its intent dies with it' : `2 damage, it lives and ${e.intent.text}`}`);
  else lines.push(`[F] STRIKE: nothing adjacent — close in and ${e.intent.text}`);
  if (adjacent) lines.push(`[V] ${shoveOutcome(s, e)}`);
  else lines.push(`[V] SHOVE: needs adjacency — the ground here is ${tileAt(s, s.px, s.py) === '=' ? 'a bridge span' : 'open stone'}`);
  const counter = counterVerb(s, e);
  lines.push(counter ? `[gear] ${counter.text}` : `[gear] no carried verb answers ${e.name} — loot first, or pay in HP`);
  // Step: name the safest neighbouring tile and its price.
  let best = null;
  for (const [dx, dy, label] of [[0, -1, 'north'], [0, 1, 'south'], [-1, 0, 'west'], [1, 0, 'east']]) {
    const x = s.px + dx, y = s.py + dy, tile = tileAt(s, x, y);
    if (SOLID.has(tile) || enemyAt(s, x, y)) continue;
    const inLine = s.enemies.some((c) => c.type === 'crow' && c.hp > 0 && (c.x === x || c.y === y) && lineClear(s, c.x, c.y, x, y));
    const price = tile === '*' ? 'bramble bites 1' : tile === '≈' ? 'meltwater bites 1' : inLine ? 'into a crow shot (2)' : 'safe, intent misses';
    const score = price.startsWith('safe') ? 0 : 1;
    if (!best || score < best.score) best = { label, price, score };
  }
  lines.push(best ? `[move] STEP ${best.label}: ${best.price}` : '[move] STEP: boxed in — strike, shove or spend gear');
  return lines;
}
