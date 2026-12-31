import data from '../data/path.json'
import { BOTS, botName } from './bots'
import { isError } from './evalmath'
import { ofSrs } from './mastery'
import { nudge, KEY, targetRating, themeOf, type Puzzle } from './puzzles'
import { dayKey, dueCards, getState, update, type Game, type PathState, type StageProg, type State } from './store'

export type FocusId = 'safe' | 'grab' | 'mates' | 'opening' | 'tactics' | 'trades' | 'clean'
export interface PathStep {
  kind: 'teach' | 'puzzles' | 'lesson' | 'playout' | 'line' | 'vision' | 'game'
  themes?: string[]; min?: number; max?: number; count?: number; guided?: number; need?: number; pass?: number
  id?: string; lesson?: string; step?: number; mode?: string; streak?: number
  bot?: string; focus?: FocusId; guard?: boolean; fen?: string; side?: 'w' | 'b'; win?: boolean; test?: boolean
}
export interface Keep { themes?: string[]; min?: number; max?: number; line?: string }
export interface Stage {
  id: string; title: string; idea: string; teach: string[]; say: string
  show: { fen?: string; arrows?: [string, string][]; marks?: string[]; lesson?: string; step?: number }
  practice: PathStep[]; test: PathStep; keep: Keep; mix: string[]; focus: FocusId; unlock?: string
  chapter: Chapter; n: number
}
export interface Chapter { id: string; n: number; piece: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; title: string; promise: string; rival: string; focus: FocusId; unlock?: string; stages: Stage[] }

let count = 0
export const CHAPTERS: Chapter[] = (data as any).chapters.map((c: any) => { const ch = { ...c }; ch.stages = c.stages.map((x: any) => ({ ...x, chapter: ch, n: ++count })); return ch })
export const STAGES = CHAPTERS.flatMap((c) => c.stages)
export const stageById = (id: string | undefined) => STAGES.find((x) => x.id === id)
export const PIECE_NAME = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' } as const
export const FOCI: Record<FocusId, { name: string; say: string }> = {
  safe: { name: 'Nothing left loose', say: 'If I am about to let go of a piece, I first ask what can take it there.' },
  grab: { name: 'Take what is free', say: 'When they move, I check if anything of theirs is now free to take.' },
  mates: { name: 'Every check, every move', say: 'Before I move, I look at every check I have and every check they have.' },
  opening: { name: 'Three jobs first', say: 'If I have not castled yet, I do my three jobs before anything else.' },
  tactics: { name: 'No double trouble', say: 'If two of my pieces can be hit by one move, I fix that first.' },
  trades: { name: 'Trade when ahead', say: 'If I am ahead, I trade pieces and keep things simple.' },
  clean: { name: 'A clean game', say: 'Their threat. My checks, captures, threats. Is it safe?' },
}

const DAY = 864e5, GAPS = [1, 3, 7, 21, 60]
const EMPTY: PathState = { stages: {}, focusRun: '', news: [] }
export const pathOf = (s: State): PathState => s.path ?? EMPTY
export const prog = (s: State, id: string): StageProg => pathOf(s).stages[id] ?? { step: 0, stars: 0, fails: 0 }
export const stepsOf = (x: Stage): PathStep[] => [{ kind: 'teach' }, ...x.practice, { ...x.test, test: true }]
export const stepAt = (s: State, x: Stage) => { const l = stepsOf(x); return l[Math.min(prog(s, x.id).step, l.length - 1)] }
/** The first stage still to learn. Stages set aside for later come round once everything else is done. */
export const currentStage = (s: State) => STAGES.find((x) => !prog(s, x.id).stars && !prog(s, x.id).later) ?? STAGES.find((x) => !prog(s, x.id).stars)
export const chapterDone = (s: State, c: Chapter) => c.stages.every((x) => prog(s, x.id).stars > 0)
export const starCount = (s: State) => STAGES.reduce((n, x) => n + prog(s, x.id).stars, 0)
export const isFading = (s: State, id: string) => { const p = prog(s, id); return p.stars > 0 && !!p.keep && p.keep.missed === true }
export const keepDue = (s: State, now = Date.now()) => STAGES.filter((x) => (prog(s, x.id).stars && (prog(s, x.id).keep?.due ?? Infinity) <= now)).sort((a, b) => prog(s, a.id).keep!.due - prog(s, b.id).keep!.due)

