// combat.js — telegraphed intents and the priced-choice panel. No hidden numbers:
// every answer shows its exact cost before you pay it, including EVERY other
// damaging intent that will still land that turn. Targeting, intent validity,
// step outcomes and gear plans live here so the panel and game.js act() share
// one source of truth — a quoted price cannot point at a different enemy.
import { SOLID, ENEMY_TYPES, regionAt } from './world.js';
import { GEAR, packList } from './gear.js';
import { act } from './game.js'; // circular by design: act is only called at panel time, never at module load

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
      return { kind: 'SHOOT', dmg: 2, tx: s.px, ty: s.py, text: 'SHOOT you for 2 (line is clear)' };
    return { kind: 'WATCH', dmg: 0, text: 'watching — step into its row/column and it shoots next turn' };
  }
  if (e.type === 'goat' && aligned && d >= 2 && d <= 4 && lineClear(s, e.x, e.y, s.px, s.py))
    return { kind: 'CHARGE', dmg: 2, tx: s.px, ty: s.py, text: 'CHARGE you for 2 and knock you back' };
  if (d === 1) return { kind: t.intent, dmg: t.dmg, tx: s.px, ty: s.py,
    text: e.type === 'shade' ? 'GRAB: steal 1 gear use and hurt you 1' : `${t.intent} you for ${t.dmg}` };
  if (d <= 7) return { kind: 'STALK', dmg: 0, text: `stalking closer (${d} away)` };
  return null;
}
export function refreshIntents(s) { for (const e of s.enemies) e.intent = computeIntent(s, e); }
// Does a telegraphed intent still land if the player ends the turn at (px,py)?
// Same range/alignment/line rules that created it — retreating out of range or
// behind rock really does make it miss. Shared by pricing and enemyTurn.
export function intentHitsAt(s, e, px, py, ex = e.x, ey = e.y) {
  const it = e.intent;
  if (!it || it.dmg <= 0 || e.hp <= 0) return false;
  const d = Math.abs(ex - px) + Math.abs(ey - py);
  if (it.kind === 'SHOOT') return (ex === px || ey === py) && d <= 6 && lineClear(s, ex, ey, px, py);
  if (it.kind === 'CHARGE') return (ex === px || ey === py) && d >= 2 && d <= 4 && lineClear(s, ex, ey, px, py);
  return d === 1;
}
export const damagingIntents = (s) =>
  s.enemies.filter((e) => e.hp > 0 && e.intent && e.intent.dmg > 0 && e.pinned <= 0 && e.fleeing <= 0);
// The enemy whose intent matters most right now (damaging first, then nearest).
export function threat(s) {
  const live = s.enemies.filter((e) => e.hp > 0 && e.intent);
  live.sort((a, b) => (b.intent.dmg - a.intent.dmg) || (dist(a, s) - dist(b, s)) || (a.id - b.id));
  return live[0] || null;
}
// Who strike/shove/piton actually hit: the enemy you face, else the first
// adjacent in N/E/S/W order. The panel quotes this same enemy.
export function adjacentTarget(s) {
  const [fx, fy] = s.facing;
  return enemyAt(s, s.px + fx, s.py + fy) ||
    [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => enemyAt(s, s.px + dx, s.py + dy)).find(Boolean) || null;
}
export const darkHides = (s) => !s.over && regionAt(s.px, s.py).n === 6 && !s.pack.lamp;

