import { Chess } from 'chess.js'
import type { Line, SearchOpts } from './uci'
import { exchange, uciOf, VAL } from './tactics'

export interface Bot {
  id: string; name: string; rating: number; blurb: string
  /** Weak bots look at every legal move at a shallow depth, then misjudge them on purpose. */
  depth?: number; noise?: number; naive?: number
  /** Stronger bots use the engine's own strength limiter. */
  elo?: number; movetime?: number
}

export const BOTS: Bot[] = [
  { id: 'pebble', name: 'Pebble', rating: 300, blurb: 'Moves almost at random. Take whatever is left lying around.', depth: 1, noise: 1000, naive: 0.6 },
  { id: 'moss', name: 'Moss', rating: 500, blurb: 'Grabs anything it can reach and forgets to look back.', depth: 1, noise: 640, naive: 0.42 },
  { id: 'tinder', name: 'Tinder', rating: 700, blurb: 'Attacks early. Defend calmly and it burns out.', depth: 2, noise: 440, naive: 0.28 },
  { id: 'copper', name: 'Copper', rating: 850, blurb: 'Protects its pieces, but misses forks and pins.', depth: 3, noise: 310, naive: 0.18 },
  { id: 'rook-e', name: 'Rookie', rating: 1000, blurb: 'Solid club beginner. Needs a real plan to beat.', depth: 4, noise: 220, naive: 0.11 },
  { id: 'cinder', name: 'Cinder', rating: 1150, blurb: 'Punishes loose pieces and simple tactics.', depth: 5, noise: 155, naive: 0.06 },
  { id: 'onyx', name: 'Onyx', rating: 1300, blurb: 'Rarely drops a piece. Win it in the endgame.', depth: 6, noise: 110, naive: 0.03 },
  { id: 'quartz', name: 'Quartz', rating: 1500, blurb: 'Positional and patient.', elo: 1500, movetime: 250 },
  { id: 'obsidian', name: 'Obsidian', rating: 1800, blurb: 'Sharp all round. Expect to suffer.', elo: 1800, movetime: 300 },
  { id: 'comet', name: 'Comet', rating: 2200, blurb: 'Expert strength.', elo: 2200, movetime: 400 },
  { id: 'nova', name: 'Nova', rating: 3000, blurb: 'Full engine. Here to teach, not to lose.', depth: 14 },
]

const gauss = (rng: () => number) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())

export function pickMove(fen: string, lines: Line[], bot: Bot, rng = Math.random): string {
  const c = new Chess(fen)
  const legal = new Map(c.moves({ verbose: true }).map((m) => [uciOf(m), m]))
  const noise = bot.noise ?? 0
  const naive = rng() < (bot.naive ?? 0)
  let best = lines[0]?.pv[0] ?? [...legal.keys()][0], top = -Infinity
  for (const l of lines) {
    const m = legal.get(l.pv[0])
    if (!m) continue
    // On a naive turn the bot only sees the move itself, not the answer to it.
    let s = naive
      ? (m.captured ? VAL[m.captured] * 90 : 0) + (m.san.includes('+') ? 60 : 0) + (m.san.includes('#') ? 900 : 0) + (exchange(c, m) > 0 ? 120 : 0)
      : Math.max(-900, Math.min(900, l.cp))
    s += gauss(rng) * noise * (naive ? 0.5 : 1)
    if (s > top) { top = s; best = l.pv[0] }
  }
  return best
}

type Search = (fen: string, o: SearchOpts, signal?: AbortSignal) => Promise<Line[]>

export async function botMove(search: Search, fen: string, bot: Bot, rng = Math.random, signal?: AbortSignal): Promise<string> {
  if (bot.noise) {
    const n = new Chess(fen).moves().length
    return pickMove(fen, await search(fen, { depth: bot.depth, multipv: n }, signal), bot, rng)
  }
  const l = await search(fen, { depth: bot.depth, movetime: bot.movetime, elo: bot.elo }, signal)
  return l[0]?.pv[0]
}

export const expected = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400))
export const newRating = (mine: number, theirs: number, score: number, games: number) =>
  Math.max(100, Math.round(mine + (games < 10 ? 48 : 28) * (score - expected(mine, theirs))))