export function stepLabel(x: PathStep): string {
  if (x.kind === 'teach') return 'the idea'
  if (x.test) return x.kind === 'game' ? 'the test game' : 'the test'
  return { puzzles: `practice, ${x.count} positions`, lesson: 'a short lesson', line: 'learn the moves', playout: 'play it out', vision: 'loose piece drill', game: 'practice game', teach: '' }[x.kind]
}
const COST = { teach: 1, puzzles: 7, lesson: 4, line: 3, vision: 2, playout: 3, game: 10 }

// ---- Changing the state. Every function takes a path and returns a new one, so they can be tested and combined. ----
const put = (p: PathState, id: string, x: Partial<StageProg>): PathState => ({ ...p, stages: { ...p.stages, [id]: { ...(p.stages[id] ?? { step: 0, stars: 0, fails: 0 }), ...x } } })
const note = (p: PathState, moved: string): PathState => (p.day ? { ...p, day: { ...p.day, moved: [...p.day.moved, moved].slice(-8) } } : p)
const spend = (p: PathState, x: PathStep): PathState => (p.day ? { ...p, day: { ...p.day, learned: p.day.learned + COST[x.kind], game: x.kind === 'game' && p.day.game === 1 ? 2 : p.day.game } } : p)

export function advance(p: PathState, x: Stage, keepRun = false): PathState {
  const step = p.stages[x.id]?.step ?? 0, l = stepsOf(x)
  return { ...spend(put(p, x.id, { step: Math.min(l.length - 1, step + 1) }), l[step]), run: keepRun ? { stage: x.id, got: '', used: [] } : undefined }
}
function learned(p: PathState, x: Stage, now: number): PathState {
  const had = p.stages[x.id]?.stars ?? 0
  let q = put(p, x.id, { stars: Math.max(1, had) as 1, later: false, step: stepsOf(x).length - 1, at: now, keep: p.stages[x.id]?.keep ?? { due: now + DAY, gap: 0 } })
  if (had) return q
  q = note(q, `Learned: ${x.title}`)
  const c = x.chapter
  if (c.stages.every((y) => q.stages[y.id]?.stars)) q = { ...q, news: [...q.news, { key: 'chapter-' + c.id, big: `${PIECE_NAME[c.piece]} earned`, small: `Chapter ${c.n} complete`, piece: c.piece }] }
  return q
}
/** Passing earns the first star. Missing never costs anything: it brings more help, and after three tries the path moves on. */
export function finishTest(p: PathState, x: Stage, pass: boolean, got: number, of: number, now = Date.now()): PathState {
  const early = p.run?.early, l = stepsOf(x), t = l.at(-1)!
  const q: PathState = { ...spend(p, t), run: undefined, result: { stage: x.id, pass, got, of } }
  if (pass) return { ...learned(q, x, now), quick: got === of }
  if (early) return { ...put(q, x.id, { step: Math.min(1, l.length - 1) }), result: undefined }
  const fails = (p.stages[x.id]?.fails ?? 0) + 1
  if (fails >= 3) return put(q, x.id, { fails, later: true })
  return { ...put(q, x.id, { fails, step: fails === 2 && x.practice.length ? 0 : l.length - 1 }), run: fails === 1 && t.kind === 'puzzles' ? { stage: x.id, got: '', used: [], extra: true } : undefined }
}
/** A spaced check. Each pass doubles or triples the wait, and a pass after three days or more earns the third star. */
export function finishKeep(p: PathState, x: Stage, ok: boolean, now = Date.now()): PathState {
  const g = p.stages[x.id], k = g?.keep ?? { due: now, gap: 0 }
  if (!g) return p
  if (!ok) return put(p, x.id, { keep: { due: now + DAY, gap: 0, missed: true } })
  const third = GAPS[k.gap] >= 3 && g.stars < 3, gap = Math.min(GAPS.length - 1, k.gap + 1)
  let q = put(p, x.id, { keep: { due: now + GAPS[gap] * DAY, gap }, stars: third ? (Math.min(3, g.stars + 1) as 2 | 3) : g.stars })
  if (third) { q = note(q, `Kept: ${x.title}`); q = { ...q, news: [...q.news, { key: 'kept-' + x.id, big: x.title, small: 'Still there after a break. Star earned' }] } }
  return q
}

