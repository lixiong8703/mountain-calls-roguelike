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

Every enemy telegraphs its next-turn intent (`w ridge wolf will LUNGE you for 3`),
and the **CHOICES NOW** panel prices every legal answer in exact HP, gear,
terrain and loot before you commit:

- **[F] Strike** — kills, or it lives and its intent lands
- **[V] Shove** — into a chasm (dies, loot lost, span cracks), rock (stunned),
  ice (slides), bramble (tangled)
- **[gear] Spend a verb** — pin with your last piton, throw salt, ring the bell
  (hunters hear it), slick oil, pull with rope
- **[move] Step** — safe tile, or into a crow's shot line

Costs re-price with your HP, pack, terrain and the return phase, so no answer
dominates. Gear is verbs, the pack holds 8, and gates (ice wall, bramble, wind,
dark, chasm) each accept gear, HP, or a longer walk.

After the quest, the pass changes: a bridge span cracks, the clue's region
transforms (meltwater, reversed wind, avalanche), and pass hunters come out.
Win by reaching the R1 home gate alive.

## Play

Serve `game/` statically and open it (offline, no network, no libraries):
`python3 -m http.server --directory game` → http://localhost:8000/?seed=732

Move WASD/arrows · F strike · V shove · 1–9 spend gear · E shrine · . wait ·
R same seed · N new seed.

## Source layout

`game/src/rng.js` seeded RNG · `world.js` nine-region pass, quest, clue, return
transform · `gear.js` gear-as-verbs · `combat.js` telegraphed intents and the
priced-choice panel · `game.js` turn rules · `render.js` ASCII map + panel ·
`shots.js` deterministic screenshot states · `main.js` keyboard/boot.
`main.ts` hands the game in; `tests/logic.test.mjs` proves connectivity over
60 seeds, clue truth, priced choices, quest/return/death/win.

Art: pure ASCII drawn in code — no external art packs, nothing to credit.
Original work; no fork or port of any existing roguelike. MIT licensed.
