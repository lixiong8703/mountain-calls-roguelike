// shots.js — deterministic screenshot states, staged through the real game state
// (same generator, same intent/choice computation; only positions are arranged).
import { createGame, log } from './game.js';
import { refreshIntents } from './combat.js';
import { transformReturn } from './world.js';

export function shotState(name, seed) {
  const s = createGame(seed);
  if (name === 'cover') {
    // One ordinary encounter, four priced answers, TWO live threats: wolf on
    // the bridge span (north), crow holding your column (south, clear line),
    // one piton left, HP low enough that every total matters.
    s.turn = 68; s.hp = 6; s.clueRead = true;
    s.pack = { piton: 1, salt: 1, rope: 1 };
    s.px = 9; s.py = 4; s.facing = [0, -1];
    s.enemies = s.enemies.filter((e) => e.type !== 'wolf' && e.type !== 'crow');
    s.enemies.push(
      { id: 901, type: 'wolf', glyph: 'w', name: 'ridge wolf', x: 9, y: 3, hp: 4, maxHp: 4, intent: null, pinned: 0, fleeing: 0, loot: 'ration' },
      { id: 902, type: 'crow', glyph: 'c', name: 'stone crow', x: 9, y: 7, hp: 2, maxHp: 2, intent: null, pinned: 0, fleeing: 0, loot: 'ration' },
    );
    log(s, 'R7 Chasm Bridges: the wolf holds the span, the crow holds your column.');
  } else if (name === 'clue') {
    s.turn = 18; s.hp = 11; s.clueRead = true;
    s.pack = { piton: 2, salt: 1, bell: 1 }; // pack of 4, full
    s.px = s.clueStone.x; s.py = s.clueStone.y + 1; s.facing = [0, -1];
    log(s, s.clue);
  } else if (name === 'return') {
    s.turn = 121; s.hp = 8; s.clueRead = true; s.questDone = true; s.phase = 'return';
    s.pack = s.questKind === 'relic' ? { rope: 1, ration: 1, relic: 2 } : { rope: 1, salt: 1, ration: 1 };
    s.enemies = s.enemies.filter((e) => e.type !== 'beast');
    log(s, 'Quest done. Home is R1 — but the pass is not the pass you crossed.');
    for (const c of transformReturn(s)) log(s, 'CHANGED: ' + c); // all 4 changes stay in the log tail
    s.px = 9; s.py = 6; s.facing = [-1, 0];
  } else if (name === 'end') {
    s.enemies = s.enemies.filter((e) => e.type !== 'beast'); // quest done: the beast is gone
    s.turn = 134; s.hp = 0; s.clueRead = true; s.questDone = true; s.phase = 'return';
    s.pack = { salt: 1 };
    s.px = 45; s.py = 12; s.kills = 5; s.gearSpent = 7;
    s.over = { win: false, cause: 'pass hunter lunge on the Wind Shelf, coming home' };
    log(s, 'Death ends the run.');
  }
  refreshIntents(s);
  return s;
}
