// logic.test.mjs — run: node tests/logic.test.mjs
import assert from 'node:assert';
import { generate, REGIONS, SOLID, regionAt, transformReturn } from '../game/src/world.js';
import { createGame, act } from '../game/src/game.js';
import { choicesNow, threat, gearPlan, darkHides, refreshIntents } from '../game/src/combat.js';
import { PACK_CAP, packCount } from '../game/src/gear.js';
import { shotState } from '../game/src/shots.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok', name); };

// Nine regions, all reachable from start on foot (BFS over non-solid tiles).
check('9 regions connected across 60 seeds', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const w = generate(seed);
    const seen = new Set([w.start.x + ',' + w.start.y]);
    const queue = [w.start];
    while (queue.length) {
      const { x, y } = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (seen.has(k) || !w.grid[ny] || SOLID.has(w.grid[ny][nx])) continue;
        seen.add(k); queue.push({ x: nx, y: ny });
      }
    }
    const reached = new Set([...seen].map((k) => { const [x, y] = k.split(',').map(Number); return regionAt(x, y).n; }));
    assert.equal(reached.size, 9, `seed ${seed} reached ${[...reached]}`);
    assert.ok(seen.has(w.shrine.x - 1 + ',' + w.shrine.y), `seed ${seed} shrine approach`);
  }
});
check('exactly one quest per seed; all 3 kinds occur; clue names it truly', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 90; seed++) {
    const w = generate(seed); kinds.add(w.questKind);
    assert.ok(w.clue.includes('R9'), w.clue);
    assert.ok(w.clue.includes('R' + w.changedRegion), w.clue);
  }
  assert.deepEqual([...kinds].sort(), ['beast', 'curse', 'relic']);
});
check('deterministic: same seed, same pass', () => {
  const a = generate(732), b = generate(732);
  assert.equal(JSON.stringify(a.grid), JSON.stringify(b.grid));
  assert.equal(a.questKind, b.questKind);
});
check('cover encounter prices 4 different answers', () => {
  const s = shotState('cover', '732');
  const lines = choicesNow(s);
  assert.equal(lines.length, 4, lines.join(' | '));
  // Two live threats: every line totals wolf AND crow where both still land.
  assert.match(lines[0], /STRIKE ridge wolf.*you take 4 HP \(ridge wolf LUNGE 2; stone crow SHOOT 2\)/);
  assert.match(lines[1], /SHOVE ridge wolf into the chasm.*loot is lost.*span cracks.*you take 2 HP \(stone crow SHOOT 2\)/);
  assert.match(lines[2], /PIN ridge wolf: spend your LAST iron piton.*you take 2 HP \(stone crow SHOOT 2\)/);
  assert.match(lines[3], /STEP south.*you take 2 HP \(stone crow SHOOT 2\)/);
  assert.equal(threat(s).name, 'ridge wolf');
});
check('shove into chasm kills, loses loot, cracks span', () => {
  const s = shotState('cover', '732');
  act(s, { type: 'shove' });
  const wolf = s.enemies.find((e) => e.id === 901);
  assert.equal(wolf.hp, 0);
  assert.equal(s.grid[3][9], ' ');
  assert.ok(!s.loot.some((l) => l.x === 9 && l.y === 3));
});
check('pin cancels wolf intent; crow shot still lands exactly as priced', () => {
  const s = shotState('cover', '732');
  act(s, { type: 'gear', kind: 'piton' });
  assert.equal(s.hp, 4, 'pinned wolf must not lunge; crow SHOOT 2 lands (6-2)');
});
check('quoted cover prices equal act() HP deltas for all four answers', () => {
  const quoted = [4, 2, 2, 2]; // strike / shove / pin / step south, from the panel above
  const actions = [{ type: 'strike' }, { type: 'shove' }, { type: 'gear', kind: 'piton' },
    { type: 'move', dx: 0, dy: 1 }];
  actions.forEach((a, i) => {
    const s = shotState('cover', '732');
    act(s, a);
    assert.equal(6 - s.hp, quoted[i], `answer ${i} quoted ${quoted[i]}, paid ${6 - s.hp}`);
  });
});
check('death ends the run', () => {
  const s = createGame('732'); s.hp = 1;
  s.enemies = [{ id: 1, type: 'wolf', glyph: 'w', name: 'ridge wolf', x: s.px + 1, y: s.py, hp: 4, maxHp: 4, intent: null, pinned: 0, fleeing: 0, loot: null }];
  refreshIntents(s);
  act(s, { type: 'wait' });
  assert.ok(s.over && !s.over.win, JSON.stringify(s.over));
});
check('quest completion transforms the return pass', () => {
  for (const seed of ['732', '11', '42', '7', '99']) {
    const s = createGame(seed);
    s.px = s.shrine.x - 1; s.py = s.shrine.y;
    s.pack = { salt: 2, bell: 1 };
    if (s.questKind === 'beast') {
      act(s, { type: 'gear', kind: 'salt' }); act(s, { type: 'gear', kind: 'bell' });
    } else act(s, { type: 'interact' });
    assert.ok(s.questDone, `${seed} ${s.questKind}`);
    assert.equal(s.phase, 'return');
    assert.ok(s.returnChanges.length >= 2, s.returnChanges.join(';'));
    assert.equal(s.grid[3][9], ' ', 'bridge span cracked');
    // Walk home tile: win triggers.
    s.px = 4; s.py = 20; act(s, { type: 'move', dx: -1, dy: 0 }); act(s, { type: 'move', dx: -1, dy: 0 });
    assert.ok(s.over && s.over.win, `${seed} home win ${JSON.stringify(s.over)} at ${s.px},${s.py}`);
  }
});
check('gear gates: salt melts ice, rope bridges chasm', () => {
  const s = createGame('732');
  s.px = 43; s.py = 19; s.facing = [1, 0]; s.pack = { salt: 1, rope: 1 };
  assert.equal(s.grid[19][44], 'I');
  act(s, { type: 'gear', kind: 'salt' });
  assert.equal(s.grid[19][44], '.');
  s.px = 9; s.py = 4; s.facing = [0, -1]; s.grid[3][9] = ' ';
  act(s, { type: 'gear', kind: 'rope' });
  assert.equal(s.grid[3][9], '=');
});

