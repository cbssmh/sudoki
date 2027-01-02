# Sudoki

An ad-free sudoku that works offline: open, play, leave. No account, timer or ranking. Each level keeps its own unfinished puzzle. Every solved puzzle uncovers one piece of a cat picture, kept on the device.

<p align="center">
  <img src="docs/play.png" width="30%" alt="A puzzle in progress, with Kiki the cat peeking over the board">
  <img src="docs/win.png" width="30%" alt="The finished screen, showing seven of nine pieces of a cat picture">
  <img src="docs/cats.png" width="30%" alt="My cats: two complete pictures and one still being collected">
</p>

**Play:** https://cbssmh.github.io/sudoki/
On iPhone: Safari → Share → Add to Home Screen (keep "Open as Web App" on).

## Puzzles

Every puzzle has exactly one solution and never needs guessing. Levels are set by the technique required:

| Level | Needs | Givens |
|---|---|---|
| Easy | hidden singles | 40 |
| Medium | naked singles as well | 30 |
| Hard | locked candidates or pairs | 22–28 |

## Code

Plain HTML, CSS and JavaScript with no dependencies or build step.

- `sudoku.js` — generator and grader
- `app.js` — game state and screen
- `sw.js` — offline cache. A new cat picture goes into `PICTURES` in `app.js` (at the end) and into `FILES` here. Bump `CACHE` on every deploy, or installed apps keep the old version.

## Tests

```sh
node tests/gen.test.js      # 200 puzzles per level, uniqueness checked by a separate solver
pip install playwright && playwright install chromium
python3 tests/ui.test.py    # play through, save and resume, offline, screen sizes
python3 tests/sw.test.py    # update replaces the old cache; weak network still opens
```

Design decisions and troubleshooting are recorded in [DEVLOG.md](DEVLOG.md).
