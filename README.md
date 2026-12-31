# Pixel Chess Trainer

A personal chess trainer with a pixel board. Captured pieces burst into their own pixels, and every move you play gets explained in plain words.

## What it does

- **The path**: 32 short stages in six chapters, from not losing pieces to playing a full plan. Each stage teaches one idea, practices it, tests it, and then looks for it in your own games. Three stars per stage: learned, used in a game, and still there after a break.
- **One button a day**: a short warm-up, the next step on the path, and one game with a single habit to work on. The coach judges the habit, not the result.
- **Level check**: ten quick puzzles find your starting point. After that every puzzle and game adjusts it, and a run of solves or misses shifts the difficulty on the spot.
- **Play** eleven rivals, plus one that always matches your level. Most of them use Maia-3, a model trained on human games, so they make the moves and the mistakes people at that rating really make. The game fills the screen with no scrolling, on a phone too. After each move the coach tells you what it did, what it missed, and what you could have played.
- **Board helpers** mark pieces in danger, pieces you can win, risky squares and the grade of your last move. Each one switches off when you no longer need it.
- **Tactics** from nearly five thousand rated Lichess puzzles, picked so that you solve about four in five.
- **Misses** from games and puzzles come back on a spaced schedule until they stick.
- **Board vision** drills for spotting loose pieces, naming squares and routing knights.
- **Openings** taught with the reason for each move, then repeated from memory on a spaced schedule.
- **Middlegame and endgame** lessons, with positions to play out against the engine.
- **Review** of your games, or any PGN you paste in.
- **Unlocks**: extra looks, blast colors and rivals open along the path. The practice page follows the path order too, and "Show everything" opens all of it at any time.
- **Then and now** compares your recent games with your earlier ones.
- **Settings**: session length, how much the coach says, whether it shows the fix or lets you find it, and the look of the board, in 2D or 2.5D.

Everything runs in the browser. Progress is saved in the browser after every move, including a game in progress. When it runs as a Claude artifact it also keeps a copy in your account, and `src/core/save.ts` joins the copies so neither can wipe the other.

## Why it trains this way

| Method | How it shows up here |
| --- | --- |
| Practice with feedback beats only playing. In [a 2026 study of 44,213 players](https://doi.org/10.1177/09567976261452568), practice activities gave about 3.6 times the rating gain per hour of games. The study is observational. | Each day mixes review, one new step and one coached game |
| Spacing and self-testing had the largest effects in [a meta-analysis of ten learning techniques](https://doi.org/10.3389/feduc.2021.581216) | [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) schedules openings, lessons and misses, and openings are replayed from memory |
| Explaining the idea to yourself | "Why did it work?" after each puzzle |
| Mixing problem types | Earlier ideas return unnamed inside each practice set |
| Keeping it hard, not hopeless. [Theory for simple learners](https://doi.org/10.1038/s41467-019-12552-4) puts the best success rate near 85%, a rough guide for people | Puzzle difficulty aims for 80%, adjustable |

## Run it

```sh
npm install
npm run dev
```

Installing also downloads the Maia-3 model (11 MB). Without it the human-style rivals fall back to Stockfish.

`npm run build` writes a static site to `dist/`.

## How it is put together

| Folder | What is there |
| --- | --- |
| `src/board` | three.js board, pixel and voxel pieces, capture effects, dithered backdrop |
| `src/core` | Stockfish and Maia clients, rivals, tactics detection, explanations, the path, storage |
| `src/data` | the path, openings, lessons, puzzles |
| `src/ui` | screens |
| `scripts` | content checks, puzzle import, rival calibration |

Useful scripts:

- `npm test` runs the unit tests.
- `npm run check:content` checks every opening line and lesson answer with Stockfish.
- `npm run calibrate` plays the rivals against each other. Their ratings are estimates, not official numbers.
- `npm run import:puzzles -- lichess_db_puzzle.csv.zst` rebuilds the puzzle set from the [Lichess puzzle database](https://database.lichess.org/#puzzles).

## Credits and license

GPL-3.0-or-later, because it ships [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0). The rivals use [Maia-3](https://github.com/CSSLab/maia3) by CSSLab, University of Toronto (AGPL-3.0), in the [ONNX conversion by bqrio](https://huggingface.co/bqrio/maia3-onnx), run with ONNX Runtime Web (MIT). Puzzles come from Lichess (CC0). Opening names come from [Lichess](https://github.com/lichess-org/chess-openings) (CC0) by way of `chess-openings-graph` (MIT). Also uses three.js, Preact and chess.js, and the Jersey 10 and Figtree fonts (OFL).
