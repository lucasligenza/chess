import { hydrate, type Card, type Game, type PathState, type Srs, type StageProg, type State } from './store'

/** How much real training a save holds, used to decide whose levels to trust. */
export const effort = (s: State) => Object.values(s.themes).reduce((n, t) => n + t.seen, 0) + s.ratedGames * 5 + (s.checked ? 1 : 0)

const byId = <T extends { id: string }>(a: T[], b: T[], pick: (x: T, y: T) => T) => {
  const m = new Map(a.map((x) => [x.id, x]))
  for (const y of b) m.set(y.id, m.has(y.id) ? pick(m.get(y.id)!, y) : y)
  return [...m.values()]
}
const keys = <T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T) => {
  const o = { ...a }
  for (const [k, v] of Object.entries(b)) o[k] = k in o ? pick(o[k], v) : v
  return o
}
const byTime = <T extends { at: number }>(a: T[], b: T[], max: number) => [...new Map([...a, ...b].map((x) => [JSON.stringify(x), x])).values()].sort((x, y) => x.at - y.at).slice(-max)
const srs = (x: Srs, y: Srs) => (y.last > x.last ? y : x)
const judged = (g: Game) => g.plies.filter((p) => p.ex).length

const stage = (x: StageProg, y: StageProg): StageProg => {
  const hi = y.stars > x.stars || (y.stars === x.stars && y.step > x.step) ? y : x, stars = Math.max(x.stars, y.stars) as StageProg['stars']
  return { ...hi, stars, fails: Math.max(x.fails, y.fails), later: stars ? false : hi.later, used: x.used || y.used, keep: (y.keep?.due ?? 0) > (x.keep?.due ?? 0) ? y.keep : x.keep }
}
const path = (a?: PathState, b?: PathState): PathState | undefined => (a && b ? { ...b, ...a, stages: keys(a.stages, b.stages, stage), greeted: a.greeted || b.greeted, placedAt: Math.min(a.placedAt ?? Infinity, b.placedAt ?? Infinity) || undefined } : a ?? b)

/**
 * Joins two saves so that nothing earned on either side is lost, whichever was written last.
 * Only "Start over" and loading a backup win outright, because the person asked for that.
 */
export function merge(a: State, b: State): State {
  if ((a.reset ?? 0) !== (b.reset ?? 0)) return (a.reset ?? 0) > (b.reset ?? 0) ? a : b
  const fresh = a.updated >= b.updated ? a : b, old = fresh === a ? b : a
  if (!old.started) return fresh
  if (!fresh.started) return old
  const lead = effort(old) > effort(fresh) ? old : fresh, gone = [...new Set([...(fresh.gone ?? []), ...(old.gone ?? [])])].slice(0, 300)
  return {
    ...old, ...fresh, match: fresh.match, path: path(fresh.path, old.path), updated: fresh.updated, gone,
    rating: lead.rating, ratedGames: lead.ratedGames, puzzle: lead.puzzle, form: lead.form, checked: lead.checked ?? fresh.checked ?? old.checked,
    // A brand new setup on another browser must not replace choices made over real training.
    settings: effort(fresh) || !effort(old) ? fresh.settings : old.settings,
    rank: a.rank === undefined && b.rank === undefined ? undefined : Math.max(a.rank ?? 0, b.rank ?? 0),
    history: byTime(old.history, fresh.history, 300), skills: byTime(old.skills, fresh.skills, 150),
    games: byId(fresh.games, old.games, (x, y) => (judged(y) > judged(x) || (y.scored && !x.scored) ? y : x)).sort((x, y) => y.at - x.at).slice(0, 30),
    cards: byId<Card>(fresh.cards, old.cards, (x, y) => ((y.srs?.last ?? 0) > (x.srs?.last ?? 0) ? y : x)).filter((c) => !gone.includes(c.id)).slice(0, 200),
    lines: keys(fresh.lines, old.lines, srs), lessons: keys(fresh.lessons, old.lessons, srs),
    themes: keys(fresh.themes, old.themes, (x, y) => (y.seen > x.seen ? y : x)),
    days: keys(fresh.days, old.days, (x, y) => keys(x as Record<string, number>, y as Record<string, number>, Math.max)),
    earned: keys(fresh.earned, old.earned, Math.min), vision: { best: keys(fresh.vision.best, old.vision.best, Math.max) },
    seen: [...new Set([...fresh.seen, ...old.seen])].slice(0, 500), tipAt: Math.max(a.tipAt ?? 0, b.tipAt ?? 0) || undefined,
  }
}

/**
 * The account copy is split up, because one document may hold 256 KB and a game with explanations is large:
 * "progress", "match" for the game being played, and one document per finished game.
 */
export function split(s: State): Map<string, string> {
  const { games, match, ...rest } = s
  return new Map([['progress', JSON.stringify(rest)], ['match', JSON.stringify(match ?? null)], ...games.map((g) => ['game-' + g.id, JSON.stringify(g)] as [string, string])])
}
export function join(docs: Map<string, string>): State | null {
  const p = docs.get('progress')
  if (!p) return null
  const get = (k: string) => { try { return JSON.parse(docs.get(k)!) } catch { return null } }
  const s = hydrate(JSON.parse(p)), games = [...docs.keys()].filter((k) => k.startsWith('game-')).map(get).filter(Boolean) as Game[]
  return { ...s, match: get('match') ?? undefined, games: byId(games, s.games, (x) => x).sort((x, y) => y.at - x.at).slice(0, 30) }
}
