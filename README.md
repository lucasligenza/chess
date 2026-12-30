# Pixel Chess Trainer

A personal chess trainer with a 2.5D pixel board. Captured pieces burst into their own voxels, and every move you play gets explained in plain words.

## What it does

- **Play** eleven computer rivals, from near-random to full engine strength. After each move the coach tells you what it did, what it missed, and what you could have played.
- **Tactics** puzzles that follow your level, plus a deck built from your own mistakes that comes back until it sticks.
- **Board vision** drills for spotting loose pieces, naming squares and routing knights.
- **Openings** taught with the reason for each move, then repeated from memory on a spaced schedule.
- **Middlegame and endgame** lessons, with positions to play out against the engine.
- **Review** of your games, or any PGN you paste in.
- **Tune** decides how you train: topics, session length, how much the coach says, whether it shows the fix or lets you find it, difficulty, and the look of the board.

Everything runs in the browser. Progress is saved locally.

## Run it

```sh
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`.

## How it is put together

| Folder | What is there |
| --- | --- |
| `src/board` | three.js board, voxel pieces, capture effects, dithered backdrop |
| `src/core` | engine client, rivals, tactics detection, explanations, training plan, storage |
| `src/data` | openings, lessons, puzzles |
| `src/ui` | screens |
| `scripts` | content checks, puzzle mining, rival calibration |

Useful scripts:

- `npm test` runs the unit tests.
- `npm run check:content` checks every opening line and lesson answer with Stockfish.
- `npm run calibrate` plays the rivals against each other. Their ratings are estimates, not official numbers.
- `npm run build:puzzles` mines new puzzles from games between the rivals.

## Credits and license

GPL-3.0-or-later, because it ships [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0). Opening names come from [Lichess](https://github.com/lichess-org/chess-openings) (CC0) by way of `chess-openings-graph` (MIT). Also uses three.js, Preact and chess.js, and the Jersey 10 and Figtree fonts (OFL).
