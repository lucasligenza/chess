import { BOTS, botName } from './bots'
import { KQ_LESSON, ofSrs, ofTheme } from './mastery'
import { THEMES } from './puzzles'
import { SPARKS } from '../board/sparks'
import { PALETTES } from '../board/palettes'
import { dayKey, streak, type Game, type State } from './store'

/** Rank is the average of game and puzzle level, in steps small enough to feel. It only ever goes up. */
const PIECES = ['Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'] as const
/** Level needed for a rank. Early steps are close together, later ones further apart. */
export const need = (n: number) => Math.round(300 + 50 * n + 2.5 * n * n)
export const PIECE_OF = ['p', 'n', 'b', 'r', 'q', 'k'] as const
export const levelOf = (s: State) => (s.rating + s.puzzle) / 2
export const stepOf = (s: State) => { let n = 0; while (need(n + 1) <= levelOf(s)) n++; return n }
export const rankName = (n: number) => { const p = Math.min(5, Math.floor(n / 3)), k = n - p * 3; return `${PIECES[p]} ${['I', 'II', 'III'][k] ?? k + 1}` }
export const rankPiece = (n: number) => PIECE_OF[Math.min(5, Math.floor(n / 3))]
export function rank(s: State) {
  const n = Math.max(s.rank ?? 0, stepOf(s)), to = need(n + 1)
  return { n, name: rankName(n), next: rankName(n + 1), part: Math.max(0.04, Math.min(1, 1 - (to - levelOf(s)) / (to - need(n)))), left: Math.max(1, Math.ceil(to - levelOf(s))) }
}

export interface Goal { id: string; label: string; what: string; have: number; need: number }
const solved = (s: State) => Object.values(s.themes).reduce((t, x) => t + x.right, 0)
const coached = (g: Game) => g.plies.filter((p) => p.mine && p.ex)
const loose = (g: Game) => coached(g).filter((p) => p.ex!.skill === 'hanging').length
const run = (l: boolean[]) => { const i = l.indexOf(false); return i < 0 ? l.length : i }
const full = (s: State) => s.games.filter((g) => coached(g).length >= 12)

/** Every goal is something that makes you better, never time spent for its own sake. */
export function goals(s: State): Goal[] {
  const n = solved(s), long = full(s), clean = long.filter((g) => !coached(g).some((p) => p.ex!.verdict === 'blunder')).length
  const lines = Object.values(s.lines).filter((x) => ofSrs(x).n >= 3).length, fixed = s.cards.filter((c) => c.srs?.hit).length
  const beaten = (id: string) => (s.games.some((g) => g.bot === id && g.result === 1) ? 1 : 0)
  return [
    ...[1, 10, 25, 50, 100, 250, 500, 1000].map((k) => ({ id: 'solve' + k, label: k === 1 ? 'First puzzle solved' : `${k} puzzles solved`, what: k === 1 ? 'Get one right on the first try' : 'Get them right on the first try', have: n, need: k })),
    ...THEMES.map((t) => ({ id: 'theme-' + t.id, label: `${t.label}: solid`, what: 'Get most of your last eight right', have: ofTheme(s.themes[t.id]).n, need: 3 })),
    ...BOTS.map((b) => ({ id: 'beat-' + b.id, label: `Beat ${b.name}`, what: 'Win a full game', have: beaten(b.id), need: 1 })),
    { id: 'safe3', label: 'Safe hands', what: 'Three games in a row without leaving a piece loose', have: run(long.map((g) => !loose(g))), need: 3 },
    { id: 'clean', label: 'Clean game', what: 'A full game with no blunders', have: clean, need: 1 },
    ...[5, 20, 50].map((k) => ({ id: 'fix' + k, label: `${k} mistakes repaired`, what: 'Solve positions you once missed', have: fixed, need: k })),
    ...[1, 5, 12].map((k) => ({ id: 'line' + k, label: k === 1 ? 'An opening by heart' : `${k} openings by heart`, what: 'Remember the line after a gap', have: lines, need: k })),
    { id: 'kq', label: 'Can finish the job', what: 'Learn mate with king and queen', have: s.lessons[KQ_LESSON] ? 1 : 0, need: 1 },
    ...[3, 7, 14, 30].map((k) => ({ id: 'days' + k, label: `${k} days in a row`, what: 'One day off a week is fine', have: streak(s), need: k })),
  ]
}
export const reached = (s: State) => goals(s).filter((g) => g.have >= g.need)
/** The goals that are closest, one of each kind so they do not all ask for the same thing. */
export function nearest(s: State, count = 3) {
  const kind = (g: Goal) => g.id.replace(/-.*|\d+$/g, ''), seen = new Set<string>()
  const beat = BOTS.find((b) => !s.earned['beat-' + b.id])?.id
  return goals(s).filter((g) => !s.earned[g.id] && g.have < g.need && (!g.id.startsWith('beat-') || g.id === 'beat-' + beat))
    .sort((a, b) => b.have / b.need - a.have / a.need || a.need - b.need).filter((g) => !seen.has(kind(g)) && !!seen.add(kind(g))).slice(0, count)
}

