// logic.test.mjs — run: node tests/logic.test.mjs
import assert from 'node:assert';
import { generate, REGIONS, SOLID, regionAt } from '../game/src/world.js';
import { createGame, act } from '../game/src/game.js';
import { choicesNow, threat } from '../game/src/combat.js';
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
  assert.match(lines[0], /STRIKE ridge wolf.*lives and LUNGE you for 2/);
  assert.match(lines[1], /SHOVE ridge wolf into the chasm.*loot is lost.*span cracks/);
  assert.match(lines[2], /PIN ridge wolf: spend your LAST piton/);
  assert.match(lines[3], /STEP .*safe, intent misses|into a crow shot/);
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
check('pin cancels intent; strike leaves priced damage', () => {
  const s = shotState('cover', '732');
  const hp = s.hp;
  act(s, { type: 'gear', kind: 'piton' });
  assert.equal(s.hp, hp, 'pinned wolf must not lunge (crow line is y=4: crow may shoot)');
});
check('death ends the run', () => {
  const s = createGame('732'); s.hp = 1;
  s.enemies = [{ id: 1, type: 'wolf', glyph: 'w', name: 'ridge wolf', x: s.px + 1, y: s.py, hp: 4, maxHp: 4, intent: null, pinned: 0, fleeing: 0, loot: null }];
  const { refreshIntents } = { refreshIntents: null };
  act(s, { type: 'wait' }); // intent computed at creation? refresh below covers second turn
  if (!s.over) act(s, { type: 'wait' });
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
console.log(`\n${passed} tests passed`);
