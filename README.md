# @ When the Mountain Calls — ASCII roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/lixiong8703/mountain-calls-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/lixiong8703/mountain-calls-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**Nine regions. One quest. Every price printed before you pay it.**

An original desktop-browser ASCII roguelike. One `@` crosses a seeded mountain
pass of nine connected regions (R1 Trailhead Pines → R9 Summit Shrine), one
keyboard turn at a time. Each seed sets exactly one quest — recover the relic,
break the curse, or drive out the beast. A carved clue stone in R2 tells the
truth: the quest, the gear to bring, and which region will change on the way
back. Death ends the run; the outcome is reported.

## The ordinary encounter is the game

Every enemy telegraphs its next-turn intent with an arrow and words
(`w ridge wolf will LUNGE you for 2`), and the **CHOICES NOW** panel prices
four answers in exact HP, gear, terrain and loot before you commit. Each
price totals **every** damaging intent that will still land that turn —
cover shot: strike the wolf and you take 4 (wolf 2 + crow 2); shove it into
the chasm, pin it with your last piton, or step south, and the crow's 2
still lands. Retreating out of range or behind rock really does make a
telegraphed shot/charge miss, and the panel prices that too. Prices are
not modelled: the panel simulates each answer through the real turn
(enemy movement, deaths, teleports, knockback, quest rest) on a cloned
state and prints the HP difference — a fuzz test checks quoted vs paid
HP over 2000 dense random encounters:

- **[F] Strike** — kills, or it lives and its intent lands
- **[V] Shove** — into a chasm (dies, loot lost, span cracks), rock (stunned),
  ice (slides), bramble (tangled)
- **[gear] Spend a verb** — pin with your last piton, throw salt at the
  nearest beast, ring the bell (only beasts within 6 flee; hunters hear it),
  slick oil so a charge slides past, pull with rope (2–4 tiles only)
- **[move] Step** — cheapest of 4, priced with terrain, wind push, ice
  slide, and every intent that still lands where you end up

Prices re-price with state: a total at or above your HP is flagged LETHAL,
spending your last piton/salt/rope is named, and return-phase hunters join
the totals. Gear is verbs and the pack holds **4** — pickups force drop
choices (`X` drops, `Shift+slot` drops that item; the relic fills 2 slots).
Gates each accept gear, HP, or a longer walk: ice wall (salt/oil/strike for
2 HP; bare ice slides you unless you carry salt), bramble (oil, or 1 HP),
wind (rope/piton anchor, or be shoved), the Dark Gallery (without the storm
lamp, intents and prices are hidden), chasm (rope bridge or the long span).

After the quest, the pass changes: the high bridge span cracks, the clue's
region transforms (meltwater, reversed wind, avalanche sealing the old R6
gate with a walkable crack north), and pass hunters come out on free tiles
in R4 and R8. The way home always stays walkable (BFS-tested over seeds).
Win by reaching the R1 home gate alive. The curse-stone refuses a 4 HP
payment that would kill you — that is death, not completion.

## Play

Serve `game/` statically and open it (offline, no network, no libraries):
`python3 -m http.server --directory game` → http://localhost:8000/?seed=732

Move WASD/arrows · F strike · V shove · 1–9 spend gear · X drop · E shrine · . wait ·
R same seed · N new seed.

## Source layout

`game/src/rng.js` seeded RNG · `world.js` nine-region pass, quest, clue, return
transform · `gear.js` gear-as-verbs · `combat.js` telegraphed intents and the
priced-choice panel · `game.js` turn rules · `render.js` ASCII map + panel ·
`shots.js` deterministic screenshot states · `main.js` keyboard/boot.
`main.ts` hands the game in; `tests/logic.test.mjs` proves connectivity and
return-route BFS over seeds, clue truth, multi-threat priced choices matched
against `act()` HP deltas, intent range/line validity, gear targeting,
pack-of-4 drops, dark/ice/wind gates, quest/return/death/win.

Art: pure ASCII drawn in code — no external art packs, nothing to credit.
Original work; no fork or port of any existing roguelike. MIT licensed.