// ---- Puzzles ----
export function pick(list: Puzzle[], s: State, k: { themes?: string[]; min?: number; max?: number }, used: string[], ease = 0, rng = Math.random): Puzzle | undefined {
  const lo = k.min ?? 400, hi = Math.max(lo + 100, (k.max ?? 1200) - ease), themes = k.themes ?? []
  const want = themes[Math.floor(rng() * themes.length)], at = Math.max(lo, Math.min(hi, targetRating(s) + nudge(s.form)))
  const pool = (t: string[]) => list.filter((p) => t.includes(p.theme) && p.rating >= lo && p.rating <= hi && !used.includes(KEY(p)))
  let l = pool([want]); if (!l.length) l = pool(themes)
  const fresh = l.filter((p) => !s.seen.includes(KEY(p)))
  const near = (fresh.length ? fresh : l).sort((a, b) => Math.abs(a.rating - at) - Math.abs(b.rating - at)).slice(0, 12)
  return near[Math.floor(rng() * near.length)]
}

// ---- Games with one focus ----
export interface FocusResult { hit: boolean; perfect: boolean; text: string; ply: number }
const say: Record<FocusId, [string, string]> = {
  safe: ['Focus hit. Only one piece was left loose all game.', 'Focus hit. Not one piece left loose.'],
  grab: ['Focus hit. You took almost everything they offered.', 'Focus hit. You took everything they left loose.'],
  mates: ['Focus hit. No checkmate missed, none allowed.', 'Focus hit, and you finished it with checkmate.'],
  opening: ['Focus hit. Pieces out and king safe by move ten.', 'Focus hit. All three jobs done early.'],
  tactics: ['Focus hit. You saw their tricks coming.', 'Focus hit. Not one trick got through.'],
  trades: ['Focus hit. You kept it simple.', 'Focus hit. Ahead, traded down, won.'],
  clean: ['Focus hit. No move threw the game away.', 'Focus hit. A clean game from start to finish.'],
}
/** Judges the habit, not the result. Null means the game was too short to tell. */
export function judgeFocus(g: Game): FocusResult | null {
  const f = g.focus as FocusId | undefined
  if (!f || !FOCI[f]) return null
  const mine = g.plies.filter((p) => p.mine), J = mine.filter((p) => p.ex)
  // A quick checkmate of your own is never "too short".
  if ((J.length < 12 && !(g.result === 1 && mine.length >= 4)) || mine.length - J.length > 1) return null
  const bad = (p: Game['plies'][number]) => p.ex!.verdict === 'mistake' || p.ex!.verdict === 'blunder', of = (...k: string[]) => J.filter((p) => bad(p) && k.includes(p.ex!.skill ?? ''))
  const early = mine.slice(0, 10), castle = mine.slice(0, 12).findIndex((p) => p.san.startsWith('O-O')), won = g.result === 1
  const slips = f === 'safe' ? of('hanging') : f === 'grab' ? of('free') : f === 'mates' ? J.filter((p) => isError(p.ex!.verdict) && p.ex!.skill === 'mates')
    : f === 'opening' ? of('opening', 'hanging').filter((p) => early.includes(p)) : f === 'tactics' ? of('forks', 'pins') : f === 'trades' ? of('trades', 'endgame') : J.filter(bad)
  const n = slips.length, blunders = slips.filter((p) => p.ex!.verdict === 'blunder')
  const hit = f === 'mates' ? n === 0 : f === 'opening' ? n === 0 && castle >= 0 : f === 'clean' ? !blunders.length && n <= 2 : n <= 1
  const perfect = hit && n === 0 && (f === 'mates' || f === 'trades' ? won : f === 'opening' ? castle < 8 : true)
  const first = (f === 'clean' && blunders[0]) || slips[0], ply = first ? g.plies.indexOf(first) : -1
  const where = first ? `move ${Math.floor(ply / 2) + 1}, ${first.san}. ${first.ex!.headline}.` : ''
  const text = hit ? say[f][perfect ? 1 : 0]
    : f === 'opening' && !n ? 'Focus missed. Your king never castled.'
    : f === 'safe' ? `Focus missed. ${n} pieces were left loose. First one: ${where}` : f === 'grab' ? `Focus missed. ${n} free pieces stayed on the board. First one: ${where}`
    : f === 'tactics' ? `Focus missed. ${n} tricks got through. First one: ${where}` : `Focus missed. It slipped at ${where}`
  return { hit, perfect, text, ply }
}
/** Counts a finished game once: it can pass a stage's test, or earn the "used in a game" star. */
export function scoreGame(s: State, id: string, now = Date.now()): Partial<State> {
  const g = s.games.find((x) => x.id === id)
  if (!g?.focus || g.scored) return {}
  const r = judgeFocus(g), x = stageById(g.stage), games = s.games.map((y) => (y.id === id ? { ...y, scored: true } : y))
  let p = pathOf(s)
  const step = x && stepAt(s, x)
  if (x && step?.kind === 'game' && !prog(s, x.id).stars) {
    const ok = step.win ? g.result === 1 : !!r?.hit
    // A game given up after a few moves teaches nothing yet, so the step stays open for next time.
    if (!step.test) p = r || ok ? advance(p, x) : { ...p, day: p.day && { ...p.day, game: 2 } }
    else if (!r && !step.win) p = { ...p, result: { stage: x.id, pass: false, got: 0, of: 0 }, run: undefined }
    else p = finishTest(p, x, ok && !g.helped, ok ? 1 : 0, 1, now)
  } else {
    if (p.day?.game === 1) p = { ...p, day: { ...p.day, game: 2 } }
    const late = r?.hit && !g.helped ? STAGES.find((y) => p.stages[y.id]?.later && !p.stages[y.id].stars && y.test.kind === 'game' && !y.test.win && y.focus === g.focus) : undefined
    const y = r?.hit ? STAGES.find((z) => p.stages[z.id]?.stars && !p.stages[z.id].used && z.focus === g.focus) : undefined
    if (late) p = learned(p, late, now)
    else if (y) { p = note(put(p, y.id, { stars: Math.min(3, p.stages[y.id].stars + 1) as 2 | 3, used: true }), `Used in a game: ${y.title}`); p = { ...p, news: [...p.news, { key: 'used-' + y.id, big: y.title, small: 'Used in a real game. Star earned' }] } }
  }
  if (r) p = { ...note(p, `${r.hit ? 'Focus hit' : 'Focus to try again'}: ${FOCI[g.focus as FocusId].name.toLowerCase()}`), focusRun: (p.focusRun + (r.hit ? '1' : '0')).slice(-6) }
  return { games, path: p }
}
export function focusGame(s: State): { bot: string; focus: FocusId; side: 'w' | 'b'; guard: boolean } {
  const c = (currentStage(s) ?? STAGES.at(-1)!).chapter, p = pathOf(s), played = s.games.filter((g) => g.focus)
  const leaky = s.games.slice(0, 3).filter((g) => judgeFocus({ ...g, focus: 'safe' })?.hit === false).length >= 2
  const focus = leaky ? 'safe' : STAGES.find((x) => prog(s, x.id).stars && !prog(s, x.id).used)?.focus ?? c.focus
  let i = BOTS.findIndex((b) => b.id === c.rival)
  const hard = p.focusRun.endsWith('00'), easy = p.focusRun.endsWith('11') && played.slice(0, 2).length === 2 && played.slice(0, 2).every((g) => g.result === 1)
  if (i >= 0) i = Math.max(0, Math.min(BOTS.length - 1, i + (hard ? -1 : easy ? 1 : 0)))
  return { bot: i >= 0 ? BOTS[i].id : c.rival, focus, side: s.games[0]?.side === 'w' ? 'b' : 'w', guard: hard }
}