// Simulate every damaging intent landing after a candidate answer, in enemy
// order, including charge/trample knockback moving you into (or out of) the
// next line. opts: {px,py,disabled:Set<id>,enemyPos:Map<id,[x,y]>,slick:bool}
export function residualPrice(s, opts = {}) {
  let px = opts.px ?? s.px, py = opts.py ?? s.py;
  const disabled = opts.disabled || new Set();
  const pos = new Map(s.enemies.map((e) => [e.id, [e.x, e.y]]));
  if (opts.enemyPos) for (const [id, p] of opts.enemyPos) pos.set(id, p);
  const occupied = (x, y, selfId) => s.enemies.some((e) => e.hp > 0 && e.id !== selfId &&
    pos.get(e.id)[0] === x && pos.get(e.id)[1] === y);
  let dmg = 0; const hits = [], notes = [];
  for (const e of s.enemies) {
    if (e.hp <= 0 || e.pinned > 0 || e.fleeing > 0 || disabled.has(e.id)) continue;
    const [ex, ey] = pos.get(e.id);
    if (!intentHitsAt(s, e, px, py, ex, ey)) continue;
    const it = e.intent;
    if (it.kind === 'CHARGE' && (opts.slick || tileAt(s, px, py) === '~')) {
      const dx = Math.sign(px - ex), dy = Math.sign(py - ey);
      const bx = px + dx, by = py + dy;
      if (!SOLID.has(tileAt(s, bx, by)) && !occupied(bx, by, e.id)) pos.set(e.id, [bx, by]);
      notes.push(`${e.name}'s charge slides past you on the slick stone`);
      continue;
    }
    dmg += it.dmg;
    hits.push({ e, kind: it.kind, dmg: it.dmg, steal: e.type === 'shade' });
    if (it.kind === 'CHARGE' || it.kind === 'TRAMPLE') {
      const dx = Math.sign(px - ex), dy = Math.sign(py - ey);
      const nx = px + dx, ny = py + dy, ox = px, oy = py;
      if (!SOLID.has(tileAt(s, nx, ny)) && !occupied(nx, ny, e.id)) { px = nx; py = ny; notes.push('knocked back'); }
      if (!SOLID.has(tileAt(s, ox, oy)) && !occupied(ox, oy, e.id) && !(ox === px && oy === py)) pos.set(e.id, [ox, oy]);
    }
  }
  return { dmg, hits, notes, px, py };
}
function priceSuffix(s, res, extraHp = 0) {
  const total = res.dmg + extraHp;
  const parts = res.hits.map((h) => `${h.e.name} ${h.kind} ${h.dmg}${h.steal ? ' + steals 1 gear' : ''}`);
  if (extraHp > 0) parts.unshift(`terrain ${extraHp}`);
  let out = total === 0 ? 'no HP lost this turn' : `you take ${total} HP (${parts.join('; ')})`;
  if (res.notes.length) out += `; ${res.notes.join('; ')}`;
  if (total >= s.hp && total > 0) out += ` — LETHAL at your HP ${s.hp}`;
  return out;
}
// One step, exactly as tryMove will run it: hazards, wind push, ice slide.
export function stepOutcome(s, dx, dy) {
  const x0 = s.px + dx, y0 = s.py + dy, tile = tileAt(s, x0, y0);
  if (enemyAt(s, x0, y0)) return { valid: false, reason: 'blocked by an enemy' };
  if (tile === 'I') return { valid: false, reason: 'ice wall (salt/oil/strike)' };
  if (SOLID.has(tile)) return { valid: false, reason: tile === ' ' ? 'chasm' : 'rock' };
  let x = x0, y = y0, hp = 0; const notes = [];
  const hazard = (t) => (t === '*' ? 'bramble bites 1' : t === '≈' ? 'meltwater bites 1' : null);
  if (hazard(tile)) { hp += 1; notes.push(hazard(tile)); }
  if (tile === '>' || tile === '«') {
    if (s.pack.rope || s.pack.piton) notes.push(`wind anchored by your ${s.pack.rope ? 'rope' : 'piton'}`);
    else {
      const nx = x + (tile === '>' ? 1 : -1);
      if (!SOLID.has(tileAt(s, nx, y)) && !enemyAt(s, nx, y)) {
        x = nx; notes.push('wind shoves you one tile');
        if (hazard(tileAt(s, x, y))) { hp += 1; notes.push(hazard(tileAt(s, x, y)) + ' where you land'); }
      } else notes.push('wind pushes but the way is blocked');
    }
  }
  if (tile === '~' && !s.pack.salt) {
    const nx = x + dx, ny = y + dy;
    if (!SOLID.has(tileAt(s, nx, ny)) && !enemyAt(s, nx, ny)) {
      x = nx; y = ny; notes.push('ice: you slide one extra tile (carry salt for grip)');
      if (hazard(tileAt(s, x, y))) { hp += 1; notes.push(hazard(tileAt(s, x, y)) + ' where you land'); }
    } else notes.push('ice, but the slide is blocked');
  } else if (tile === '~') notes.push('ice, salt gives you grip');
  return { valid: true, x, y, hp, notes };
}
// What using a gear kind will actually do right now — target included.
// game.js executes this plan; the panel prices this plan. They cannot diverge.
export function gearPlan(s, kind) {
  const fx = s.px + s.facing[0], fy = s.py + s.facing[1], facing = tileAt(s, fx, fy);
  const nearest = (lo, hi) => s.enemies.filter((e) => e.hp > 0)
    .map((e) => [dist(e, s), e]).filter(([d]) => d >= lo && d <= hi)
    .sort((a, b) => a[0] - b[0] || a[1].id - b[1].id)[0]?.[1] || null;
  const last = s.pack[kind] === 1 ? `your LAST ${GEAR[kind].name}` : `1 ${GEAR[kind].name}`;
  if (kind === 'piton') {
    const e = adjacentTarget(s);
    return e ? { valid: true, kind, target: e, disabled: new Set([e.id]),
      text: `PIN ${e.name}: spend ${last}, its ${e.intent?.kind || 'move'} is cancelled 2 turns` }
      : { valid: false, kind, reason: 'pin needs an adjacent enemy' };
  }
  if (kind === 'salt') {
    if (facing === 'I') return { valid: true, kind, effect: 'melt', disabled: new Set(),
      text: `THROW salt: spend ${last}, melts the ice wall you face, no HP paid` };
    const e = nearest(0, 6);
    return e ? { valid: true, kind, target: e, disabled: new Set([e.id]), beastDrive: e.type === 'beast',
      text: `THROW salt at ${e.name} (${dist(e, s)} away): spend ${last}, blinded — it flees, no ${e.intent?.kind || 'attack'}` }
      : { valid: false, kind, reason: 'nothing within salt range (6)' };
  }
  if (kind === 'bell') {
    const affected = s.enemies.filter((e) => e.hp > 0 && dist(e, s) <= 6 &&
      (e.type === 'crow' || e.type === 'wolf' || e.type === 'beast'));
    const hunter = s.enemies.some((e) => e.type === 'hunter' && e.hp > 0);
    if (!affected.length && !hunter) return { valid: false, kind, reason: 'nothing within earshot (6) hears the bell' };
    return { valid: true, kind, affected, disabled: new Set(affected.map((e) => e.id)),
      beastDrive: affected.some((e) => e.type === 'beast'), hunter,
      text: `RING bell: spend ${last}, ${affected.length ? affected.map((e) => e.name).join(' + ') + ' flee(s) 2 turns' : 'nothing scatters'}${hunter ? ', but a pass hunter answers it (teleports in, acts next turn)' : ''}` };
  }
  if (kind === 'oil') {
    if (facing === '*') return { valid: true, kind, effect: 'burn', disabled: new Set(),
      text: `SLICK oil: spend ${last}, burns the bramble you face clear` };
    if (facing === 'I') return { valid: true, kind, effect: 'crack', disabled: new Set(),
      text: `SLICK oil: spend ${last}, cracks the ice wall you face` };
    const under = tileAt(s, s.px, s.py);
    if (['.', ';', ',', '%'].includes(under)) return { valid: true, kind, effect: 'slick', slick: true, disabled: new Set(),
      text: `SLICK oil under you: spend ${last}, chargers slide past you this turn` };
    return { valid: false, kind, reason: `oil will not slick the ${under === '<' ? 'home gate' : under === '=' ? 'bridge span' : 'special tile'} you stand on` };
  }
  if (kind === 'rope') {
    if (facing === ' ') return { valid: true, kind, effect: 'bridge', disabled: new Set(),
      text: `LAY rope: spend ${last}, bridges the chasm you face` };
    const e = nearest(2, 4);
    return e ? { valid: true, kind, target: e, disabled: new Set([e.id]),
      text: `PULL ${e.name} (${dist(e, s)} away) 2 tiles toward you: spend ${last}, its aim is ruined (pinned)` }
      : { valid: false, kind, reason: 'rope pull needs an enemy 2–4 away (or face a chasm to bridge)' };
  }
  if (kind === 'ration') {
    const heal = Math.min(5, s.maxHp - s.hp);
    return heal > 0 ? { valid: true, kind, effect: 'eat', heal, disabled: new Set(),
      text: `EAT ration: spend ${last}, heal ${heal} HP` }
      : { valid: false, kind, reason: 'already at full HP' };
  }
  return { valid: false, kind, reason: 'the lamp is passive: it lights the Dark Gallery while carried' };
}
function shovePlan(s, e) {
  const dx = Math.sign(e.x - s.px), dy = Math.sign(e.y - s.py);
  const nx = e.x + dx, ny = e.y + dy, tile = tileAt(s, nx, ny);
  if (tile === ' ') return { disabled: new Set([e.id]),
    text: `SHOVE ${e.name} into the chasm: it dies, its loot is lost${tileAt(s, e.x, e.y) === '=' ? ', and the span cracks behind it' : ''}` };
  if (SOLID.has(tile) || enemyAt(s, nx, ny)) return { disabled: new Set([e.id]),
    text: `SHOVE ${e.name} into rock: stunned, its intent is cancelled` };
  if (tile === '~' || tile === '≈') return { disabled: new Set([e.id]), enemyPos: new Map([[e.id, [nx, ny]]]),
    text: `SHOVE ${e.name} onto ice: it slides away, intent ruined` };
  if (tile === '*') return { disabled: new Set([e.id]), enemyPos: new Map([[e.id, [nx, ny]]]),
    text: `SHOVE ${e.name} into bramble: 2 damage${e.hp <= 2 ? ', it dies' : ''}, tangled a turn` };
  return { disabled: new Set(), enemyPos: new Map([[e.id, [nx, ny]]]),
    text: `SHOVE ${e.name} back${tile === '=' ? ' along the bridge' : ''}: space bought` };
}
// THE panel: four priced answers to the current ordinary encounter. Prices
// are not modelled — each answer is SIMULATED on a cloned state through the
// real act() turn (enemy movement, deaths, teleports, knockback, quest rest,
// home-gate win and all), and the HP difference is printed. A quoted price
// therefore cannot diverge from what act() will actually charge.
function cloneState(s) {
  return { ...s, grid: s.grid.map((r) => [...r]), pack: { ...s.pack },
    enemies: s.enemies.map((e) => ({ ...e, intent: e.intent ? { ...e.intent } : null })),
    loot: s.loot.map((l) => ({ ...l })), log: [], facing: [...s.facing],
    over: s.over ? { ...s.over } : null, returnChanges: [...s.returnChanges] };
}
function simPrice(s, action) {
  const c = cloneState(s);
  const spent = act(c, action);
  if (!spent) return { spent: false, text: 'no turn spent' };
  const delta = s.hp - c.hp; // >0 paid, <0 net healed (ration / quest rest)
  const parts = [];
  for (const line of c.log) {
    const hurt = line.match(/^You take (\d+) \((.+)\)\./);
    if (hurt) {
      const words = hurt[2].split(' ');
      const kind = words[words.length - 1];
      const label = ['lunge', 'shoot', 'charge', 'trample', 'grab', 'maul'].includes(kind)
        ? [...words.slice(0, -1), kind.toUpperCase()].join(' ') : hurt[2];
      parts.push(`${label} ${hurt[1]}`);
    } else if (/steals a/.test(line)) parts.push(line.replace('The shade steals a ', 'shade steals ').replace(/\.$/, ''));
    else if (/slides past/.test(line)) parts.push('charge slides past you');
    else if (/^Knocked back/.test(line)) parts.push('knocked back');
    else if (/^QUEST DONE/.test(line)) parts.push('quest done, shrine rest +4 HP');
    else if (/^HOME\./.test(line)) parts.push('HOME — run won, no enemy turn');
    else if (/answers the bell/.test(line)) parts.push('hunter answers the bell');
  }
  let text = delta > 0 ? `you take ${delta} HP${parts.length ? ` (${parts.join('; ')})` : ''}`
    : delta < 0 ? `net +${-delta} HP${parts.length ? ` (${parts.join('; ')})` : ''} — HP ${s.hp} → ${Math.max(0, c.hp)}`
    : `no HP lost this turn${parts.length ? ` (${parts.join('; ')})` : ''}`;
  if (c.over && !c.over.win) text += ` — LETHAL at your HP ${s.hp}`;
  return { spent: true, delta, clone: c, text };
}
export function choicesNow(s) {
  if (s.over) return [`Run over — ${s.over.win ? 'you are home' : 'death ends the run'}. Press R to run seed ${s.seed} again, N for a new seed.`];
  const e = threat(s);
  if (!e || !e.intent || e.intent.dmg <= 0) {
    const lines = [s.phase === 'return'
      ? 'No damaging intent this turn — get home to the R1 gate (<) through the changed pass.'
      : 'No damaging intent this turn — walk, loot, read the clue stone (?) in R2.'];
    if (!s.questDone && dist({ x: s.px, y: s.py }, s.shrine) <= 1 && s.questKind === 'curse' &&
        !(s.pack.salt && s.pack.bell))
      lines.push(s.hp <= 4
        ? `WARNING: the curse price is 4 HP and you have ${s.hp} — paying it would kill you. Bring salt+bell or heal first.`
        : `Shrine price: salt+bell, or 4 HP (you have ${s.hp}).`);
    return lines;
  }
  const lines = [];
  const fx = s.px + s.facing[0], fy = s.py + s.facing[1], facingTile = tileAt(s, fx, fy);
  const target = adjacentTarget(s);
  if (facingTile === 'I' || facingTile === '*') {
    lines.push(`[F] STRIKE the ${facingTile === 'I' ? 'ice wall' : 'bramble'} you face: clears it; ${simPrice(s, { type: 'strike' }).text}`);
  } else if (target) {
    const kills = target.hp <= 3;
    const beastFlees = !kills && target.type === 'beast' && target.hp - 3 <= 3 && s.questKind === 'beast' && !s.questDone;
    lines.push(`[F] STRIKE ${target.name} (HP ${target.hp}): ${kills ? 'kills it' : beastFlees ? 'wounds it past bearing — it flees the shrine' : `3 damage, it lives at HP ${target.hp - 3}`}; ${simPrice(s, { type: 'strike' }).text}`);
  } else {
    lines.push(`[F] STRIKE: nothing adjacent (no turn spent) — closing in means facing ${e.name}'s ${e.intent.text}`);
  }
  if (target) {
    const plan = shovePlan(s, target);
    lines.push(`[V] ${plan.text}; ${simPrice(s, { type: 'shove' }).text}`);
  } else lines.push(`[V] SHOVE: needs adjacency — the ground here is ${tileAt(s, s.px, s.py) === '=' ? 'a bridge span' : 'open stone'}`);
  const slotOf = (kind) => packList(s).find((p) => p.kind === kind)?.slot;
  const candidates = ['piton', 'salt', 'bell', 'oil', 'rope', 'ration']
    .filter((k) => s.pack[k]).map((k) => gearPlan(s, k)).filter((p) => p.valid);
  const answersThreat = (p) => p.disabled.has(e.id) ||
    (p.kind === 'oil' && p.slick && e.intent.kind === 'CHARGE') ||
    (p.kind === 'bell' && e.type === 'hunter');
  const gear = candidates.find(answersThreat) ||
    candidates.find((p) => p.disabled.size || p.effect || p.heal);
  if (gear) {
    const sim = simPrice(s, { type: 'gear', kind: gear.kind });
    lines.push(`[${slotOf(gear.kind)}] ${gear.text}; ${sim.text}${gear.heal ? ` (net HP ${Math.max(0, sim.clone.hp)})` : ''}`);
  } else {
    lines.push(`[gear] no carried verb answers ${e.name} right now — loot first, drop with X, or pay in HP`);
  }
  let best = null;
  for (const [dx, dy, label] of [[0, -1, 'north'], [0, 1, 'south'], [-1, 0, 'west'], [1, 0, 'east']]) {
    const out = stepOutcome(s, dx, dy);
    if (!out.valid) continue;
    const sim = simPrice(s, { type: 'move', dx, dy });
    if (!best || sim.delta < best.sim.delta ||
        (sim.delta === best.sim.delta && sim.clone.over?.win && !best.sim.clone.over?.win)) best = { label, out, sim };
  }
  lines.push(best
    ? `[move] STEP ${best.label} (cheapest of 4): ${best.out.notes.length ? best.out.notes.join('; ') + '; ' : ''}${best.sim.text}`
    : '[move] STEP: boxed in — strike, shove or spend gear');
  return lines;
}
