import type { State } from './store'
export interface Puzzle { fen: string; last: string; line: string[]; theme: string; rating: number; phase: string }
let all: Puzzle[] | null = null
export async function loadPuzzles(): Promise<Puzzle[]> {
  if (!all) all = ((await import('../data/puzzles.json')).default as [string, string, string, string, number, string][]).map(([fen, last, line, theme, rating, phase]) => ({ fen, last, line: line.split(' '), theme, rating, phase }))
  return all
}
export const THEMES: { id: string; label: string; match: string[] }[] = [
  { id: 'free', label: 'Free pieces', match: ['free', 'capture'] },
  { id: 'fork', label: 'Forks', match: ['fork'] },
  { id: 'pin', label: 'Pins and skewers', match: ['pin', 'skewer'] },
  { id: 'discovered', label: 'Discovered attacks', match: ['discovered'] },
  { id: 'trapped', label: 'Trapped pieces', match: ['trapped'] },
  { id: 'mate', label: 'Checkmates', match: ['mate1', 'mate2', 'mate3'] },
  { id: 'promotion', label: 'Promotion', match: ['promotion'] },
  { id: 'defend', label: 'Defending', match: ['defend'] },
]
export const themeOf = (p: Puzzle) => THEMES.find((t) => t.match.includes(p.theme))!
export const KEY = (p: Puzzle) => p.fen.split(' ').slice(0, 2).join(' ')

/** The question to answer after solving: naming the idea is what makes it transfer to your own games. */
export const IDEA: Record<string, string> = {
  free: 'A piece had no defender', fork: 'One piece hit two targets', pin: 'A piece was stuck in front of a better one', skewer: 'The better piece had to move and exposed another',
  discovered: 'Moving one piece opened a line for another', trapped: 'A piece had nowhere to go', mate1: 'The king had no escape', mate2: 'The king had no escape', mate3: 'The king had no escape', promotion: 'A pawn became a queen', defend: 'It stopped their threat first',
}
/** About four in five right keeps it hard enough to teach and easy enough to keep going. */
const SUCCESS = { [-1]: 0.9, 0: 0.8, 1: 0.65 }
export const targetRating = (s: State) => s.puzzle - Math.round(400 * Math.log10(SUCCESS[s.settings.stretch] / (1 - SUCCESS[s.settings.stretch])))

/** Reacts within a session: a run of solves pushes harder, a couple of misses eases off until you are back on your feet. */
export function nudge(form: string) {
  const up = /1*$/.exec(form)![0].length, down = /0*$/.exec(form)![0].length
  return up >= 3 ? Math.min(160, (up - 2) * 40) : down >= 2 ? -Math.min(200, (down - 1) * 80) : 0
}
/** Levels move fast while little is known, then settle. */
export const swing = (tries: number) => (tries < 15 ? 56 : tries < 40 ? 36 : 24)

export const CHECK_LENGTH = 10
export const checkStep = (level: number, n: number, ok: boolean) => Math.max(400, Math.min(1900, Math.round(level + (ok ? 1 : -1) * 170 * 0.82 ** n)))
export function checkPuzzle(list: Puzzle[], level: number, n: number, seen: string[], rng = Math.random) {
  const kinds = ['mate', 'free', 'fork', 'pin', 'mate', 'trapped', 'fork', 'discovered', 'free', 'pin'], match = THEMES.find((t) => t.id === kinds[n])!.match
  const near = list.filter((p) => match.includes(p.theme) && p.line.length <= 3 && !seen.includes(KEY(p))).sort((a, b) => Math.abs(a.rating - level) - Math.abs(b.rating - level)).slice(0, 8)
  return near[Math.floor(rng() * near.length)]
}

/** Next puzzle near the target rating, unseen first. Mixed sets lean toward whichever patterns are weakest. */
export function nextPuzzle(list: Puzzle[], s: State, theme: string | null, rng = Math.random): Puzzle | null {
  const target = targetRating(s) + nudge(s.form)
  const seen = new Set(s.seen)
  if (!theme && rng() < 0.5) {
    const weak = THEMES.map((t) => ({ id: t.id, x: s.themes[t.id] })).filter(({ x }) => !x || x.seen < 4 || [...(x.recent ?? '')].filter((c) => c === '1').length / (x.recent?.length || 1) < 0.7)
    if (weak.length) theme = weak[Math.floor(rng() * weak.length)].id
  }
  const match = theme ? THEMES.find((t) => t.id === theme)?.match : null
  const pool = list.filter((p) => !match || match.includes(p.theme))
  const fresh = pool.filter((p) => !seen.has(KEY(p)))
  const from = fresh.length ? fresh : pool
  if (!from.length) return null
  const near = [...from].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 12)
  return near[Math.floor(rng() * near.length)]
}
