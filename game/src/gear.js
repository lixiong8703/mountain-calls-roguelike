// gear.js — gear is verbs. Every item answers a danger, and every use has a price.
export const GEAR = {
  piton:  { glyph: '!', name: 'iron piton', verb: 'PIN',    hint: 'pin a beast: cancels its intent 2 turns; anchors you in wind' },
  rope:   { glyph: '&', name: 'rope coil',  verb: 'PULL',   hint: 'pull the nearest beast 2-4 away toward you, or bridge a chasm you face; anchors wind' },
  salt:   { glyph: ':', name: 'salt pouch', verb: 'THROW',  hint: 'blind the nearest beast within 6; melts ice walls; grip on ice' },
  bell:   { glyph: 'o', name: 'hand bell',  verb: 'RING',   hint: 'crows/wolves/beast within 6 flee — but hunters hear it' },
  oil:    { glyph: 'f', name: 'oil flask',  verb: 'SLICK',  hint: 'slick plain stone under you so chargers slide past; burns bramble, cracks ice' },
  lamp:   { glyph: '(', name: 'storm lamp', verb: 'CARRY',  hint: 'passive: reveals intents and prices in the Dark Gallery (R6)' },
  ration: { glyph: '%', name: 'ration',     verb: 'EAT',    hint: 'eat: +5 HP, costs your turn' },
};
export const PACK_CAP = 4; // REQ S4: pack of 4 — pickups force drop choices (X / Shift+slot)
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
