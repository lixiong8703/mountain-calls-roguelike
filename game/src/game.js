// game.js — run state and turn rules: move, strike, shove, spend gear, quest, return, death.
import { generate, transformReturn, regionAt, SOLID, QUESTS } from './world.js';
import { GEAR, addGear, spendGear, packCount, PACK_CAP } from './gear.js';
import { tileAt, enemyAt, refreshIntents, dist } from './combat.js';
import { makeRng } from './rng.js';

export function createGame(seed) {
  const w = generate(seed);
  const s = {
    seed: String(seed), grid: w.grid, questKind: w.questKind, clue: w.clue,
    clueStone: w.clueStone, shrine: w.shrine, changedRegion: w.changedRegion,
    loot: w.loot, enemies: w.enemies, px: w.start.x, py: w.start.y,
    hp: 14, maxHp: 14, turn: 0, pack: { piton: 1, ration: 1 }, facing: [1, 0],
    phase: 'out', questDone: false, over: null, log: [], clueRead: false,
    returnChanges: [], kills: 0, gearSpent: 0, rng: makeRng('run:' + seed),
  };
  log(s, `Seed ${s.seed}: ${QUESTS[s.questKind].title}. Cross R1→R9, then come home.`);
  refreshIntents(s);
  return s;
}
export function log(s, text) { s.log.push(text); if (s.log.length > 40) s.log.shift(); }
export const regionOf = (s) => regionAt(s.px, s.py);
function hurt(s, n, why) {
  s.hp -= n; log(s, `You take ${n} (${why}). HP ${Math.max(0, s.hp)}/${s.maxHp}.`);
  if (s.hp <= 0 && !s.over) { s.over = { win: false, cause: why }; log(s, 'Death ends the run.'); }
}
function kill(s, e, how) {
  e.hp = 0; e.intent = null; s.kills++;
  log(s, `${e.name} ${how}.`);
  if (e.loot) { s.loot.push({ kind: e.loot, x: e.x, y: e.y }); log(s, `It drops a ${GEAR[e.loot].name}.`); }
  if (e.type === 'beast' && s.questKind === 'beast' && !s.questDone) completeQuest(s, 'the Old Beast is dead');
}
function completeQuest(s, how) {
  s.questDone = true; s.phase = 'return';
  s.hp = Math.min(s.maxHp, s.hp + 4);
  log(s, `QUEST DONE: ${how}. The shrine lets you rest (+4 HP). Now get home to R1 — the pass has changed.`);
  for (const c of transformReturn(s)) log(s, 'CHANGED: ' + c);
}
// One player action = one turn. Returns true if the turn was spent.
export function act(s, action) {
  if (s.over) return false;
  let spent = false;
  if (action.type === 'move') spent = tryMove(s, action.dx, action.dy);
  else if (action.type === 'wait') { log(s, 'You wait, watching intents.'); spent = true; }
  else if (action.type === 'strike') spent = strike(s);
  else if (action.type === 'shove') spent = shove(s);
  else if (action.type === 'gear') spent = useGear(s, action.kind);
  else if (action.type === 'interact') spent = interact(s);
  if (!spent) return false;
  s.turn++;
  if (!s.over) enemyTurn(s);
  refreshIntents(s);
  return true;
}
function tryMove(s, dx, dy) {
  s.facing = [dx, dy];
  const x = s.px + dx, y = s.py + dy, tile = tileAt(s, x, y);
  const e = enemyAt(s, x, y);
  if (e) { log(s, `${e.name} blocks you — [F] strike, [V] shove, or spend gear.`); return false; }
  if (tile === 'I') { log(s, 'Ice wall. Salt melts it, oil cracks it, or strike through for 2 HP.'); return false; }
  if (SOLID.has(tile)) { log(s, tile === ' ' ? 'Chasm. A rope lays a bridge; find a span.' : 'Rock. The pass goes another way.'); return false; }
  s.px = x; s.py = y;
  if (tile === '~' && !s.pack.salt) { /* ice is footing, not damage */ }
  if (tile === '≈') hurt(s, 1, 'meltwater');
  if (tile === '*') hurt(s, 1, 'bramble');
  if ((tile === '>' || tile === '«') && !s.pack.rope && !s.pack.piton) {
    const push = tile === '>' ? 1 : -1, nx = s.px + push;
    if (!SOLID.has(tileAt(s, nx, s.py)) && !enemyAt(s, nx, s.py)) { s.px = nx; log(s, 'Wind shoves you — carry rope or a piton to anchor.'); }
  }
  pickup(s); checkTiles(s);
  return true;
}
function pickup(s) {
  const i = s.loot.findIndex((l) => l.x === s.px && l.y === s.py);
  if (i < 0) return;
  const { kind } = s.loot[i];
  if (addGear(s, kind)) { s.loot.splice(i, 1); log(s, `Picked up ${GEAR[kind].name} (${GEAR[kind].verb}: ${GEAR[kind].hint}). Pack ${packCount(s.pack)}/${PACK_CAP}.`); }
  else log(s, `Pack full (${PACK_CAP}) — leave the ${GEAR[kind].name}, or spend something first.`);
}
function checkTiles(s) {
  if (s.px === s.clueStone.x && s.py === s.clueStone.y && !s.clueRead) { s.clueRead = true; log(s, s.clue); }
  if (tileAt(s, s.px, s.py) === '<' && s.px < 18 && s.questDone && !s.over) {
    s.over = { win: true, cause: 'home through the changed pass' }; log(s, 'HOME. The mountain lets you go.');
  }
}
function adjacentEnemy(s) {
  const [fx, fy] = s.facing;
  return enemyAt(s, s.px + fx, s.py + fy) ||
    s.enemies.find((e) => e.hp > 0 && dist(e, { x: s.px, y: s.py }) === 1) || null;
}
function strike(s) {
  const x = s.px + s.facing[0], y = s.py + s.facing[1];
  if (tileAt(s, x, y) === 'I') { s.grid[y][x] = '.'; hurt(s, 2, 'smashing ice'); log(s, 'You smash through the ice wall.'); return true; }
  if (tileAt(s, x, y) === '*') { s.grid[y][x] = '.'; hurt(s, 1, 'bramble'); log(s, 'You hack the bramble clear — noisily.'); return true; }
  const e = adjacentEnemy(s);
  if (!e) { log(s, 'Nothing adjacent to strike.'); return false; }
  e.hp -= 3; log(s, `You strike ${e.name} for 3 (HP ${Math.max(0, e.hp)}).`);
  if (e.hp <= 0) kill(s, e, 'dies');
  else if (e.type === 'beast' && e.hp <= 3 && s.questKind === 'beast' && !s.questDone) { e.fleeing = 99; completeQuest(s, 'the Old Beast flees the shrine'); }
  return true;
}
function shove(s) {
  const e = adjacentEnemy(s);
  if (!e) { log(s, 'Nothing adjacent to shove.'); return false; }
  const dx = Math.sign(e.x - s.px), dy = Math.sign(e.y - s.py);
  const nx = e.x + dx, ny = e.y + dy, tile = tileAt(s, nx, ny);
  if (tile === ' ') {
    const wasBridge = tileAt(s, e.x, e.y) === '=';
    e.loot = null; kill(s, e, 'falls into the chasm — loot lost');
    if (wasBridge) { s.grid[e.y][e.x] = ' '; log(s, 'The span cracks away behind it. The way home just changed.'); }
    return true;
  }
  if (SOLID.has(tile) || enemyAt(s, nx, ny)) { e.pinned = Math.max(e.pinned, 1); log(s, `${e.name} slams into rock: stunned, intent cancelled.`); return true; }
  e.x = nx; e.y = ny;
  if (tile === '~' || tile === '≈') { for (let i = 0; i < 2; i++) { const tx = e.x + dx, ty = e.y + dy; if (!SOLID.has(tileAt(s, tx, ty)) && !enemyAt(s, tx, ty)) { e.x = tx; e.y = ty; } } e.pinned = Math.max(e.pinned, 1); log(s, `${e.name} slides on ice, intent ruined.`); }
  else if (tile === '*') { e.hp -= 2; e.pinned = Math.max(e.pinned, 1); log(s, `${e.name} tangles in bramble (2 damage).`); if (e.hp <= 0) kill(s, e, 'dies in the bramble'); }
  else log(s, `You shove ${e.name} back. Space bought.`);
  return true;
}
function useGear(s, kind) {
  if (!s.pack[kind]) { log(s, `No ${GEAR[kind].name} carried.`); return false; }
  const near = s.enemies.filter((e) => e.hp > 0).sort((a, b) => dist(a, s) - dist(b, s))[0];
  const spend = () => { spendGear(s, kind); s.gearSpent++; };
  if (kind === 'ration') { if (s.hp >= s.maxHp) { log(s, 'Already at full HP.'); return false; } spend(); s.hp = Math.min(s.maxHp, s.hp + 5); log(s, `You eat. HP ${s.hp}/${s.maxHp}.`); return true; }
  if (kind === 'lamp') { log(s, 'The lamp is passive: the Dark Gallery is lit while you carry it.'); return false; }
  if (kind === 'piton') {
    const e = adjacentEnemy(s);
    if (!e) { log(s, 'Pin needs an adjacent beast.'); return false; }
    spend(); e.pinned = 2; log(s, `You pin ${e.name} with a piton: intent cancelled 2 turns.`); return true;
  }
  if (kind === 'salt') {
    const fx = s.px + s.facing[0], fy = s.py + s.facing[1];
    if (tileAt(s, fx, fy) === 'I') { spend(); s.grid[fy][fx] = '.'; log(s, 'Salt melts the ice wall. No HP paid.'); return true; }
    if (near && dist(near, s) <= 6) { spend(); near.fleeing = 3; near.pinned = Math.max(near.pinned, 1); log(s, `Salt in ${near.name}'s eyes: blinded, it flees.`); if (near.type === 'beast') beastDriven(s); return true; }
    log(s, 'Nothing in salt range.'); return false;
  }
  if (kind === 'bell') {
    let scared = 0;
    for (const e of s.enemies) if (e.hp > 0 && dist(e, s) <= 6 && (e.type === 'crow' || e.type === 'wolf' || e.type === 'beast')) { e.fleeing = 2; scared++; }
    spend(); log(s, `Bell rings: ${scared} beast(s) scatter — and hunters hear it.`);
    const h = s.enemies.find((e) => e.type === 'hunter' && e.hp > 0);
    if (h) { h.x = Math.max(1, s.px - 6); h.y = s.py; if (SOLID.has(tileAt(s, h.x, h.y))) h.x = s.px; log(s, 'A pass hunter answers the bell.'); }
    if (s.enemies.some((e) => e.type === 'beast')) beastDriven(s);
    return true;
  }
  if (kind === 'oil') {
    const fx = s.px + s.facing[0], fy = s.py + s.facing[1];
    if (tileAt(s, fx, fy) === '*') { spend(); s.grid[fy][fx] = '.'; log(s, 'Oil burns the bramble clear.'); return true; }
    if (tileAt(s, fx, fy) === 'I') { spend(); s.grid[fy][fx] = '.'; log(s, 'Oil cracks the ice wall.'); return true; }
    spend(); s.grid[s.py][s.px] = '~'; log(s, 'You slick the stone under you: chargers will slide.'); return true;
  }
  if (kind === 'rope') {
    const fx = s.px + s.facing[0], fy = s.py + s.facing[1];
    if (tileAt(s, fx, fy) === ' ') { spend(); s.grid[fy][fx] = '='; log(s, 'Rope bridge laid over the chasm.'); return true; }
    if (near && dist(near, s) <= 4 && dist(near, s) > 1) {
      spend();
      for (let i = 0; i < 2; i++) { const dx = Math.sign(s.px - near.x), dy = Math.sign(s.py - near.y); const nx = near.x + (dx || 0), ny = near.y + (dx ? 0 : dy); if (!SOLID.has(tileAt(s, nx, ny)) && !(nx === s.px && ny === s.py)) { near.x = nx; near.y = ny; } }
      near.pinned = Math.max(near.pinned, 1); log(s, `You haul ${near.name} off its line: aim ruined.`); return true;
    }
    log(s, 'Rope: face a chasm to bridge it, or a beast within 4 to pull.'); return false;
  }
  return false;
}
function beastDriven(s) {
  if (s.questKind !== 'beast' || s.questDone) return;
  s.beastDrive = (s.beastDrive || 0) + 1;
  log(s, `The Old Beast is driven back (${s.beastDrive}/2).`);
  if (s.beastDrive >= 2) { const b = s.enemies.find((e) => e.type === 'beast'); if (b) b.fleeing = 99; completeQuest(s, 'the Old Beast is driven from the shrine'); }
}
function interact(s) {
  if (dist({ x: s.px, y: s.py }, s.shrine) > 1) { log(s, 'Nothing to use here. The shrine (Ω) is in R9; the clue stone (?) in R2.'); return false; }
  if (s.questDone) { log(s, 'The shrine is quiet now. Go home.'); return false; }
  if (s.questKind === 'relic') {
    if (packCount(s.pack) > PACK_CAP - 2) { log(s, `The Sun Relic fills 2 pack slots — spend or drop gear first (pack ${packCount(s.pack)}/${PACK_CAP}).`); return false; }
    s.pack.relic = 2; completeQuest(s, 'you take the Sun Relic (2 pack slots)'); return true;
  }
  if (s.questKind === 'curse') {
    if (s.pack.salt && s.pack.bell) { spendGear(s, 'salt'); spendGear(s, 'bell'); s.gearSpent += 2; completeQuest(s, 'salt and bell break the curse-stone'); }
    else { hurt(s, 4, 'the curse takes its price'); if (!s.over) completeQuest(s, 'you pay 4 HP and break the curse-stone'); }
    return true;
  }
  log(s, 'The Old Beast guards the shrine: salt, bell, or wounds drive it out.'); return false;
}
// Enemies execute the intent they telegraphed, then stalk, then telegraph anew.
function enemyTurn(s) {
  for (const e of s.enemies) {
    if (e.hp <= 0 || s.over) continue;
    if (e.pinned > 0) { e.pinned--; continue; }
    if (e.fleeing > 0) {
      e.fleeing--;
      const dx = Math.sign(e.x - s.px), dy = Math.sign(e.y - s.py);
      const nx = e.x + dx, ny = e.y + dy;
      if (!SOLID.has(tileAt(s, nx, ny)) && !enemyAt(s, nx, ny)) { e.x = nx; e.y = ny; }
      continue;
    }
    const it = e.intent, d = dist(e, { x: s.px, y: s.py });
    if (it && it.dmg > 0) {
      const stillValid = it.kind === 'SHOOT' ? (e.x === s.px || e.y === s.py)
        : it.kind === 'CHARGE' ? (e.x === s.px || e.y === s.py)
        : d === 1;
      if (stillValid) {
        if (e.type === 'shade') {
          const kinds = Object.keys(s.pack).filter((k) => k !== 'relic');
          if (kinds.length) { const k = kinds[0]; spendGear(s, k); log(s, `The shade steals a ${GEAR[k].name}.`); }
        }
        hurt(s, it.dmg, `${e.name} ${it.kind.toLowerCase()}`);
        if (it.kind === 'SHOOT') e.pinned = Math.max(e.pinned, 1); // crow reloads a turn
        if (it.kind === 'CHARGE' || it.kind === 'TRAMPLE') {
          const dx = Math.sign(s.px - e.x), dy = Math.sign(s.py - e.y);
          const nx = s.px + dx, ny = s.py + dy;
          if (!SOLID.has(tileAt(s, nx, ny)) && !enemyAt(s, nx, ny)) { s.px = nx; s.py = ny; log(s, 'Knocked back.'); }
          e.x = s.px - dx; e.y = s.py - dy;
        }
        continue;
      }
      log(s, `${e.name}'s ${it.kind} misses — you moved.`);
    }
    // Stalk toward the player when close (same region-ish range), one tile.
    if (d <= 4 && d > 1 && regionAt(e.x, e.y).n === regionAt(s.px, s.py).n) {
      const options = [[Math.sign(s.px - e.x), 0], [0, Math.sign(s.py - e.y)]].filter(([a, b]) => a || b);
      for (const [dx, dy] of options) {
        const nx = e.x + dx, ny = e.y + dy;
        if (!SOLID.has(tileAt(s, nx, ny)) && !enemyAt(s, nx, ny) && !(nx === s.px && ny === s.py) && tileAt(s, nx, ny) !== '*') { e.x = nx; e.y = ny; break; }
      }
    }
  }
}
export function outcomeText(s) {
  const r = regionOf(s);
  return s.over
    ? `${s.over.win ? 'HOME — QUEST COMPLETE' : 'DEAD — RUN OVER'} · seed ${s.seed} · ${QUESTS[s.questKind].title} ${s.questDone ? 'done' : 'unfinished'} · ${s.turn} turns · died/ended in R${r.n} ${r.name} · cause: ${s.over.cause} · kills ${s.kills} · gear spent ${s.gearSpent}`
    : '';
}