// ---- R4 regressions: every R3 substantive finding, pinned by a test ----
const staged = (enemies, pack = {}, px = 27, py = 12) => {
  const s = createGame('732');
  s.px = px; s.py = py; s.facing = [1, 0]; s.pack = pack; s.enemies = enemies;
  for (let y = py - 3; y <= py + 3; y++) for (let x = px - 8; x <= px + 8; x++) s.grid[y][x] = '.';
  refreshIntents(s);
  return s;
};
const foe = (id, type, x, y, hp) => ({ id, type, glyph: type[0], name: type, x, y,
  hp, maxHp: hp, intent: null, pinned: 0, fleeing: 0, loot: null });

check('targeting: strike/panel name the faced enemy, not the threat', () => {
  const s = staged([foe(1, 'wolf', 28, 12, 4), foe(2, 'boar', 27, 11, 6)], { piton: 1 });
  s.enemies[0].name = 'ridge wolf'; s.enemies[1].name = 'bramble boar'; refreshIntents(s);
  assert.match(choicesNow(s)[0], /STRIKE ridge wolf/);
  act(s, { type: 'strike' });
  assert.equal(s.enemies[0].hp, 1); assert.equal(s.enemies[1].hp, 6);
});
check('salt quotes and hits the nearest enemy; out of range refuses', () => {
  const s = staged([foe(1, 'crow', 32, 12, 2), foe(2, 'wolf', 29, 12, 4)], { salt: 1 });
  s.enemies[0].name = 'stone crow'; s.enemies[1].name = 'ridge wolf'; refreshIntents(s);
  const plan = gearPlan(s, 'salt');
  assert.equal(plan.target.name, 'ridge wolf'); assert.match(plan.text, /ridge wolf/);
  act(s, { type: 'gear', kind: 'salt' });
  assert.ok(s.enemies[1].fleeing > 0 && !s.enemies[0].fleeing);
  const far = staged([foe(1, 'crow', 27, 5, 2)], { salt: 1 }); // dist 7, facing east, no ice
  far.py = 12; refreshIntents(far);
  assert.equal(gearPlan(far, 'salt').valid, false);
  assert.equal(act(far, { type: 'gear', kind: 'salt' }), false);
  assert.equal(far.pack.salt, 1, 'refused salt is not spent');
});
check('rope: adjacent and >4 never quoted; 2-4 quoted and pins', () => {
  for (const [x, valid] of [[28, false], [32, false], [30, true]]) {
    const s = staged([foe(1, 'wolf', x, 12, 4)], { rope: 1 });
    assert.equal(gearPlan(s, 'rope').valid, valid, `wolf at ${x}`);
    if (!valid) assert.ok(!choicesNow(s).some((l) => l.includes('PULL')), choicesNow(s).join('|'));
  }
  const s = staged([foe(1, 'wolf', 30, 12, 4)], { rope: 1 });
  act(s, { type: 'gear', kind: 'rope' });
  assert.ok(s.enemies[0].pinned > 0 || s.enemies[0].x < 30);
});
check('oil: charge slides past on slick; home gate tile never overwritten', () => {
  const s = staged([foe(1, 'goat', 24, 12, 5)], { oil: 1 });
  s.enemies[0].name = 'ram goat'; refreshIntents(s);
  assert.equal(s.enemies[0].intent.kind, 'CHARGE');
  assert.match(choicesNow(s)[2], /SLICK oil.*no HP lost/);
  const hp = s.hp; act(s, { type: 'gear', kind: 'oil' });
  assert.equal(s.hp, hp, 'charge slid past, no damage');
  const home = createGame('732'); home.px = 2; home.py = 20; home.pack = { oil: 1 }; home.enemies = [];
  assert.equal(home.grid[20][2], '<');
  assert.equal(act(home, { type: 'gear', kind: 'oil' }), false);
  assert.equal(home.grid[20][2], '<', 'home gate intact — no soft-lock');
  assert.equal(home.pack.oil, 1);
});
check('STEP prices wind push, charge line and adjacent lunge', () => {
  const wind = staged([], {}); wind.grid[12][28] = '>'; refreshIntents(wind);
  act(wind, { type: 'move', dx: 1, dy: 0 });
  assert.equal(wind.px, 29, 'wind shoved one extra tile as priced');
  const goat = staged([foe(1, 'goat', 24, 12, 5)], {});
  goat.enemies[0].name = 'ram goat'; refreshIntents(goat);
  assert.match(choicesNow(goat)[3], /STEP (north|south).*no HP lost/);
  const wolf = staged([foe(1, 'wolf', 28, 12, 4)], {});
  wolf.enemies[0].name = 'ridge wolf'; refreshIntents(wolf);
  // every step is priced; cheapest leaves adjacency so no lunge lands
  assert.match(choicesNow(wolf)[3], /STEP .*no HP lost/);
  const boxed = staged([foe(1, 'wolf', 28, 12, 4)], {}, 27, 12);
  boxed.grid[11][27] = '#'; boxed.grid[13][27] = '#'; boxed.grid[12][26] = '*';
  boxed.enemies[0].name = 'ridge wolf'; refreshIntents(boxed);
  assert.match(choicesNow(boxed)[3], /STEP west.*bramble bites 1.*you take 1 HP/);
});
check('intent execution re-checks range and line (retreat really dodges)', () => {
  const crow = staged([foe(1, 'crow', 32, 12, 2)], {}); // SHOOT, dist 5
  crow.enemies[0].name = 'stone crow'; refreshIntents(crow);
  assert.equal(crow.enemies[0].intent.kind, 'SHOOT');
  crow.px = 24; // retreat to dist 8 after telegraph
  const hp = crow.hp; act(crow, { type: 'wait' });
  assert.equal(crow.hp, hp, 'out-of-range shot misses');
  const rock = staged([foe(1, 'crow', 32, 12, 2)], {});
  rock.enemies[0].name = 'stone crow'; refreshIntents(rock);
  rock.grid[12][30] = '#'; const hp2 = rock.hp; act(rock, { type: 'wait' });
  assert.equal(rock.hp, hp2, 'shot blocked by rock misses');
  const goat = staged([foe(1, 'goat', 24, 12, 5)], {});
  goat.enemies[0].name = 'ram goat'; refreshIntents(goat);
  goat.px = 30; const hp3 = goat.hp; act(goat, { type: 'wait' });
  assert.equal(goat.hp, hp3, 'charge beyond 4 misses, no teleport');
  assert.ok(Math.abs(goat.enemies[0].x - 24) <= 1, 'goat at most stalks one tile');
});
check('beast quest: bell/salt only drive a beast within 6', () => {
  let seed = 1; while (createGame(String(seed)).questKind !== 'beast') seed++;
  const s = createGame(String(seed));
  s.pack = { bell: 2, salt: 1 }; // standing at R1 start, beast at R9
  act(s, { type: 'gear', kind: 'bell' }); act(s, { type: 'gear', kind: 'bell' });
  assert.ok(!s.questDone && !s.beastDrive, 'remote bell does not drive the beast');
  const beast = s.enemies.find((e) => e.type === 'beast');
  s.px = beast.x - 3; s.py = beast.y; s.pack = { bell: 2 }; refreshIntents(s);
  act(s, { type: 'gear', kind: 'bell' }); act(s, { type: 'gear', kind: 'bell' });
  assert.ok(s.questDone, 'two bells within earshot drive it out');
});
check('bell hunter arrives on a free tile, never on the player', () => {
  const s = staged([foe(1, 'hunter', 40, 12, 5), foe(2, 'wolf', 29, 12, 4)], { bell: 1 });
  s.grid[12][21] = '#'; // preferred px-6 tile is rock
  act(s, { type: 'gear', kind: 'bell' });
  const h = s.enemies[0];
  assert.ok(!(h.x === s.px && h.y === s.py) && !SOLID.has(s.grid[h.y][h.x]),
    `hunter at ${h.x},${h.y} tile ${s.grid[h.y][h.x]}`);
});
check('return pass: home reachable BFS for 60 seeds, hunters on free tiles', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = createGame(String(seed));
    s.px = s.shrine.x - 1; s.py = s.shrine.y;
    transformReturn(s);
    for (const h of s.enemies.filter((e) => e.type === 'hunter'))
      assert.ok(!SOLID.has(s.grid[h.y][h.x]) && !(h.x === s.px && h.y === s.py),
        `seed ${seed} hunter tile ${s.grid[h.y][h.x]}`);
    const seen = new Set([s.px + ',' + s.py]); const q = [[s.px, s.py]];
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (seen.has(k) || !s.grid[ny] || SOLID.has(s.grid[ny][nx])) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    assert.ok(seen.has('2,20'), `seed ${seed} changed R${s.changedRegion}: home unreachable`);
    if (s.changedRegion === 6) {
      assert.equal(s.grid[12][18], '#'); assert.equal(s.grid[10][18], '+');
      assert.ok(!SOLID.has(s.grid[10][17]) && !SOLID.has(s.grid[10][19]), 'crack walkable both sides');
    }
  }
});
check('pack of 4: drop frees a slot, pickup then works; relic clue is honest', () => {
  assert.equal(PACK_CAP, 4);
  const s = createGame('732');
  s.pack = { piton: 2, salt: 1, bell: 1 };
  s.loot = [{ kind: 'rope', x: s.px, y: s.py }];
  act(s, { type: 'move', dx: 1, dy: 0 }); act(s, { type: 'move', dx: -1, dy: 0 });
  assert.equal(packCount(s.pack), 4); assert.ok(!s.pack.rope, 'full pack refuses pickup');
  const turn = s.turn;
  act(s, { type: 'drop', kind: 'bell' });
  assert.equal(s.turn, turn, 'drop is a free action');
  assert.equal(s.pack.rope, 1, 'dropped bell, took the rope underfoot');
  for (let seed = 1; seed <= 90; seed++) {
    const w = generate(seed);
    if (w.questKind === 'relic') assert.ok(!/bring rope/i.test(w.clue) && /2 free pack slots/.test(w.clue), w.clue);
    if (w.questKind === 'curse') assert.ok(/lethal at HP 4/.test(w.clue), w.clue);
  }
});
check('dark gallery hides prices without lamp; lamp reveals; ice slides', () => {
  const s = staged([foe(1, 'shade', 10, 12, 3)], {}, 9, 12); // R6
  assert.ok(darkHides(s));
  s.pack = { lamp: 1 }; assert.ok(!darkHides(s));
  const ice = staged([], {}); ice.grid[12][28] = '~'; refreshIntents(ice);
  act(ice, { type: 'move', dx: 1, dy: 0 });
  assert.equal(ice.px, 29, 'bare ice slides one extra tile');
  const grip = staged([], { salt: 1 }); grip.grid[12][28] = '~'; refreshIntents(grip);
  act(grip, { type: 'move', dx: 1, dy: 0 });
  assert.equal(grip.px, 28, 'salt gives grip, no slide');
});
check('curse: lethal 4 HP payment refused, survivable payment completes', () => {
  let seed = 1; while (createGame(String(seed)).questKind !== 'curse') seed++;
  const s = createGame(String(seed));
  s.px = s.shrine.x - 1; s.py = s.shrine.y; s.pack = {}; s.hp = 4; s.enemies = [];
  assert.equal(act(s, { type: 'interact' }), false);
  assert.ok(!s.over && !s.questDone && s.hp === 4, 'refused, not dead, not complete');
  s.hp = 5; act(s, { type: 'interact' });
  assert.ok(s.questDone && s.hp === 5, 'paid 4, shrine rest +4, quest done');
});
check('death panel stops quoting; end shot has no beast; ids deterministic', () => {
  const s = shotState('end', '732');
  assert.ok(!s.enemies.some((e) => e.type === 'beast' && e.hp > 0));
  assert.match(choicesNow(s)[0], /Run over/);
  assert.ok(!choicesNow(s).some((l) => /STRIKE|SHOVE|STEP/.test(l)));
  const a = createGame('732'), b = createGame('732');
  assert.deepEqual(a.enemies.map((e) => e.id), b.enemies.map((e) => e.id));
});


