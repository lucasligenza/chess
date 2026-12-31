import { useEffect, useState } from 'preact/hooks'
import { createEmptyCard, fsrs, Rating, State as Phase } from 'ts-fsrs'
import type { Skill, Explanation } from './explain'
import { join, merge, split } from './save'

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
  palette: string; sparks: string; tilt: number; pixel: number; flat: boolean; effects: 0 | 1 | 2; coords: boolean; sound: boolean
  /** Which default view this save has been given. The board became 2D in the second one. */
  view?: number; peers?: boolean; openAll?: boolean
}
export interface Card { id: string; fen: string; answer: string; note: string; skill: Skill; due: number; from: string; line?: string[]; srs?: Srs }
export interface Ply { fen: string; uci: string; san: string; mine: boolean; cp?: number; ex?: Explanation }
export interface Game { id: string; at: number; bot: string; side: 'w' | 'b'; result: 1 | 0 | 0.5; rated: boolean; opening: string; accuracy: number; plies: Ply[]; focus?: string; stage?: string; helped?: boolean; scored?: boolean }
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
  /** When each goal was reached, the best rank so far, and the latest puzzle results for quick difficulty shifts. */
  earned: Record<string, number>; rank?: number; form: string; checked?: number; tipAt?: number
  /** The game and level check in progress, so a refresh picks up where you were. */
  match?: Match; checking?: { n: number; level: number; seen: string[] }
  /** Removed review cards, and when the person last chose to start over. Both keep old copies from coming back. */
  gone?: string[]; reset?: number
  path?: PathState
}
export interface Match { at: number; bot: string; level: number; side: 'w' | 'b'; plies: Ply[]; helped: boolean; fen?: string; focus?: string; stage?: string; guard?: boolean; test?: boolean }
/** One stop on the path. Stars are never taken away. */
export interface StageProg { step: number; stars: 0 | 1 | 2 | 3; fails: number; at?: number; placed?: boolean; later?: boolean; used?: boolean; keep?: { due: number; gap: number; missed?: boolean } }
export interface PathState {
  stages: Record<string, StageProg>
  /** The set being worked on, so a refresh picks up at the same question. */
  run?: { stage: string; got: string; used: string[]; extra?: boolean; early?: boolean; again?: boolean }
  result?: { stage: string; pass: boolean; got: number; of: number }
  day?: { key: string; warm: number; warmDone: number; check?: string; got: string; used: string[]; learned: number; game: 0 | 1 | 2; moved: string[]; tired?: boolean }
  focusRun: string; from?: string; placedAt?: number; greeted?: boolean; quick?: boolean
  news: { key: string; big: string; small: string; piece?: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' }[]
}

export const defaults = (): State => ({
  v: 1, updated: 0, started: false, rating: 600, ratedGames: 0, puzzle: 600, history: [],
  settings: {
    voice: 'every', style: 'show', detail: 'full', guard: true, threats: true, loose: true, prizes: true, why: true, outlook: true, grades: true, dots: true, evalBar: true, minutes: 20,
    focus: { play: 2, tactics: 3, vision: 1, openings: 1, middlegame: 2, endgame: 1 }, adapt: true, stretch: 0,
    repertoire: ['italian', 'e4-rest', 'e5-black', 'qgd'],
    palette: 'ember', sparks: 'classic', tilt: 52, pixel: 1.25, flat: true, view: 2, effects: 2, coords: true, sound: true,
  },
  games: [], cards: [], lines: {}, lessons: {}, themes: {}, skills: [], days: {}, seen: [], vision: { best: {} }, earned: {}, form: '',
})

/** Fills anything missing so older saves keep loading after an update. */
export function hydrate(x: unknown): State {
  const d = defaults()
  if (!x || typeof x !== 'object') return d
  const s = x as Partial<State>
  const flat = s.settings?.view === 2 ? s.settings.flat ?? true : true
  return { ...d, ...s, settings: { ...d.settings, ...s.settings, flat, view: 2, focus: { ...d.settings.focus, ...s.settings?.focus } }, vision: { best: { ...s.vision?.best } } }
}

const KEY = 'pixel-chess-trainer'
let state: State = defaults()
let raw: string | null = null
try { raw = globalThis.localStorage?.getItem(KEY) ?? null; if (raw) state = hydrate(JSON.parse(raw)) } catch {
  // Never throw away a save that cannot be read.
  try { if (raw) localStorage.setItem(KEY + '-unread', raw) } catch { /* storage blocked */ }
}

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
export const replaceState = (s: State) => commit({ ...hydrate(s), updated: Date.now(), reset: Date.now() })
export function useStore() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return state
}

