// world.js — the seeded pass: nine connected regions in a snake, one quest, one true clue.
import { makeRng } from './rng.js';

export const W = 54, H = 24;
// Snake order: bottom row L->R (1-3), middle R->L (4-6), top L->R (7-8-9 summit).
export const REGIONS = [
  { n: 1, name: 'Trailhead Pines', bx: 0, by: 2 }, { n: 2, name: 'Scree of Stones', bx: 1, by: 2 },
  { n: 3, name: 'The Icefall', bx: 2, by: 2 },     { n: 4, name: 'Wind Shelf', bx: 2, by: 1 },
  { n: 5, name: 'Bramble Hollow', bx: 1, by: 1 },  { n: 6, name: 'Dark Gallery', bx: 0, by: 1 },
  { n: 7, name: 'Chasm Bridges', bx: 0, by: 0 },   { n: 8, name: 'Beast Dens', bx: 1, by: 0 },
  { n: 9, name: 'Summit Shrine', bx: 2, by: 0 },
];
export const regionAt = (x, y) => {
  const bx = Math.min(2, Math.floor(x / 18)), by = Math.min(2, Math.floor(y / 8));
  return REGIONS.find((r) => r.bx === bx && r.by === by);
};
export const QUESTS = {
  relic: { title: 'RECOVER THE RELIC', verb: 'take the Sun Relic from the shrine and carry it home (it fills 2 pack slots)' },
  curse: { title: 'BREAK THE CURSE', verb: 'break the curse-stone: pay salt+bell, or 4 HP, at the shrine' },
  beast: { title: 'DRIVE OUT THE BEAST', verb: 'drive the Old Beast from the shrine: salt, bell and wounds all move it' },
};
const THEME = { 1: 'T', 2: '%', 3: '~', 4: '>', 5: '*', 6: '.', 7: '.', 8: '.', 9: '^' };
export const SOLID = new Set(['#', '^', 'T', 'I', ' ']);

export function generate(seed) {
  const rng = makeRng('pass:' + seed);
  const grid = Array.from({ length: H }, () => Array(W).fill('.'));
  // Region borders are rock, with one gate on each snake junction.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) grid[y][x] = '#';
    else if (x % 18 === 0 || y % 8 === 0) grid[y][x] = '#';
  }
  const gates = [];
  const carve = (x, y, ch = '.') => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) grid[y][x] = ch; };
  // Snake junctions: (18,20) 1-2, (36,20) 2-3, (45,16) 3-4, (36,12) 4-5, (18,12) 5-6, (9,8) 6-7, (18,4) 7-8, (36,4) 8-9
  const junctions = [[18, 20], [36, 20], [45, 16], [36, 12], [18, 12], [9, 8], [18, 4], [36, 4]];
  for (const [gx, gy] of junctions) { carve(gx, gy, '+'); gates.push({ x: gx, y: gy }); carve(gx, gy - 1); carve(gx, gy + 1); carve(gx - 1, gy); carve(gx + 1, gy); }
  // A guaranteed walking line through every region centre, so the pass always connects.
  const centres = REGIONS.map((r) => [r.bx * 18 + 9, r.by * 8 + 4]);
  const line = [[2, 20], ...centres, [48, 4]];
  for (let i = 0; i + 1 < line.length; i++) {
    let [x, y] = line[i]; const [tx, ty] = line[i + 1];
    while (x !== tx || y !== ty) {
      carve(x, y);
      if (x !== tx && (y === ty || rng.chance(0.6))) x += Math.sign(tx - x); else y += Math.sign(ty - y);
    }
    carve(tx, ty);
  }
  // Theme scatter (never on the walking line's '.'-only promise: scatter may sit beside it).
  for (const r of REGIONS) {
    for (let y = r.by * 8 + 1; y < r.by * 8 + 8; y++) for (let x = r.bx * 18 + 1; x < r.bx * 18 + 18; x++) {
      if (grid[y][x] !== '.') continue;
      const roll = rng.next();
      if (roll < 0.10) grid[y][x] = '#';
      else if (roll < 0.30) grid[y][x] = THEME[r.n];
      else if (roll < 0.34) grid[y][x] = ',';
    }
  }
  // Re-carve the line after scatter: connectivity is a promise, not luck.
  for (let i = 0; i + 1 < line.length; i++) {
    let [x, y] = line[i]; const [tx, ty] = line[i + 1];
    while (x !== tx || y !== ty) { if (SOLID.has(grid[y][x]) || grid[y][x] === '*') carve(x, y); if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y); }
  }
  // Chasm Bridges (R7): a void band crossed by two plank bridges.
  for (let y = 1; y < 8; y++) for (let x = 7; x <= 11; x++) grid[y][x] = ' ';
  for (let x = 6; x <= 12; x++) { grid[3][x] = '='; grid[6][x] = '='; }
  carve(9, 4); carve(9, 5); carve(9, 7); // island landing: gate (9,8) -> low bridge -> island -> high bridge
  // Gear-gated shortcuts/dangers: ice wall in R3, bramble wall in R5 (both bypassable, both priced).
  for (let y = 17; y <= 22; y++) if (grid[y][44] === '.' || grid[y][44] === '~') grid[y][44] = 'I';
  carve(44, 20); grid[19][44] = 'I'; // main line passes at 20; the wall guards the loot alcove north
  for (let y = 9; y <= 14; y++) if (grid[y][26] === '.') grid[y][26] = '*';
  carve(26, 12);
  // Quest, clue, start, home gate.
  const questKind = ['relic', 'curse', 'beast'][rng.int(3)];
  const shrine = { x: 48, y: 4 };
  grid[shrine.y][shrine.x] = 'Ω';
  const clueStone = { x: 27, y: 19 };
  carve(clueStone.x, clueStone.y); grid[clueStone.y][clueStone.x] = '?';
  const changedRegion = [3, 4, 6, 7][rng.int(4)];
  const counter = questKind === 'relic' ? 'rope (the relic is heavy: 2 pack slots)'
    : questKind === 'curse' ? 'salt and a bell (or 4 HP)' : 'salt and a bell (wounds work too, slower)';
  const clue = `Clue (true): ${QUESTS[questKind].title} at R9 Summit Shrine. Bring ${counter}. On the way back, R${changedRegion} ${REGIONS[changedRegion - 1].name} will change.`;
  grid[20][2] = '<';
  // Loot: gear placed so each gate's answer is findable before it.
  const lootPlan = [
    ['piton', 1], ['ration', 1], ['salt', 2], ['piton', 2], ['bell', 2], ['salt', 3],
    ['oil', 4], ['rope', 4], ['lamp', 5], ['oil', 5], ['rope', 6], ['piton', 7],
    ['ration', 8], ['salt', 8], ['bell', 7],
  ];
  const loot = [];
  for (const [kind, rn] of lootPlan) {
    const r = REGIONS[rn - 1];
    for (let tries = 0; tries < 60; tries++) {
      const x = r.bx * 18 + rng.range(2, 16), y = r.by * 8 + rng.range(1, 6);
      if (grid[y][x] === '.' && !loot.some((l) => l.x === x && l.y === y)) { loot.push({ kind, x, y }); break; }
    }
  }
  // Ordinary enemies per region (the encounters the game is judged on).
  const spawns = [
    ['wolf', 2], ['crow', 2], ['wolf', 3], ['goat', 4], ['crow', 4], ['boar', 5],
    ['shade', 6], ['wolf', 7], ['crow', 7], ['boar', 8], ['wolf', 8], ['goat', 8],
  ];
  const enemies = [];
  for (const [type, rn] of spawns) {
    const r = REGIONS[rn - 1];
    for (let tries = 0; tries < 80; tries++) {
      const x = r.bx * 18 + rng.range(3, 15), y = r.by * 8 + rng.range(1, 6);
      if (grid[y][x] === '.' && !enemies.some((e) => e.x === x && e.y === y)) {
        enemies.push(makeEnemy(type, x, y)); break;
      }
    }
  }
  if (questKind === 'beast') enemies.push(makeEnemy('beast', 46, 4));
  return { grid, gates, questKind, clue, clueStone, shrine, changedRegion, loot, enemies, start: { x: 3, y: 20 } };
}