// ---- One day ----
export function planDay(s: State, now = Date.now()): NonNullable<PathState['day']> {
  const M = s.settings.minutes, W = M <= 10 ? 3 : M <= 20 ? 5 : 6, check = keepDue(s, now)[0], cards = dueCards(s, now).length, any = STAGES.some((x) => prog(s, x.id).stars)
  const last = s.days[dayKey(now - DAY)]
  const warm = check ? 3 + Math.min(W - 3, cards) : cards ? Math.min(W, cards) : any ? 3 : 0
  return { key: dayKey(now), warm, warmDone: 0, check: check?.id, got: '', used: [], learned: 0, game: M >= 20 || (any && !last?.play) ? 1 : 0, moved: [] }
}
export type Block = 'check' | 'match' | 'warm' | 'learn' | 'play' | 'done'
export function nextBlock(s: State): Block {
  const d = pathOf(s).day
  if (!s.checked) return 'check'
  if (s.match) return 'match'
  if (!d) return 'learn'
  if (d.warmDone < d.warm) return 'warm'
  const x = currentStage(s), step = x && stepAt(s, x), M = s.settings.minutes
  const budget = M < 20 && d.game ? 0 : Math.max(1, M - 0.75 * d.warm - (d.game ? 10 : 0))
  if (step?.kind === 'game' && d.game === 1) return 'learn'
  if (step && step.kind !== 'game' && !d.tired && d.learned < budget) return 'learn'
  return d.game === 1 ? 'play' : 'done'
}

