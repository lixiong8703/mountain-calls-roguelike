// gear.js — gear is verbs. Every item answers a danger, and every use has a price.
export const GEAR = {
  piton:  { glyph: '!', name: 'iron piton', verb: 'PIN',    hint: 'pin a beast: cancels its intent 2 turns; anchors you in wind' },
  rope:   { glyph: '&', name: 'rope coil',  verb: 'PULL',   hint: 'pull a beast 2 tiles, or lay a bridge over a chasm' },
  salt:   { glyph: ':', name: 'salt pouch', verb: 'THROW',  hint: 'blind a shooter / drive a beast; melts ice walls' },
  bell:   { glyph: 'o', name: 'hand bell',  verb: 'RING',   hint: 'crows flee, wolves hesitate — but hunters hear it' },
  oil:    { glyph: '~', name: 'oil flask',  verb: 'SLICK',  hint: 'slicks stone so chargers slide; burns bramble' },
  lamp:   { glyph: '(', name: 'storm lamp', verb: 'CARRY',  hint: 'passive: you can see in the Dark Gallery' },
  ration: { glyph: '%', name: 'ration',     verb: 'EAT',    hint: 'eat: +5 HP, costs your turn' },
};
export const PACK_CAP = 8;
export const packCount = (pack) => Object.values(pack).reduce((a, b) => a + b, 0);
export function addGear(state, kind) {
  if (packCount(state.pack) >= PACK_CAP) return false;
  state.pack[kind] = (state.pack[kind] || 0) + 1;
  return true;
}
export function spendGear(state, kind) {
  if (!state.pack[kind]) return false;
  state.pack[kind] -= 1;
  if (!state.pack[kind]) delete state.pack[kind];
  return true;
}
export const packList = (state) =>
  Object.entries(state.pack).filter(([k]) => GEAR[k]).map(([k, n], i) => ({ slot: i + 1, kind: k, n, ...GEAR[k] }));
// Which carried verb answers this enemy right now? (for the priced-choice panel)
export function counterVerb(state, enemy) {
  if (!enemy) return null;
  if (state.pack.piton && Math.abs(enemy.x - state.px) + Math.abs(enemy.y - state.py) === 1)
    return { kind: 'piton', text: `PIN ${enemy.name}: spend ${state.pack.piton === 1 ? 'your LAST piton' : '1 piton'}, its ${enemy.intent?.kind || 'intent'} is cancelled 2 turns` };
  if (state.pack.salt && (enemy.type === 'crow' || enemy.type === 'beast'))
    return { kind: 'salt', text: `THROW salt at ${enemy.name}: spend 1 salt, blinded — no shot, it flees` };
  if (state.pack.bell && (enemy.type === 'crow' || enemy.type === 'wolf'))
    return { kind: 'bell', text: `RING bell: ${enemy.name} ${enemy.type === 'crow' ? 'flees' : 'hesitates'}, but a hunter hears it` };
  if (state.pack.oil && enemy.type === 'goat')
    return { kind: 'oil', text: `SLICK the stone with oil: spend 1 flask, its charge slides past you` };
  if (state.pack.rope)
    return { kind: 'rope', text: `PULL ${enemy.name} 2 tiles toward you: spend 1 rope, its aim is ruined` };
  return null;
}
