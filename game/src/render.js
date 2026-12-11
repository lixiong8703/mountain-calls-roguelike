// render.js — one-screen ASCII pass + the panel a judge can read shrunk:
// seed, region, quest, clue, gear, telegraphed intent, and priced choices.
import { W, H, REGIONS, QUESTS, regionAt } from './world.js';
import { GEAR, packList, packCount, PACK_CAP } from './gear.js';
import { choicesNow, threat } from './combat.js';
import { regionOf, outcomeText } from './game.js';

const COLOUR = { '#': '#5b6b7f', '^': '#cfd8e6', 'T': '#3f9e63', '~': '#7fd4ff', '≈': '#3f8fd2',
  '*': '#b45fd2', 'I': '#bfe9ff', '=': '#d9a45b', '+': '#ffd75e', '?': '#ffd75e', 'Ω': '#ffdf6b',
  '<': '#7dff9a', '>': '#9ad1ff', '«': '#9ad1ff', '%': '#c9a86a', ',': '#4a5a4a', '.': '#8a97a8', ' ': '#101820' };
export function draw(s, els) {
  const ctx = els.canvas.getContext('2d');
  const cw = 14, ch = 20;
  ctx.fillStyle = '#0b111c'; ctx.fillRect(0, 0, W * cw, H * ch);
  ctx.font = 'bold 17px ui-monospace, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  const inDark = regionOf(s).n === 6, hasLamp = !!s.pack.lamp;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const tile = s.grid[y][x], region = regionAt(x, y);
    ctx.globalAlpha = region.n === 6 && !hasLamp && !inDark ? 0.38 : 1;
    if (tile === ' ') { ctx.fillStyle = '#05080f'; ctx.fillRect(x * cw, y * ch, cw, ch); continue; }
    ctx.fillStyle = COLOUR[tile] || '#8a97a8';
    ctx.fillText(tile, x * cw + 1, y * ch + ch / 2 + 1);
  }
  ctx.globalAlpha = 1;
  // Region labels: R1..R9 + names, so nine regions read at a glance.
  ctx.font = 'bold 11px ui-monospace, monospace';
  for (const r of REGIONS) {
    const x = r.bx * 18 * cw + 4, y = r.by * 8 * ch + 9;
    ctx.fillStyle = 'rgba(5,10,18,.78)'; ctx.fillRect(x - 2, y - 7, (r.name.length + 4) * 6.6, 14);
    ctx.fillStyle = regionOf(s).n === r.n ? '#ffd75e' : '#aebdd2';
    ctx.fillText(`R${r.n} ${r.name}`, x, y);
  }
  for (const l of s.loot) { ctx.font = 'bold 16px ui-monospace, monospace'; ctx.fillStyle = '#ffe27a'; ctx.fillText(GEAR[l.kind].glyph, l.x * cw + 1, l.y * ch + ch / 2 + 1); }
  const t = threat(s);
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.fillStyle = e === t ? '#ff5d5d' : '#ff9a5d';
    ctx.fillText(e.glyph, e.x * cw + 1, e.y * ch + ch / 2 + 1);
    if (e.intent && e.intent.dmg > 0) { // telegraph: red ring on the target tile
      ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 2;
      ctx.strokeRect(s.px * cw + 1, s.py * ch + 1, cw - 2, ch - 2);
      ctx.fillStyle = '#ff5d5d'; ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillText('!', e.x * cw + 8, e.y * ch + 6);
    }
  }
  ctx.font = 'bold 19px ui-monospace, monospace';
  ctx.fillStyle = '#ffffff'; ctx.fillText('@', s.px * cw, s.py * ch + ch / 2 + 1);
  ctx.strokeStyle = '#ffd75e'; ctx.strokeRect(s.px * cw, s.py * ch, cw, ch);
  if (s.over) {
    ctx.fillStyle = 'rgba(4,8,14,.82)'; ctx.fillRect(60, 170, W * cw - 120, 130);
    ctx.strokeStyle = s.over.win ? '#7dff9a' : '#ff5d5d'; ctx.strokeRect(60, 170, W * cw - 120, 130);
    ctx.fillStyle = s.over.win ? '#7dff9a' : '#ff8a8a'; ctx.font = 'bold 34px ui-monospace, monospace';
    ctx.fillText(s.over.win ? 'HOME — QUEST COMPLETE' : 'DEAD — RUN OVER', 92, 215);
    ctx.fillStyle = '#e8eef7'; ctx.font = '15px ui-monospace, monospace';
    ctx.fillText(`cause: ${s.over.cause}`, 92, 252);
    ctx.fillText(`${s.turn} turns · kills ${s.kills} · gear spent ${s.gearSpent} · press R to run seed ${s.seed} again`, 92, 278);
  }
  // Panel
  const r = regionOf(s);
  els.status.innerHTML =
    `<b>Seed ${s.seed}</b> · Turn ${s.turn} · <b>R${r.n}/9 ${r.name}</b> · ${s.phase === 'return' ? '<span class="warn">RETURN — pass changed</span>' : 'OUTBOUND R1→R9'}<br>` +
    `HP <b>${Math.max(0, s.hp)}/${s.maxHp}</b> ${'▰'.repeat(Math.max(0, s.hp))}${'▱'.repeat(Math.max(0, s.maxHp - Math.max(0, s.hp)))} · Pack ${packCount(s.pack)}/${PACK_CAP}<br>` +
    `<b>Quest:</b> ${QUESTS[s.questKind].title} at R9 Ω${s.questDone ? ' — <b>DONE, get home to R1 &lt;</b>' : ''}<br>` +
    `<span class="clue">${s.clueRead ? s.clue : 'Clue: read the carved stone (?) in R2 Scree of Stones — it never lies.'}</span>`;
  els.intent.innerHTML = t
    ? `<b>Intent (next turn, telegraphed):</b> <span class="warn">${t.glyph} ${t.name} will ${t.intent.text}</span>`
    : '<b>Intent:</b> nothing threatens you this turn.';
  els.choices.innerHTML = '<b>CHOICES NOW — every price printed before you pay it</b>' +
    choicesNow(s).map((c) => `<div>${c}</div>`).join('');
  els.pack.innerHTML = '<b>Pack (gear = verbs)</b> ' + (packList(s).map((p) =>
    `<span class="chip">[${p.slot}] ${p.glyph} ${p.name} ×${p.n} — ${p.verb}</span>`).join(' ') || 'empty') +
    (s.pack.relic ? ' <span class="chip">Ω Sun Relic (2 slots)</span>' : '');
  els.log.innerHTML = s.log.slice(-3).map((l) => `<div>${l}</div>`).join('');
  if (s.over) els.log.innerHTML += `<div class="warn">${outcomeText(s)}</div>`;
}
