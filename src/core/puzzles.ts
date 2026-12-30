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
  { id: 'pin', label: 'Pins and skewers', match: ['pin'] },
  { id: 'discovered', label: 'Discovered attacks', match: ['discovered'] },
  { id: 'mate', label: 'Checkmates', match: ['mate1', 'mate2', 'mate3'] },
  { id: 'promotion', label: 'Promotion', match: ['promotion'] },
  { id: 'other', label: 'Find the best move', match: ['other'] },
]
export const themeOf = (p: Puzzle) => THEMES.find((t) => t.match.includes(p.theme))!
export const KEY = (p: Puzzle) => p.fen.split(' ').slice(0, 2).join(' ')

/** Next puzzle near the target rating, preferring ones not seen before. */
export function nextPuzzle(list: Puzzle[], s: State, theme: string | null, rng = Math.random): Puzzle | null {
  const target = s.puzzle + s.settings.stretch * 150
  const seen = new Set(s.seen)
  const match = theme ? THEMES.find((t) => t.id === theme)?.match : null
  const pool = list.filter((p) => !match || match.includes(p.theme))
  const fresh = pool.filter((p) => !seen.has(KEY(p)))
  const from = fresh.length ? fresh : pool
  if (!from.length) return null
  const near = [...from].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 12)
  return near[Math.floor(rng() * near.length)]
}
