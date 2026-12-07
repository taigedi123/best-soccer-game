# best-soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/taigedi123/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/taigedi123/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Ember Kickoff is a complete 5v5 arcade soccer game — Ember Foxes vs Tide Rovers — that plays offline in a desktop browser. Two-minute matches with a scoreboard and clock, keyboard and mouse controls, AI teammates, charge shots, passes and goalkeeper saves, and a full-time result screen.

## How to play

- **Keyboard:** arrow keys or WASD to move, Space to shoot (hold to charge), X to pass, Tab to switch player, P to pause, R to restart, M to mute.
- **Mouse:** click to steer the selected player toward the pointer; click the ball to shoot toward the goal.

## Run it

```sh
python3 -m http.server 8000 --directory game
# open http://localhost:8000
```

No build step, no network: every file the game loads sits under `game/`.

## Layout

- `game/index.html` — the page; `game/src/main.js` boots the game; `game/src/world.js`, `game/src/ai.js`, `game/src/render.js`, `game/src/input.js`, `game/src/audio.js`, `game/src/config.js` and `game/src/shots.js` are the match engine, AI, rendering, input, synthesised sound, tuning and screenshot staging.
- `main.ts` — the hand-in program (Node 22, stdlib only): copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.
- `screenshots/` — four real renders of the game in a browser.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=tks0yd5k&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