export interface Change { label: string; then: string; now: string; better: boolean }
const mean = (l: number[]) => l.reduce((t, x) => t + x, 0) / l.length
/** You against an earlier you. Only shown once there is enough on both sides to mean something. */
export function thenAndNow(s: State): Change[] {
  const out: Change[] = [], g = full(s)
  if (g.length >= 6) {
    const k = Math.min(5, Math.floor(g.length / 2)), now = g.slice(0, k), then = g.slice(-k), bl = (x: Game) => coached(x).filter((p) => p.ex!.verdict === 'blunder').length
    const a = mean(then.map(bl)), b = mean(now.map(bl)), c = mean(then.map((x) => x.accuracy)), d = mean(now.map((x) => x.accuracy))
    out.push({ label: 'Blunders per game', then: a.toFixed(1), now: b.toFixed(1), better: b < a }, { label: 'Accuracy', then: Math.round(c) + '%', now: Math.round(d) + '%', better: d > c })
  }
  const first = s.history[0], last = s.history.at(-1)
  if (first && last && s.history.length >= 10) out.push({ label: 'Puzzle level', then: String(first.p), now: String(last.p), better: last.p > first.p })
  return out
}
/** What today moved, for the end of a session. */
export function today(s: State, now = Date.now()) {
  const k = dayKey(now), before = s.history.filter((h) => dayKey(h.at) !== k).at(-1) ?? s.history[0], h = s.history.filter((x) => dayKey(x.at) === k)
  return { puzzle: before && h.length ? s.puzzle - before.p : 0, game: before && h.length ? s.rating - before.r : 0, earned: goals(s).filter((g) => s.earned[g.id] && dayKey(s.earned[g.id]) === k) }
}

/** Training wheels come off when the games show you no longer need them, and go back on if you do. */
export function helperTip(s: State): { text: string; on: boolean } | null {
  const g = full(s).filter((x) => x.at > (s.tipAt ?? 0)).slice(0, 3)
  if (s.settings.loose && g.length === 3 && g.every((x) => !loose(x))) return { on: false, text: 'Three games without leaving a piece loose. Ready to try without the danger marks?' }
  if (!s.settings.loose && g.length >= 2 && g.slice(0, 2).every((x) => loose(x) >= 2)) return { on: true, text: 'A few pieces slipped away in your last two games. Want the danger marks back for a while?' }
  return null
}

/** Extras only. Nothing that trains you is ever locked. */
export interface Unlock { id: string; kind: 'look' | 'blast' | 'rival'; goal: string }
export const UNLOCKS: Unlock[] = [
  { id: 'gold', kind: 'blast', goal: 'solve1' }, { id: 'midnight', kind: 'look', goal: 'solve10' }, { id: 'magpie', kind: 'rival', goal: 'beat-pebble' },
  { id: 'arcade', kind: 'look', goal: 'days3' }, { id: 'gargoyle', kind: 'rival', goal: 'clean' }, { id: 'frost', kind: 'look', goal: 'fix5' },
  { id: 'banshee', kind: 'rival', goal: 'theme-mate' }, { id: 'ice', kind: 'blast', goal: 'kq' }, { id: 'meadow', kind: 'look', goal: 'line1' },
  { id: 'rainbow', kind: 'blast', goal: 'safe3' }, { id: 'volcano', kind: 'look', goal: 'beat-copper' }, { id: 'royal', kind: 'look', goal: 'solve250' },
]
export const unlockName = (u: Unlock) => (u.kind === 'look' ? `${PALETTES[u.id].name} colors` : u.kind === 'blast' ? `${SPARKS[u.id].name} blasts` : `${botName(u.id)}, a new rival`)
export const rewardOf = (goal: string) => UNLOCKS.find((u) => u.goal === goal)
export const isOpen = (s: State, id: string) => { const u = UNLOCKS.find((x) => x.id === id); return !u || !!s.earned[u.goal] }
