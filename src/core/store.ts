import { useEffect, useState } from 'preact/hooks'
import { createEmptyCard, fsrs, Rating, State as Phase } from 'ts-fsrs'
import type { Skill, Explanation } from './explain'

export type Focus = 'play' | 'tactics' | 'vision' | 'openings' | 'middlegame' | 'endgame'
export const FOCUS: { id: Focus; label: string; what: string }[] = [
  { id: 'play', label: 'Coached games', what: 'Full games with every move explained' },
  { id: 'tactics', label: 'Tactics', what: 'Forks, pins, mates and free pieces' },
  { id: 'vision', label: 'Board vision', what: 'Spotting loose pieces quickly' },
  { id: 'openings', label: 'Openings', what: 'Your repertoire, move by move' },
  { id: 'middlegame', label: 'Middlegame', what: 'Plans, trades and attacks' },
  { id: 'endgame', label: 'Endgame', what: 'Mates and pawn endings' },
]

export interface Settings {
  voice: 'every' | 'mistakes' | 'quiet'
  style: 'show' | 'find'
  detail: 'short' | 'full'
  guard: boolean; threats: boolean; loose: boolean; prizes: boolean; why: boolean; outlook: boolean; grades: boolean; dots: boolean; evalBar: boolean
  minutes: number
  focus: Record<Focus, 0 | 1 | 2 | 3>
  adapt: boolean
  stretch: -1 | 0 | 1
  repertoire: string[]
  palette: string; tilt: number; pixel: number; flat: boolean; effects: 0 | 1 | 2; coords: boolean; sound: boolean
}
export interface Card { id: string; fen: string; answer: string; note: string; skill: Skill; due: number; from: string; line?: string[]; srs?: Srs }
export interface Ply { fen: string; uci: string; san: string; mine: boolean; cp?: number; ex?: Explanation }
export interface Game { id: string; at: number; bot: string; side: 'w' | 'b'; result: 1 | 0 | 0.5; rated: boolean; opening: string; accuracy: number; plies: Ply[] }
/** Memory of one item: when it is due, how stable it is in days, how hard it has been, and whether the last try was right. */
export interface Srs { due: number; s: number; d: number; reps: number; lapses: number; last: number; hit: boolean }
export interface State {
  v: 1; updated: number; started: boolean
  rating: number; ratedGames: number; puzzle: number; history: { at: number; r: number; p: number }[]
  settings: Settings
  games: Game[]; cards: Card[]
  lines: Record<string, Srs>; lessons: Record<string, Srs>
  themes: Record<string, { seen: number; right: number; recent?: string }>
  skills: { at: number; skill: Skill }[]
  days: Record<string, Partial<Record<Focus | 'review', number>>>
  seen: string[]
  vision: { best: Record<string, number> }
}

export const defaults = (): State => ({
  v: 1, updated: 0, started: false, rating: 600, ratedGames: 0, puzzle: 600, history: [],
  settings: {
    voice: 'every', style: 'show', detail: 'full', guard: true, threats: true, loose: true, prizes: true, why: true, outlook: true, grades: true, dots: true, evalBar: true, minutes: 20,
    focus: { play: 2, tactics: 3, vision: 1, openings: 1, middlegame: 2, endgame: 1 }, adapt: true, stretch: 0,
    repertoire: ['italian', 'e4-rest', 'e5-black', 'qgd'],
    palette: 'ember', tilt: 52, pixel: 1.25, flat: false, effects: 2, coords: true, sound: true,
  },
  games: [], cards: [], lines: {}, lessons: {}, themes: {}, skills: [], days: {}, seen: [], vision: { best: {} },
})

/** Fills anything missing so older saves keep loading after an update. */
export function hydrate(x: unknown): State {
  const d = defaults()
  if (!x || typeof x !== 'object') return d
  const s = x as Partial<State>
  return { ...d, ...s, settings: { ...d.settings, ...s.settings, focus: { ...d.settings.focus, ...s.settings?.focus } }, vision: { best: { ...s.vision?.best } } }
}

const KEY = 'pixel-chess-trainer'
let state: State = defaults()
try { const raw = globalThis.localStorage?.getItem(KEY); if (raw) state = hydrate(JSON.parse(raw)) } catch { /* first run or storage blocked */ }

