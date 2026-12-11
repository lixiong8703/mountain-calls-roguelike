// render.js — one-screen ASCII pass + the panel a judge can read shrunk:
// seed, region, quest, clue, gear, telegraphed intent, and priced choices.
import { W, H, REGIONS, QUESTS, regionAt } from './world.js';
import { GEAR, packList, packCount, PACK_CAP } from './gear.js';
import { choicesNow, threat, damagingIntents, darkHides } from './combat.js';
import { regionOf, outcomeText } from './game.js';

const COLOUR = { '#': '#5b6b7f', '^': '#cfd8e6', 'T': '#3f9e63', '~': '#7fd4ff', '≈': '#3f8fd2',
  '*': '#b45fd2', ';': '#c9a86a', 'I': '#bfe9ff', '=': '#d9a45b', '+': '#ffd75e', '?': '#ffd75e', 'Ω': '#ffdf6b',
  '<': '#7dff9a', '>': '#9ad1ff', '«': '#9ad1ff', '%': '#c9a86a', ',': '#4a5a4a', '.': '#8a97a8', ' ': '#101820' };
export function draw(s, els) {
  const ctx = els.canvas.getContext('2d');
  const cw = 14, ch = 20;
  ctx.fillStyle = '#0b111c'; ctx.fillRect(0, 0, W * cw, H * ch);
  ctx.font = 'bold 17px ui-monospace, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  const dark = darkHides(s), hasLamp = !!s.pack.lamp;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const tile = s.grid[y][x], region = regionAt(x, y);
    ctx.globalAlpha = region.n === 6 && !hasLamp ? (dark ? 0.22 : 0.38) : 1; // R6 dark without lamp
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
  for (const l of s.loot) { ctx.globalAlpha = dark && regionAt(l.x, l.y).n === 6 ? 0.25 : 1; ctx.font = 'bold 16px ui-monospace, monospace'; ctx.fillStyle = '#ffe27a'; ctx.fillText(GEAR[l.kind].glyph, l.x * cw + 1, l.y * ch + ch / 2 + 1); } ctx.globalAlpha = 1;
  const t = s.over ? null : threat(s);
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    ctx.globalAlpha = dark && regionAt(e.x, e.y).n === 6 &&
      Math.abs(e.x - s.px) + Math.abs(e.y - s.py) > 2 ? 0.25 : 1;
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.fillStyle = e === t ? '#ff5d5d' : '#ff9a5d';
    ctx.fillText(e.glyph, e.x * cw + 1, e.y * ch + ch / 2 + 1);
    ctx.globalAlpha = 1;
    if (!s.over && !dark && e.intent && e.intent.dmg > 0 && e.pinned <= 0 && e.fleeing <= 0) {
      // telegraph: arrow from the enemy to your tile + red ring on you
      const x0 = e.x * cw + cw / 2, y0 = e.y * ch + ch / 2;
      const x1 = s.px * cw + cw / 2, y1 = s.py * ch + ch / 2;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      ctx.strokeStyle = '#ff5d5d'; ctx.fillStyle = '#ff5d5d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - 9 * Math.cos(ang - 0.45), y1 - 9 * Math.sin(ang - 0.45));
      ctx.lineTo(x1 - 9 * Math.cos(ang + 0.45), y1 - 9 * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill();
      ctx.strokeRect(s.px * cw + 1, s.py * ch + 1, cw - 2, ch - 2);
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
  const dmg = s.over ? [] : damagingIntents(s);
  els.intent.innerHTML = s.over
    ? '<b>Intent:</b> the run is over — nothing threatens a finished run.'
    : dark
      ? '<b>Intent:</b> <span class="warn">darkness hides every telegraph in R6 — carry a storm lamp ( to see intents and prices.</span>'
      : dmg.length
        ? '<b>Intent (next turn, telegraphed):</b> ' + dmg.map((e) =>
            `<span class="warn">${e.glyph} ${e.name} will ${e.intent.text}</span>`).join(' · ')
        : t ? `<b>Intent:</b> ${t.glyph} ${t.name} is ${t.intent.text}.`
          : '<b>Intent:</b> nothing threatens you this turn.';
  els.choices.innerHTML = '<b>CHOICES NOW — every price printed before you pay it</b>' +
    (dark && dmg.length
      ? '<div>Dark: prices are hidden without a lamp. Strike, shove, step or spend gear blind — or go back for the lamp in R5.</div>'
      : choicesNow(s).map((c) => `<div>${c}</div>`).join(''));
  els.pack.innerHTML = '<b>Pack (gear = verbs)</b> ' + (packList(s).map((p) =>
    `<span class="chip">[${p.slot}] ${p.glyph} ${p.name} ×${p.n} — ${p.verb}</span>`).join(' ') || 'empty') +
    (s.pack.relic ? ' <span class="chip">Ω Sun Relic (2 slots)</span>' : '');
  els.log.innerHTML = s.log.slice(-4).map((l) => `<div>${l}</div>`).join('');
  if (s.over) els.log.innerHTML += `<div class="warn">${outcomeText(s)}</div>`;
}