// ---- Placement: what earlier training already proves ----
export function place(s: State, now = Date.now()): PathState {
  let p: PathState = { ...EMPTY, ...pathOf(s), placedAt: now }, i = 0
  const lessonOk = (id?: string) => !!id && s.lessons[id]?.hit === true
  for (const x of STAGES) {
    if (p.stages[x.id]?.stars) continue
    const t = x.test
    const known = t.kind === 'puzzles' ? s.puzzle >= (t.min! + t.max!) / 2 && t.themes!.every((k) => { const r = s.themes[themeOf({ theme: k } as Puzzle).id]?.recent ?? ''; return r.length >= 8 && [...r].filter((c) => c === '1').length / r.length >= 0.75 })
      : t.kind === 'lesson' || t.kind === 'playout' ? lessonOk(t.id ?? t.lesson)
      : t.kind === 'line' ? ofSrs(s.lines[t.id!]).n >= 2
      : t.kind === 'vision' ? (s.vision.best.loose ?? 0) >= 2 * t.streak!
      : !t.win && s.games.some((g) => !g.helped && (BOTS.find((b) => b.id === g.bot)?.rating ?? 0) >= (BOTS.find((b) => b.id === t.bot)?.rating ?? Infinity) && judgeFocus({ ...g, focus: t.focus })?.hit)
    if (known) p = put(p, x.id, { stars: 1, placed: true, step: stepsOf(x).length - 1, at: now, keep: { due: now + ++i * DAY, gap: 0 } })
  }
  return p
}

/** Unlocks open at a point on the path, or by the older goal if that came first. */
export function pathOpens(s: State, unlock: string) {
  if (unlock === 'rainbow') return STAGES.filter((x) => prog(s, x.id).stars === 3).length >= 3
  const x = STAGES.find((y) => y.unlock === unlock), c = CHAPTERS.find((y) => y.unlock === unlock)
  return x ? prog(s, x.id).stars > 0 : c ? chapterDone(s, c) : false
}
export const opensAt = (unlock: string) => { const x = STAGES.find((y) => y.unlock === unlock), c = CHAPTERS.find((y) => y.unlock === unlock); return x ? `Learn "${x.title}"` : c ? `Finish chapter ${c.n}: ${c.title}` : 'Get three stars on any three stages' }

// ---- Joined to the store ----
export const act = (f: (p: PathState, s: State) => PathState) => update((s) => ({ path: f(pathOf(s), s) }))
/** Other screens report back here when the path sent the person to them. */
export function report(kind: PathStep['kind'], id: string, ok: boolean, n = 0) {
  const s = getState(), p = pathOf(s)
  if (kind === 'line' && p.from === 'warm' && p.day?.check) {
    const k = stageById(p.day.check)
    if (k?.keep.line === id) act((q) => { const r = finishKeep(q, k, ok); return { ...r, day: r.day && { ...r.day, warmDone: Math.min(r.day.warm, 3), check: undefined } } })
    return
  }
  const x = stageById(p.from?.replace('stage/', ''))
  if (!x || prog(s, x.id).stars) return
  const step = stepAt(s, x)
  if (step.kind !== kind) return
  if (kind === 'vision') {
    if (n >= x.test.streak!) act((q) => finishTest(q, x, true, 1, 1))
    else if (!step.test && n >= step.streak!) act((q) => advance(q, x))
  } else if (step.id === id) act((q) => (step.test ? finishTest(q, x, ok, ok ? 1 : 0, 1) : advance(q, x)))
}
export const rivalName = botName