const subs = new Set<() => void>()
let remote: ((s: State) => void) | null = null
export const getState = () => state
function commit(next: State, push = true) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {
    try { localStorage.setItem(KEY, JSON.stringify({ ...state, games: state.games.slice(0, 5) })) } catch { /* storage blocked, keep going in memory */ }
  }
  subs.forEach((f) => f())
  if (push) remote?.(state)
}
export const update = (f: (s: State) => Partial<State>) => commit({ ...state, ...f(state), updated: Date.now() })
export const setSettings = (p: Partial<Settings>) => update((s) => ({ settings: { ...s.settings, ...p } }))
export const replaceState = (s: State) => commit({ ...hydrate(s), updated: Date.now() })
export function useStore() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return state
}

export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const log = (what: Focus | 'review', n = 1) => update((s) => { const k = dayKey(); return { days: { ...s.days, [k]: { ...s.days[k], [what]: (s.days[k]?.[what] ?? 0) + n } } } })
export function streak(s: State, now = Date.now()) {
  let n = 0, t = now
  if (!s.days[dayKey(t)]) t -= 864e5
  while (s.days[dayKey(t)]) { n++; t -= 864e5 }
  return n
}

/** FSRS picks each gap from how well this item has stuck so far, aiming to bring it back at about a 90% chance of recall. */
const memory = fsrs({ request_retention: 0.9, enable_short_term: false, maximum_interval: 365 })
export const srsNext = (x: Srs | undefined, ok: boolean, at = Date.now()): Srs => {
  // A device clock that moved back must not count as negative time.
  const now = Math.max(at, x?.last ?? 0)
  const { card } = memory.next({ ...createEmptyCard(now), ...(x?.reps ? { due: x.due, stability: x.s, difficulty: x.d, reps: x.reps, lapses: x.lapses, state: Phase.Review, last_review: x.last } : {}) }, now, ok ? Rating.Good : Rating.Again)
  // A miss comes back within the same sitting, then the gaps grow again.
  return { due: ok ? card.due.getTime() : now + 6e5, s: card.stability, d: card.difficulty, reps: card.reps, lapses: card.lapses + (!x?.reps && !ok ? 1 : 0), last: now, hit: ok }
}
export const dueCards = (s: State, now = Date.now()) => s.cards.filter((c) => c.due <= now)

/** Weak spots, newest mistakes counting most. */
export function weakSpots(s: State, now = Date.now()): { skill: Skill; score: number }[] {
  const m = new Map<Skill, number>()
  for (const k of s.skills) m.set(k.skill, (m.get(k.skill) ?? 0) + Math.pow(0.5, (now - k.at) / (14 * 864e5)))
  return [...m].map(([skill, score]) => ({ skill, score })).sort((a, b) => b.score - a.score)
}

/** Optional cross-device save, available only when the app runs as a Claude artifact. */
export async function connectRemote() {
  try {
    const claude = (globalThis as any).claude
    if (!claude?.use) return
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')])
    const id = await user?.id()
    if (!db || !id) return
    const ref = db.collection('data/users/' + id).doc('progress')
    const snap = await ref.get()
    if (snap.exists) { const far = hydrate(JSON.parse(snap.data().json)); if (far.updated > state.updated) commit({ ...far, games: state.games.length ? mergeGames(state.games, far.games) : far.games }, false) }
    else if (snap.metadata?.fromCache) return
    let timer = 0, busy = false, again = false
    const save = async () => {
      if (busy) { again = true; return }
      busy = true
      try { await ref.set({ json: JSON.stringify({ ...state, games: state.games.slice(0, 6) }), updated: state.updated }) } catch { /* retried on the next change */ }
      busy = false
      if (again) { again = false; save() }
    }
    remote = () => { clearTimeout(timer); timer = setTimeout(save, 2500) as unknown as number }
    if (state.updated && (!snap.exists || snap.data().updated < state.updated)) remote(state)
  } catch { /* offline or not signed in: local save still works */ }
}
const mergeGames = (a: Game[], b: Game[]) => [...new Map([...b, ...a].map((g) => [g.id, g])).values()].sort((x, y) => y.at - x.at).slice(0, 30)