export const ENEMY_TYPES = {
  wolf:  { glyph: 'w', name: 'ridge wolf', hp: 4, intent: 'LUNGE', dmg: 3 },
  crow:  { glyph: 'c', name: 'stone crow', hp: 2, intent: 'SHOOT', dmg: 2 },
  goat:  { glyph: 'g', name: 'ram goat', hp: 5, intent: 'CHARGE', dmg: 3 },
  boar:  { glyph: 'b', name: 'bramble boar', hp: 6, intent: 'TRAMPLE', dmg: 2 },
  shade: { glyph: 's', name: 'gallery shade', hp: 3, intent: 'GRAB', dmg: 1 },
  beast: { glyph: 'B', name: 'the Old Beast', hp: 9, intent: 'MAUL', dmg: 4 },
  hunter:{ glyph: 'h', name: 'pass hunter', hp: 5, intent: 'LUNGE', dmg: 3 },
};
let enemySeq = 0;
export function makeEnemy(type, x, y) {
  const t = ENEMY_TYPES[type];
  return { id: ++enemySeq, type, glyph: t.glyph, name: t.name, x, y, hp: t.hp, maxHp: t.hp, intent: null, pinned: 0, fleeing: 0, loot: type === 'crow' || type === 'wolf' ? 'ration' : type === 'boar' ? 'oil' : null };
}

// The pass changes on the way back. Returns the list of changes (announced + shown).
export function transformReturn(state) {
  const g = state.grid, changes = [];
  const rn = state.changedRegion;
  if (rn === 7 || true) { // one bridge span always cracks: the way home is never the way in
    g[3][9] = ' '; changes.push('R7 Chasm Bridges: a bridge span has cracked away (rope or the low bridge)');
  }
  if (rn === 3) { for (let y = 17; y < 24; y++) for (let x = 37; x < 54; x++) if (g[y][x] === '~') g[y][x] = '≈'; changes.push('R3 The Icefall: meltwater floods the ice (wading hurts)'); }
  if (rn === 4) { for (let y = 9; y < 16; y++) for (let x = 37; x < 54; x++) if (g[y][x] === '>') g[y][x] = '«'; changes.push('R4 Wind Shelf: the wind now blows you back toward the summit'); }
  if (rn === 6) { g[12][18] = '#'; g[10][18] = '+'; changes.push('R6 Dark Gallery: avalanche seals the old gate; a crack opens north'); }
  if (rn !== 3 && rn !== 4 && rn !== 6) changes.push(`R${rn} ${REGIONS[rn - 1].name}: rockfall litters the path`);
  // Hunters come out for whatever you carry home.
  state.enemies.push(makeEnemy('hunter', 45, 12), makeEnemy('hunter', 27, 4));
  changes.push('Pass hunters (h) now stalk R4 and R8 — the bell will call them');
  state.returnChanges = changes;
  return changes;
}
