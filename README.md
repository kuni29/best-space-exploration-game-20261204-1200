# best-space-exploration-game-20261204-1200

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/kuni29/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/kuni29/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Starfall Cartographer

A top-down 2D space exploration game in plain Canvas 2D + vanilla JavaScript — no libraries, no network requests, all files under `game/`.

You fly a small survey skiff across a procedurally generated sector of six star systems. Fly close to a planet or anomaly and hold **E** to scan it; every survey adds to the discovery log and pays out survey data and alloys. Fuel is a real decision: thrust burns it, stations refuel and repair you, and gas giants let you scoop hydrogen. Asteroid belts dent the hull and solar flares punish anyone lingering near a star.

**Win:** chart 12 sites to complete the survey. **Lose:** hull at 0%, or out of fuel and adrift.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **WASD / Arrows** — thrust & turn (Down is retro-thrust to brake)
- **E** — hold to scan (or drift slowly in range and the surveyor works alone)
- **Click** — set a course; the helm flies it for you
- **Enter** — launch · **R** — retry · **M** — mute

## Screenshots

Staged deterministically from the real rules — the same seed always gives the same frame:

```sh
http://localhost:8080/?shot=start&seed=1    # title over the star map
http://localhost:8080/?shot=play&seed=1     # mid-play, scanning a planet
http://localhost:8080/?shot=station&seed=1  # docked at a station
http://localhost:8080/?shot=end&seed=1      # mission complete
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

## Bounty

Built for the make.fun competition: https://make.fun/c/best-space-exploration-game-20261204-1200

---

<sub>Entered on [make.fun](https://make.fun/?ref=sjptyjw4&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
