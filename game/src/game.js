// game.js — run state and turn rules: move, strike, shove, spend gear, quest, return, death.
import { generate, transformReturn, regionAt, SOLID, QUESTS, freeTileNear } from './world.js';
import { GEAR, addGear, spendGear, packCount, PACK_CAP } from './gear.js';
import { tileAt, enemyAt, refreshIntents, dist, adjacentTarget, gearPlan, stepOutcome, intentHitsAt } from './combat.js';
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
  if (action.type === 'drop') return dropGear(s, action.kind); // free: no turn spent
  let spent = false;
  if (action.type === 'move') spent = tryMove(s, action.dx, action.dy);
  else if (action.type === 'wait') { log(s, 'You wait, watching intents.'); spent = true; }
  else if (action.type === 'strike') spent = strike(s);
  else if (action.type === 'shove') spent = shove(s);
  else if (action.type === 'gear') spent = useGear(s, action.kind);
  else if (action.type === 'interact') spent = interact(s);
  if (!spent) return false;
  s.turn++;
  if (!s.over) { enemyTurn(s); if (!s.over) { pickup(s); checkTiles(s); } } // knockback can land you on loot/clue/home
  refreshIntents(s);
  return true;
}
function tryMove(s, dx, dy) {
  s.facing = [dx, dy];
  const out = stepOutcome(s, dx, dy); // same outcome the STEP price quoted
  if (!out.valid) {
    const x = s.px + dx, y = s.py + dy, e = enemyAt(s, x, y);
    log(s, e ? `${e.name} blocks you — [F] strike, [V] shove, or spend gear.`
      : tileAt(s, x, y) === 'I' ? 'Ice wall. Salt melts it, oil cracks it, or strike through for 2 HP.'
      : tileAt(s, x, y) === ' ' ? 'Chasm. A rope lays a bridge; find a span.' : 'Rock. The pass goes another way.');
    return false;
  }
  s.px = out.x; s.py = out.y;
  for (const n of out.notes) log(s, n[0].toUpperCase() + n.slice(1) + '.');
  if (out.hp > 0) hurt(s, out.hp, out.notes.find((n) => n.includes('bites'))?.split(' bites')[0] || 'terrain');
  pickup(s); checkTiles(s);
  return true;
}
function pickup(s) {
  const i = s.loot.findIndex((l) => l.x === s.px && l.y === s.py);
  if (i < 0) return;
  const { kind } = s.loot[i];
  if (addGear(s, kind)) { s.loot.splice(i, 1); log(s, `Picked up ${GEAR[kind].name} (${GEAR[kind].verb}: ${GEAR[kind].hint}). Pack ${packCount(s.pack)}/${PACK_CAP}.`); }
  else log(s, `Pack full (${PACK_CAP}) — drop something (X, or Shift+slot) to take the ${GEAR[kind].name}, or leave it.`);
}
// Drop one carried item at your feet (free action). The relic cannot be dropped.
function dropGear(s, kind) {
  const kinds = Object.keys(s.pack).filter((k) => k !== 'relic' && s.pack[k] > 0);
  if (kind && !kinds.includes(kind)) { log(s, `Cannot drop ${kind}.`); return false; }
  const drop = kind || kinds[kinds.length - 1];
  if (!drop) { log(s, 'Nothing droppable in the pack.'); return false; }
  const lootHereBefore = s.loot.some((l) => l.x === s.px && l.y === s.py);
  spendGear(s, drop);
  s.loot.push({ kind: drop, x: s.px, y: s.py });
  log(s, `Dropped ${GEAR[drop].name}. Pack ${packCount(s.pack)}/${PACK_CAP}.`);
  if (lootHereBefore) pickup(s); // take what you were standing on, not what you just dropped
  return true;
}
function checkTiles(s) {
  if (s.px === s.clueStone.x && s.py === s.clueStone.y && !s.clueRead) { s.clueRead = true; log(s, s.clue); }
  if (tileAt(s, s.px, s.py) === '<' && s.px < 18 && s.questDone && !s.over) {
    s.over = { win: true, cause: 'home through the changed pass' }; log(s, 'HOME. The mountain lets you go.');
  }
}
function strike(s) {
  const x = s.px + s.facing[0], y = s.py + s.facing[1];
  if (tileAt(s, x, y) === 'I') { s.grid[y][x] = '.'; hurt(s, 2, 'smashing ice'); log(s, 'You smash through the ice wall.'); return true; }
  if (tileAt(s, x, y) === '*') { s.grid[y][x] = '.'; hurt(s, 1, 'bramble'); log(s, 'You hack the bramble clear — noisily.'); return true; }
  const e = adjacentTarget(s);
  if (!e) { log(s, 'Nothing adjacent to strike.'); return false; }
  e.hp -= 3; log(s, `You strike ${e.name} for 3 (HP ${Math.max(0, e.hp)}).`);
  if (e.hp <= 0) kill(s, e, 'dies');
  else if (e.type === 'beast' && e.hp <= 3 && s.questKind === 'beast' && !s.questDone) { e.fleeing = 99; completeQuest(s, 'the Old Beast flees the shrine'); }
  return true;
}
function shove(s) {
  const e = adjacentTarget(s);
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
  const plan = gearPlan(s, kind); // executes exactly what the panel priced
  if (!plan.valid) { log(s, `${GEAR[kind].name}: ${plan.reason}.`); return false; }
  spendGear(s, kind); s.gearSpent++;
  const fx = s.px + s.facing[0], fy = s.py + s.facing[1];
  if (kind === 'ration') { s.hp = Math.min(s.maxHp, s.hp + plan.heal); log(s, `You eat. HP ${s.hp}/${s.maxHp}.`); return true; }
  if (kind === 'piton') { plan.target.pinned = 2; log(s, `You pin ${plan.target.name} with a piton: intent cancelled 2 turns.`); return true; }
  if (kind === 'salt') {
    if (plan.effect === 'melt') { s.grid[fy][fx] = '.'; log(s, 'Salt melts the ice wall. No HP paid.'); return true; }
    const e = plan.target; e.fleeing = 3; e.pinned = Math.max(e.pinned, 1);
    log(s, `Salt in ${e.name}'s eyes: blinded, it flees.`);
    if (plan.beastDrive) beastDriven(s);
    return true;
  }
  if (kind === 'bell') {
    for (const e of plan.affected) e.fleeing = 2;
    log(s, `Bell rings: ${plan.affected.length} beast(s) within earshot scatter${plan.hunter ? ' — and a hunter hears it' : ''}.`);
    const h = s.enemies.find((e) => e.type === 'hunter' && e.hp > 0);
    if (h) { // answers nearby on a free tile, never on you or in rock; acts next turn
      const spot = freeTileNear(s, s.px - 6, s.py);
      if (spot) { h.x = spot[0]; h.y = spot[1]; }
      h.pinned = Math.max(h.pinned, 1); h.intent = null;
      log(s, 'A pass hunter answers the bell.');
    }
    if (plan.beastDrive) beastDriven(s); // only a beast within earshot (6) is driven
    return true;
  }
  if (kind === 'oil') {
    if (plan.effect === 'burn') { s.grid[fy][fx] = '.'; log(s, 'Oil burns the bramble clear.'); return true; }
    if (plan.effect === 'crack') { s.grid[fy][fx] = '.'; log(s, 'Oil cracks the ice wall.'); return true; }
    s.grid[s.py][s.px] = '~'; log(s, 'You slick the plain stone under you: chargers will slide past.'); return true;
  }
  if (kind === 'rope') {
    if (plan.effect === 'bridge') { s.grid[fy][fx] = '='; log(s, 'Rope bridge laid over the chasm.'); return true; }
    const e = plan.target;
    for (let i = 0; i < 2; i++) {
      const dx = Math.sign(s.px - e.x), dy = Math.sign(s.py - e.y);
      const nx = e.x + (dx || 0), ny = e.y + (dx ? 0 : dy);
      if (!SOLID.has(tileAt(s, nx, ny)) && !enemyAt(s, nx, ny) && !(nx === s.px && ny === s.py)) { e.x = nx; e.y = ny; }
    }
    e.pinned = Math.max(e.pinned, 1);
    log(s, `You haul ${e.name} off its line: aim ruined.`);
    return true;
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
    if (packCount(s.pack) > PACK_CAP - 2) { log(s, `The Sun Relic fills 2 of ${PACK_CAP} pack slots — drop gear first (X or Shift+slot; pack ${packCount(s.pack)}/${PACK_CAP}).`); return false; }
    s.pack.relic = 2; completeQuest(s, 'you take the Sun Relic (2 pack slots)'); return true;
  }
  if (s.questKind === 'curse') {
    if (s.pack.salt && s.pack.bell) { spendGear(s, 'salt'); spendGear(s, 'bell'); s.gearSpent += 2; completeQuest(s, 'salt and bell break the curse-stone'); }
    else if (s.hp <= 4) { log(s, `The curse price is 4 HP and you have ${s.hp} — paying it would kill you, not complete the quest. Bring salt+bell or heal first.`); return false; }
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
      if (intentHitsAt(s, e, s.px, s.py)) { // range + line re-checked, as priced
        if (it.kind === 'CHARGE' && tileAt(s, s.px, s.py) === '~') {
          const dx = Math.sign(s.px - e.x), dy = Math.sign(s.py - e.y);
          const bx = s.px + dx, by = s.py + dy;
          if (!SOLID.has(tileAt(s, bx, by)) && !enemyAt(s, bx, by)) { e.x = bx; e.y = by; }
          else e.pinned = Math.max(e.pinned, 1);
          log(s, `${e.name}'s charge slides past you on the slick stone.`);
          continue;
        }
        if (e.type === 'shade') {
          const kinds = Object.keys(s.pack).filter((k) => k !== 'relic');
          if (kinds.length) { const k = kinds[0]; spendGear(s, k); log(s, `The shade steals a ${GEAR[k].name}.`); }
        }
        hurt(s, it.dmg, `${e.name} ${it.kind.toLowerCase()}`);
        if (it.kind === 'SHOOT') e.pinned = Math.max(e.pinned, 1); // crow reloads a turn
        if ((it.kind === 'CHARGE' || it.kind === 'TRAMPLE') && !s.over) {
          const dx = Math.sign(s.px - e.x), dy = Math.sign(s.py - e.y);
          const nx = s.px + dx, ny = s.py + dy, ox = s.px, oy = s.py;
          if (!SOLID.has(tileAt(s, nx, ny)) && !enemyAt(s, nx, ny)) { s.px = nx; s.py = ny; log(s, 'Knocked back.'); }
          if (!SOLID.has(tileAt(s, ox, oy)) && !enemyAt(s, ox, oy) && !(ox === s.px && oy === s.py)) { e.x = ox; e.y = oy; }
        }
        continue;
      }
      log(s, `${e.name}'s ${it.kind} misses — you are out of its line or range.`);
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
