# kart-racer-game

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/herosmeal/kart-racer-game/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/herosmeal/kart-racer-game/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Turbo Sprocket GP** is an original top-down kart racer: eight karts, three laps of the Sunset Cove Circuit, item crates, drifting with mini-turbo payouts, boost pads, a sandy shortcut across the hairpin, and seven AI rivals who dodge your soap slicks and fire rockets back. Pure static files, no build step, no network requests, all art drawn in code and all sound synthesised with WebAudio.

## The race

You start eighth on the grid behind Juno, Pip, Zara, Milo, Nova, Bram and Felix. The lights count down — tap the throttle just as they go green for a launch boost, hold it too long and you burn out in a cloud of your own enthusiasm. Three laps of Sunset Cove: a grandstand straight, a fast eastern sweep, an infield kink, the top hairpin, and a western descent past the lake. Cross the line first and the trophy (and the confetti) is yours.

- **Items** — drive through a glowing crate and the roulette rolls a Turbo Can (boost), a Soap Slick (dropped behind you), a Bubble Shield (eats one hit) or a Homing Rocket (hunts the kart ahead). The roll is weighted by position: leaders mostly defend, the back of the field gets the comeback tools.
- **Drifting** — hold Shift or Space and steer at speed to slide. Release after a short slide for a blue mini-turbo, hold it longer for the orange one. The charge meter under the item slot shows your progress.
- **Boost pads** — chevron pads on corner exits pay out a burst of speed; one more is buried in the shortcut.
- **The shortcut** — a dirt cut across the top hairpin, slower than asphalt but much shorter, with a boost pad in the middle. The AI never takes it. Grass, by contrast, is slow, and if you strand yourself in the long grass the cove marshal fishes you back onto the road.
- **Rivals with habits** — each AI driver holds a racing line, brakes for corners, drifts the hairpin, dodges slicks, uses items with intent, and rubber-bands gently so the pack stays honest. Three classes (Cruise, Grand Prix, Turbo) set their pace.
- **Presentation** — title screen with paint and class pickers, start lights, live standings, minimap, speedometer, lap and best-lap timing, final-lap banner, pause, results table with best laps, skid marks, drift smoke, boost flames, confetti, and a fully synthesised soundtrack of engine hum, screech, jingles and fanfare.

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` or `Space` | Drift (release for mini-turbo) |
| `E` / `F` | Use item |
| `P` / `Esc` | Pause |
| `M` | Mute |
| `Enter` | Start / race again |
| Mouse | Click menus; hold on the track to steer toward the pointer |

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too; the game loads nothing from the network and plays fully offline. `main.ts` is the make.fun hand-in program: it copies `game/` and `screenshots/` to the output directory (`MAKEFUN_OUTPUT_DIR`, or `/output` in the grader) and writes `dossier.json` with the vendored library in `vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Deterministic screenshot scenes are built in: open `?shot=grid`, `?shot=race`, `?shot=final` or `?shot=finish` (with `&seed=<anything>`) and the game fast-forwards a real seeded race to that moment. The same seed always replays the same race — simulation runs at a fixed 60 Hz timestep from a seeded RNG.

## Layout

- `game/index.html` — the page; everything else is ES modules under `game/src/`
- `game/src/config.js` — racers, items, physics constants
- `game/src/track.js` — Sunset Cove Circuit geometry, surfaces, grid, crates, pads, scenery
- `game/src/race.js` — simulation: kart physics, drifting, AI drivers, laps and places
- `game/src/items.js` — the item roulette and item effects
- `game/src/render.js` — the painted cove, karts, rockets, particles
- `game/src/hud.js` — HUD, minimap, title / pause / results screens
- `game/src/input.js`, `game/src/audio.js`, `game/src/shots.js`, `game/src/main.js` — input, synthesised sound, screenshot staging, boot and modes

---

<sub>Entered on [make.fun](https://make.fun/?ref=k2gx7yjv&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
