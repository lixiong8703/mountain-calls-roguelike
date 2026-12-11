// main.js — boot and keyboard. One key = one turn. Desktop browser, offline.
import { createGame, act } from './game.js';
import { draw } from './render.js';
import { shotState } from './shots.js';
import { packList } from './gear.js';

const els = Object.fromEntries(['canvas', 'status', 'intent', 'choices', 'pack', 'log']
  .map((id) => [id, document.getElementById(id)]));
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || '732';
let state = params.get('shot') ? shotState(params.get('shot'), seed) : createGame(seed);
const render = () => draw(state, els);
render();

const MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0] };
addEventListener('keydown', (ev) => {
  const key = ev.key;
  if (MOVES[key]) { ev.preventDefault(); act(state, { type: 'move', dx: MOVES[key][0], dy: MOVES[key][1] }); }
  else if (key === 'f' || key === 'F') act(state, { type: 'strike' });
  else if (key === 'v' || key === 'V') act(state, { type: 'shove' });
  else if (key === '.') act(state, { type: 'wait' });
  else if (key === 'e' || key === 'E' || key === 'Enter') act(state, { type: 'interact' });
  else if (/^[1-9]$/.test(key)) {
    const item = packList(state)[Number(key) - 1];
    if (item) act(state, { type: 'gear', kind: item.kind });
  }
  else if (/^[!@#$%^&*(]$/.test(key)) { // Shift+slot drops that item (free)
    const item = packList(state)['!@#$%^&*('.indexOf(key)];
    if (item) act(state, { type: 'drop', kind: item.kind });
  }
  else if (key === 'x' || key === 'X') act(state, { type: 'drop' });
  else if (key === 'r' || key === 'R') state = createGame(seed);
  else if (key === 'n' || key === 'N') state = createGame(String(Math.floor(Math.random() * 90000 + 1000)));
  else return;
  render();
});