export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const log = (what: Focus | 'review', n = 1) => update((s) => { const k = dayKey(); return { days: { ...s.days, [k]: { ...s.days[k], [what]: (s.days[k]?.[what] ?? 0) + n } } } })
export function streak(s: State, now = Date.now()) {
  let n = 0, rest = -7
  // One day off in any seven keeps the streak alive: rest is part of training.
  for (let i = s.days[dayKey(now)] ? 0 : 1; ; i++) {
    if (s.days[dayKey(now - i * 864e5)]) { n++; continue }
    if (n && i - rest >= 7 && s.days[dayKey(now - (i + 1) * 864e5)]) { rest = i; continue }
    return n
  }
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

export type SaveStatus = 'device' | 'looking' | 'saving' | 'saved' | 'retrying'
let status: SaveStatus = 'device', backup: State | null = null
export const saveStatus = () => status
export const earlier = () => backup
const setStatus = (x: SaveStatus) => { if (x !== status) { status = x; subs.forEach((f) => f()) } }

// Two open tabs share what they learn instead of overwriting each other.
globalThis.addEventListener?.('storage', (e) => {
  const x = e as StorageEvent
  if (x.key !== KEY || !x.newValue) return
  try { state = merge(state, hydrate(JSON.parse(x.newValue))); subs.forEach((f) => f()) } catch { /* ignore a half-written save */ }
})

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Keeps a second copy in the person's own account, available when the app runs as a Claude artifact. */
export async function connectRemote() {
  try {
    navigator.storage?.persist?.().catch(() => {})
    let claude = (globalThis as any).claude
    for (const ms of [200, 500, 1000, 2500]) if (!claude?.use) { await pause(ms); claude = (globalThis as any).claude }
    if (!claude?.use) return
    setStatus('looking')
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id()
    if (!db || !id) { setStatus('device'); return }
    const col = db.collection('data/users/' + id), sent = new Map<string, string>()
    let ready = false, timer = 0, busy = false, again = false, wait = 1000
    const save = async () => {
      clearTimeout(timer); timer = 0
      if (!ready) return
      if (busy) { again = true; return }
      busy = true; setStatus('saving')
      try {
        const want = split(state)
        for (const [k, json] of want) if (sent.get(k) !== json) { await col.doc(k).set({ json, updated: state.updated }); sent.set(k, json) }
        for (const k of [...sent.keys()]) if (k.startsWith('game-') && !want.has(k)) { await col.doc(k).delete(); sent.delete(k) }
        wait = 1000; setStatus('saved')
      } catch { setStatus('retrying'); wait = Math.min(60000, wait * 3); timer = setTimeout(save, wait) as unknown as number }
      busy = false
      if (again) { again = false; save() }
    }
    remote = () => { if (ready && !timer) timer = setTimeout(save, 1000) as unknown as number }
    const flush = () => { if (timer) save() }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() }); addEventListener('pagehide', flush)
    // Nothing is written until the account has answered for certain, so an empty browser can never replace a real save.
    col.onSnapshot((snap: any) => {
      const docs = new Map<string, string>(snap.docs.map((d: any) => [d.id, d.data().json as string]))
      const news = !ready || [...docs].some(([k, v]) => k !== 'backup' && sent.get(k) !== v)
      if (!news) return
      if (!snap.metadata.fromCache) for (const [k, v] of docs) if (k !== 'backup') sent.set(k, v)
      try {
        const far = join(docs)
        if (far) { const next = merge(state, far); if (JSON.stringify(next) !== JSON.stringify(state)) commit(next, false) }
        if (snap.metadata.fromCache || ready) return
        ready = true
        const b = docs.get('backup'), last = b ? hydrate(JSON.parse(b)) : null
        backup = last
        // A daily copy from before today's training, in case something ever goes wrong.
        if (far?.started && (!last || Date.now() - last.updated > 2 * 864e5 || dayKey(last.updated) !== dayKey(far.updated))) { const { games: _, match: __, ...rest } = far; col.doc('backup').set({ json: JSON.stringify(rest), updated: far.updated }).catch(() => {}) }
        save()
      } catch { setStatus('retrying') }
    }, () => { ready = false; setStatus('retrying') })
  } catch { setStatus('device') }
}
/** Brings back the daily copy. Finished games are kept. */
export const restoreEarlier = () => { if (backup) replaceState({ ...backup, games: state.games }) }