// ---- R5 regressions: simulation-priced panel vs dynamic enemyTurn ----
const quoteDelta = (line) => {
  const take = line.match(/you take (\d+) HP/); if (take) return Number(take[1]);
  const net = line.match(/net \+(\d+) HP/); if (net) return -Number(net[1]);
  if (/no HP lost/.test(line)) return 0;
  return null;
};
const assertQuote = (s, lineIdx, action, label) => {
  const line = choicesNow(s)[lineIdx];
  const q = quoteDelta(line);
  assert.notEqual(q, null, `${label}: no parseable price in "${line}"`);
  const hp = s.hp; act(s, action);
  assert.equal(hp - s.hp, q, `${label}: quoted ${q}, paid ${hp - s.hp} — "${line}"`);
  return line;
};
check('R5: bell teleports adjacent hunter away — priced 0, paid 0', () => {
  const s = staged([foe(1, 'hunter', 28, 12, 5), foe(2, 'wolf', 30, 12, 4)], { bell: 1 });
  s.enemies[0].name = 'pass hunter'; s.enemies[1].name = 'ridge wolf'; refreshIntents(s);
  assertQuote(s, 2, { type: 'gear', kind: 'bell' }, 'bell hunter');
});
check('R5: oil slick invalidated by trample knockback — priced 4, paid 4', () => {
  const s = staged([foe(1, 'boar', 26, 12, 6), foe(2, 'goat', 31, 12, 5)], { oil: 1 });
  s.enemies[0].name = 'bramble boar'; s.enemies[1].name = 'ram goat'; refreshIntents(s);
  assertQuote(s, 2, { type: 'gear', kind: 'oil' }, 'oil knockoff');
});
check('R5: corpse does not block knockback; rope/stalker/fleeing occupancy priced', () => {
  const corpse = staged([foe(1, 'wolf', 28, 12, 3), foe(2, 'goat', 24, 12, 5), foe(3, 'crow', 27, 17, 2)], {});
  corpse.enemies.forEach((e, i) => e.name = ['ridge wolf', 'ram goat', 'stone crow'][i]); refreshIntents(corpse);
  assertQuote(corpse, 0, { type: 'strike' }, 'corpse knockback');
  const rope = staged([foe(1, 'wolf', 29, 12, 4), foe(2, 'goat', 24, 12, 5), foe(3, 'crow', 27, 17, 2)], { rope: 1 });
  rope.enemies.forEach((e, i) => e.name = ['ridge wolf', 'ram goat', 'stone crow'][i]); refreshIntents(rope);
  assertQuote(rope, 2, { type: 'gear', kind: 'rope' }, 'rope occupancy');
  const stalk = staged([foe(1, 'wolf', 29, 12, 4), foe(2, 'goat', 24, 12, 5), foe(3, 'crow', 27, 17, 2)], { ration: 1 });
  stalk.enemies.forEach((e, i) => e.name = ['ridge wolf', 'ram goat', 'stone crow'][i]);
  stalk.hp = 10; refreshIntents(stalk);
  assertQuote(stalk, 2, { type: 'gear', kind: 'ration' }, 'stalker occupancy');
  const flee = staged([foe(1, 'wolf', 28, 12, 4), foe(2, 'goat', 24, 12, 5), foe(3, 'crow', 27, 17, 2)], { ration: 1 });
  flee.enemies.forEach((e, i) => e.name = ['ridge wolf', 'ram goat', 'stone crow'][i]);
  flee.hp = 10; refreshIntents(flee); flee.enemies[0].fleeing = 2;
  assertQuote(flee, 2, { type: 'gear', kind: 'ration' }, 'fleeing vacates');
});
check('R5: quest rest, step-home win, shade empty pack, shove goat text', () => {
  let seed = 1; while (createGame(String(seed)).questKind !== 'beast') seed++;
  const s = staged([foe(1, 'beast', 28, 12, 6), foe(2, 'crow', 27, 15, 2)], {});
  s.questKind = 'beast'; s.enemies[0].name = 'the Old Beast'; s.enemies[1].name = 'stone crow';
  s.hp = 10; refreshIntents(s);
  const line = assertQuote(s, 0, { type: 'strike' }, 'quest rest net');
  assert.match(line, /net \+2 HP/);
  const home = createGame('732');
  home.questDone = true; home.phase = 'return'; home.px = 3; home.py = 20; home.pack = {};
  home.enemies = [foe(1, 'crow', 8, 20, 2)]; home.enemies[0].name = 'stone crow'; refreshIntents(home);
  const step = choicesNow(home)[3];
  assert.match(step, /STEP west.*no HP lost.*HOME/);
  act(home, { type: 'move', dx: -1, dy: 0 });
  assert.ok(home.over && home.over.win);
  const shade = staged([foe(1, 'shade', 28, 12, 3)], {});
  shade.enemies[0].name = 'gallery shade'; refreshIntents(shade);
  assert.ok(!choicesNow(shade)[0].includes('steals'), choicesNow(shade)[0]);
  const goat = staged([foe(1, 'goat', 28, 12, 5)], {});
  goat.enemies[0].name = 'ram goat'; refreshIntents(goat);
  const shove = assertQuote(goat, 1, { type: 'shove' }, 'shove goat charge');
  assert.ok(!shove.includes('now misses'), shove);
});
check('R5 fuzz: quoted price equals paid HP in 2000 dense random encounters', () => {
  let rngState = 123456789;
  const rnd = () => (rngState = (rngState * 1103515245 + 12345) % 2147483648) / 2147483648;
  const types = ['wolf', 'crow', 'goat', 'boar', 'shade', 'hunter'];
  let checked = 0;
  for (let trial = 0; trial < 2000; trial++) {
    const n = 1 + Math.floor(rnd() * 4), enemies = [], used = new Set(['27,12']);
    for (let i = 0; i < n; i++) {
      let x, y, tries = 0;
      do { x = 27 + Math.floor(rnd() * 11) - 5; y = 12 + Math.floor(rnd() * 7) - 3; }
      while (used.has(x + ',' + y) && ++tries < 20);
      used.add(x + ',' + y);
      const type = types[Math.floor(rnd() * types.length)];
      const e = foe(i + 1, type, x, y, 2 + Math.floor(rnd() * 6));
      e.name = type; enemies.push(e);
    }
    const pack = {};
    for (const k of ['piton', 'salt', 'bell', 'oil', 'rope', 'ration']) if (rnd() < 0.4) pack[k] = 1;
    const s = staged(enemies, pack);
    s.hp = 6 + Math.floor(rnd() * 9);
    s.facing = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)];
    refreshIntents(s);
    const lines = choicesNow(s);
    if (lines.length < 4) continue;
    const actions = [{ type: 'strike' }, { type: 'shove' },
      null, null];
    // gear + step actions recovered from line labels
    const gearKind = ['piton', 'salt', 'bell', 'oil', 'rope', 'ration']
      .find((k) => lines[2].includes({ piton: 'PIN', salt: 'THROW salt', bell: 'RING bell', oil: 'SLICK oil', rope: 'LAY rope', ration: 'EAT ration' }[k]) ||
        (k === 'rope' && lines[2].includes('PULL')));
    if (gearKind) actions[2] = { type: 'gear', kind: gearKind };
    const stepDir = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }[
      (lines[3].match(/STEP (north|south|west|east)/) || [])[1]];
    if (stepDir) actions[3] = { type: 'move', dx: stepDir[0], dy: stepDir[1] };
    lines.forEach((line, i) => {
      if (!actions[i]) return;
      const q = quoteDelta(line);
      if (q === null) return;
      // simulate on a fresh copy of the same staged state via structured clone of fields
      const c = staged(enemies.map((e) => ({ ...e, intent: e.intent ? { ...e.intent } : null })), { ...pack });
      c.hp = s.hp; c.facing = [...s.facing]; c.grid = s.grid.map((r) => [...r]);
      const hp = c.hp;
      if (!act(c, actions[i])) return;
      checked++;
      assert.equal(hp - c.hp, q, `trial ${trial} line ${i}: quoted ${q} paid ${hp - c.hp} — "${line}"`);
    });
  }
  assert.ok(checked > 1000, `fuzz checked ${checked} prices`);
});

console.log(`\n${passed} tests passed`);
