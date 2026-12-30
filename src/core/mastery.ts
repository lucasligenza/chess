import { srsNext, type Srs, type State } from './store'

/** One five-step scale for everything you can learn, so the same picture always means the same thing. */
export interface Level { n: 0 | 1 | 2 | 3 | 4 | 5; due: boolean }
/** Id of the king and queen mate lesson. */
export const KQ_LESSON = 'kq'
export const LEVELS = ['New', 'Started', 'Getting it', 'Solid', 'Strong', 'Mastered'] as const
const clamp = (n: number) => Math.max(0, Math.min(5, n)) as Level['n']

/** Levels follow how many days the memory should last. */
export const ofSrs = (x: Srs | undefined, now = Date.now()): Level => {
  if (!x) return { n: 0, due: false }
  const n = !x.hit || !x.reps ? 1 : x.s < 4 ? 2 : x.s < 14 ? 3 : x.s < 45 ? 4 : 5
  return { n: clamp(n), due: x.due <= now }
}
/** Something read through once but not yet recalled. */
export const met = (now = Date.now()): Srs => ({ due: now, s: 0, d: 0, reps: 0, lapses: 0, last: now, hit: false })

/** Puzzle themes go by your last ten tries, so the level drops again if a pattern slips. */
export function ofTheme(t: { recent?: string } | undefined): Level {
  const r = t?.recent ?? ''
  if (!r) return { n: 0, due: false }
  if (r.length < 3) return { n: 1, due: false }
  const ok = [...r].filter((x) => x === '1').length / r.length
  const n = ok < 0.4 ? 1 : ok < 0.6 ? 2 : ok < 0.75 ? 3 : ok < 0.9 ? 4 : 5
  return { n: clamp(r.length < 8 ? Math.min(n, 3) : n), due: false }
}
/** Vision drills have a personal best and a target worth reaching. */
export const VISION_GOAL: Record<string, number> = { loose: 10, squares: 25, knight: 8 }
export const ofVision = (s: State, id: string): Level => { const b = s.vision.best[id] ?? 0; return { n: b ? clamp(Math.max(1, Math.floor((5 * b) / VISION_GOAL[id]))) : 0, due: false } }

/** Practicing again before it is due keeps the level: only recalling it after a gap moves it up. */
export const practiced = (x: Srs | undefined, ok: boolean, now = Date.now()): Srs => (ok && x?.hit && x.due > now ? x : srsNext(x, ok, now))

export const average = (l: Level[]) => (l.length ? l.reduce((t, x) => t + x.n, 0) / l.length : 0)
export const when = (due: number, now = Date.now()) => {
  const d = Math.ceil((due - now) / 864e5)
  return d <= 0 ? 'now' : d === 1 ? 'tomorrow' : `in ${d} days`
}
