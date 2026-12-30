import { Chess } from 'chess.js'
import type { Line, SearchOpts } from './uci'
import { humanMoves, sample } from './human'
import { exchange, uciOf, VAL } from './tactics'

export interface Bot {
  id: string; name: string; rating: number; blurb: string
  /** Weak bots look at every legal move at a shallow depth, then misjudge them on purpose. */
  depth?: number; noise?: number; naive?: number
  /** Chance of playing any legal move at all, the way beginners sometimes do. */
  wild?: number
  /** Plays the moves people at this rating play. The other settings are the fallback when the human model cannot load. */
  maia?: number
  /** Stronger bots use the engine's own strength limiter. */
  elo?: number; movetime?: number
  /** A habit laid over the human moves, so each special rival trains one thing. */
  taste?: 'grab' | 'check' | 'wall'
}

export const BOTS: Bot[] = [
  { id: 'pebble', name: 'Pebble', rating: 300, blurb: 'Moves almost at random. Take whatever is left lying around.', depth: 1, noise: 1000, naive: 0.6, wild: 0.65 },
  { id: 'moss', name: 'Moss', rating: 450, blurb: 'Plays like someone new to the game, with a daydream now and then.', maia: 600, wild: 0.15, depth: 1, noise: 640, naive: 0.42 },
  { id: 'tinder', name: 'Tinder', rating: 600, blurb: 'Goes for early attacks and forgets what is loose at home.', maia: 600, depth: 1, noise: 440, naive: 0.28 },
  { id: 'copper', name: 'Copper', rating: 800, blurb: 'Knows the basic traps, and falls for them too.', maia: 800, depth: 2, noise: 310, naive: 0.18 },
  { id: 'rook-e', name: 'Rookie', rating: 1000, blurb: 'Solid until the position gets messy.', maia: 1000, depth: 3, noise: 230, naive: 0.11 },
  { id: 'cinder', name: 'Cinder', rating: 1200, blurb: 'Punishes loose pieces and simple tactics.', maia: 1200, depth: 5, noise: 155, naive: 0.06 },
  { id: 'onyx', name: 'Onyx', rating: 1400, blurb: 'A steady club player with a plan.', maia: 1400, elo: 1400, movetime: 200 },
  { id: 'quartz', name: 'Quartz', rating: 1600, blurb: 'Positional and patient.', maia: 1600, elo: 1600, movetime: 250 },
  { id: 'obsidian', name: 'Obsidian', rating: 1900, blurb: 'Sharp all round. Expect to suffer.', maia: 1900, elo: 1900, movetime: 300 },
  { id: 'comet', name: 'Comet', rating: 2200, blurb: 'Stockfish, held back to expert strength.', elo: 2200, movetime: 400 },
  { id: 'nova', name: 'Nova', rating: 3000, blurb: 'Stockfish at full power. Here to teach, not to lose.', depth: 14 },
]

/** A rival that is always at your level. Below what the human model covers, stray moves bring it down further. */
export const echo = (rating: number): Bot => ({ id: 'echo', name: 'Echo', rating, blurb: 'Always at your level. It grows when you do.', maia: Math.max(600, rating), wild: Math.max(0, Math.min(0.35, (600 - rating) / 1000)), depth: 1, noise: Math.max(80, 1000 - rating * 0.7), naive: Math.max(0, 0.5 - rating / 2500) })
/** Rivals you unlock. They play at your level, each with one strong habit to learn to handle. */
export const SPECIAL: Pick<Bot, 'id' | 'name' | 'blurb' | 'taste'>[] = [
  { id: 'magpie', name: 'Magpie', taste: 'grab', blurb: 'Grabs anything it can take, even when it should not. Set traps for it.' },
  { id: 'banshee', name: 'Banshee', taste: 'check', blurb: 'Loves giving check. Learn to stay calm and keep your king safe.' },
  { id: 'gargoyle', name: 'Gargoyle', taste: 'wall', blurb: 'Avoids trades and builds a wall. Practice making a plan and breaking through.' },
]
export const special = (id: string, rating: number): Bot => ({ ...echo(rating), ...SPECIAL.find((b) => b.id === id)! })
export const botById = (id: string, rating: number) => BOTS.find((b) => b.id === id) ?? (SPECIAL.some((b) => b.id === id) ? special(id, rating) : echo(rating))
export const botName = (id: string) => (id === 'echo' ? 'Echo' : [...BOTS, ...SPECIAL].find((b) => b.id === id)?.name ?? id)
/** Tilts the human move odds toward the habit without ever forcing a move people would not consider. */
export function flavor(fen: string, odds: Map<string, number>, taste: Bot['taste']) {
  if (!taste) return odds
  const c = new Chess(fen)
  return new Map(c.moves({ verbose: true }).filter((m) => odds.has(uciOf(m))).map((m) => {
    const w = taste === 'grab' ? (m.captured ? 6 : 1) : taste === 'check' ? (/[+#]/.test(m.san) ? 8 : 1) : m.captured ? 0.2 : m.piece === 'p' ? 2 : 1
    return [uciOf(m), odds.get(uciOf(m))! * w]
  }))
}

const gauss = (rng: () => number) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())

export function pickMove(fen: string, lines: Line[], bot: Bot, rng = Math.random): string {
  const c = new Chess(fen)
  const legal = new Map(c.moves({ verbose: true }).map((m) => [uciOf(m), m]))
  if (rng() < (bot.wild ?? 0)) return [...legal.keys()][Math.floor(rng() * legal.size)]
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
  if (bot.maia) {
    try {
      if (rng() < (bot.wild ?? 0)) { const all = new Chess(fen).moves({ verbose: true }); return uciOf(all[Math.floor(rng() * all.length)]) }
      return sample(flavor(fen, await humanMoves(fen, bot.maia), bot.taste), rng)
    } catch { /* fall back to the engine below */ }
  }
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
