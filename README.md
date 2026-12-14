# Mimi's Market Defense — 6 classes, 12 mornings, 6 pest kinds, sambal chain bursts, exact DMG/HIT/KO forecasts, boss Raja Tikus

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/banakaba619-pecut/mimis-market-defense/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/banakaba619-pecut/mimis-market-defense/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Mimi the orange tabby captain and her market squad defend the stalls of a
bright Indonesian morning market from rats, crows, monkeys, boars and snakes —
12 mornings (05:40 → 11:30) ending with RAJA TIKUS, King of Rats.

## How to play

- **Turn order** — initiative strip on top; speed decides who acts. Blue tiles
  are move range, red dashed tiles are attack range (overlay never hides the board).
- **Damage preview** — click a pest to see giant DMG / HIT% / KO% numbers and
  the exact math before striking: base + flank/back + stall/crate cover + roof
  elevation + chain = total, hit breakdown, and the named miss reason.
  Click again to attack. A giant HP pill floats above the previewed pest,
  and Mimi calls "Chain them!" in a speech bubble while a chain strike is
  previewed. The battle log explains why every hit/miss happened.
- **SAMBAL HEAT → CHAIN BURST** — Heat rises +1 every round (the big red
  SAMBAL HEAT banner strip under the turn order shows the clock), allies beside the attacker add +2 dmg each and
  +1 Heat per chain. At 6+ Heat, spend it on a Sambal Burst that burns every
  pest within 2 tiles of a target.
- **6 classes** — Mimi Captain Cat (Rally heal), Sari Chili Thrower (Sambal
  Bomb AoE), Bimo Broom Sweeper (push), Nenek Basket Guard (shield),
  Pak Dedi Fishmonger (slow), Kiki Kid Slinger (double shot).
- **Terrain** — stall = cover + blocks shots, crates = cover, roof = +1 range
  and +15% hit, sambal spill = pulsing orange hazard labelled +3 DMG, cart = pushable blocker, spice sacks
  = +morale, drain = slow. Facing matters: flank +2, back +3.
- **Forecast** — intent bubbles above every pest show its plan with the exact
  damage (`⚔ Mimi -6`, `⚔ STALL -5`), red target lines mark the threatened
  tile, and the ⏭ NEXT strip names the next two pests in turn order and their
  targets. A giant objective banner above the board counts live
  (`DEFEND 5 STALLS · ROUT 5 PESTS`) beside a `MAP 3 · ★★★ TARGET` chip;
  the nearest pest's attack range is a labelled transparent-red overlay
  (`RAT RANGE 1`). A giant SCORE pill in the top HUD carries the live star
  target (win ★ · 5 standing ★ · win by round 6 stall-safe ★ — the exact
  conditions the engine awards); scale chips (6 classes · 12 mornings ·
  6 pests) sit beside it; a chain kill pops a big KO! banner with a
  particle burst, squad level-ups (maps 5 and 9) ring Mimi in gold stars;
  morning mist and angled sun rays drift over the market,
  and Mimi leans in with a raised claw when previewing a chain strike.
  Defend maps: lose 2 stalls and you lose.
- **Campaign** — 12 named mornings with a mini-map in the battle panel
  (stars, current morning, locked mornings), gold, 8 gear items in the shop,
  a market ledger, morale + freshness meters, 3 difficulties
  (SANTAI / NORMAL / PASAR PRO), deterministic `?seed=`, procedural WebAudio.

Keys: click move/attack · Arrows/WASD + ENTER · SPACE end turn ·
1 attack · 2 ability · 3 burst · H help · P pause · M mute. Zero network requests.

## Run locally

```sh
node serve.ts        # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier like the grader
```

Source layout: `game/src/data.js` (6 classes, 6 pest types, 12 maps, 8 gear),
`engine.js` (grid, BFS movement, forecast math, chain burst, foe AI, intents),
`art.js` (unit silhouettes + terrain), `audio.js` (procedural WebAudio),
`rng.js` (seeded RNG), `main.js` (screens, HUD, input, screenshot setups).
