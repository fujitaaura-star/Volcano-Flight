# Volcano Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/fujitaaura-star/Volcano-Flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/fujitaaura-star/Volcano-Flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A complete 3D flight game that runs offline in a desktop browser from its
own files: open `game/index.html`, no server, no install, no internet.

Fly a courier plane around a smoking volcanic island at golden hour. Deliver
three postcards — around the crater, over the lake, down the coast to the
lighthouse — then bring her home and land on Runway 36. The rings are the
road. The landing is the hard part: too fast, too slow, or at the wrong
angle, and she is a write-off.

## How to play

- **Arrow keys** — pitch and roll (Up climbs, Down descends)
- **W / S** — throttle up / down (Shift / Ctrl work too)
- **F** — flaps (F0 / F1 / F2; flaps buy lift at the cost of drag)
- **B** — brakes (toggle, only bite on the ground)
- **V** — view: chase / cockpit / cinematic
- **Mouse** — a gentle virtual stick
- **P** — pause, **M** — mute, **R** — fly again after a crash or a landing

Take off from the runway, follow the amber rings, mind the stall speed
(the HUD warns you), and land straight, level and slow on the centreline.
A good landing scores on sink rate, bank, heading and centreline.

## What is in here

- `game/index.html` — the page: canvas, HUD, title / pause / end screens
- `game/src/` — the game, plain ES modules, one job per file:
  - `config.js` — every tuning number and colour
  - `random.js` — seeded noise, so one seed builds one island
  - `world.js` — the island: heightfield, volcano, rings, trees, clouds
  - `plane.js` — the flight model: lift, drag, stall, flaps, landing grade
  - `missions.js` — the courier run: three deliveries, then home
  - `input.js` — keyboard and mouse
  - `audio.js` — synthesised engine, wind, rings and thuds (WebAudio, no files)
  - `render.js` — the Three.js scene: terrain, sky, plane, rings, cameras
  - `hud.js` — read-outs and five analogue dials
  - `shots.js` — the autopilot that stages the screenshots
  - `main.js` — boot, the fixed-step loop and the four screens
- `game/vendor/three.module.min.js` — Three.js r160, MIT, vendored locally
  so the game never touches the network
- `main.ts` — the hand-in program (Node 22, standard library only): copies
  `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`
- `screenshots/` — four real renders of this game's own code

## Credits

- Three.js (MIT) — vendored under `game/vendor/`
- Everything else in `game/src/` was written for this entry.
- Entry for the make.fun bounty "Make the best flight game"
  (`best-flight-game-20261126-0057`), built by @fujita-aura.

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards
