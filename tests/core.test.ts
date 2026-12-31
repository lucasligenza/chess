import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { exchange, fromUci, hanging, motifs, outlook } from '../src/core/tactics'
import { explainMove, guardWarning, openingHabits } from '../src/core/explain'
import { parseInfo, type Line } from '../src/core/uci'
import { classify, winPct } from '../src/core/evalmath'
import { echo, expected, newRating, pickMove, BOTS } from '../src/core/bots'
import { advance, currentStage, finishKeep, finishTest, judgeFocus, nextBlock, pathOpens, place, planDay, prog, scoreGame, STAGES, stageById, stepsOf } from '../src/core/path'
import { ENDGAMES, MIDDLEGAME } from '../src/data/lessons'
import { ofSrs, practiced } from '../src/core/mastery'
import { encode, slot } from '../src/core/human'
import { join, merge, split } from '../src/core/save'
import { goals, nearest, rank, reached, unlockName, UNLOCKS } from '../src/core/rewards'
import { CHECK_LENGTH, checkStep, IDEA, loadPuzzles, nudge, targetRating, THEMES } from '../src/core/puzzles'
import { type State, defaults, hydrate, srsNext, streak, dayKey } from '../src/core/store'
import { OPENINGS } from '../src/data/openings'

const line = (cp: number, pv: string, mate: number | null = null): Line => ({ depth: 12, cp, mate, pv: pv.split(' ') })
const kinds = (fen: string, u: string) => motifs(fen, u).map((m) => m.kind)

describe('tactics', () => {
  it('counts exchanges', () => {
    const c = new Chess('3r2k1/pp3ppp/8/8/3b4/5N2/PP3PPP/3R2K1 w - - 0 1')
    expect(exchange(c, c.moves({ verbose: true }).find((m) => m.san === 'Nxd4')!)).toBe(3)
    const d = new Chess('4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1')
    expect(exchange(d, d.moves({ verbose: true }).find((m) => m.san === 'Qxd5')!)).toBe(-8)
  })
  it('finds hanging pieces and ignores protected ones', () => {
    expect(hanging('4k3/8/8/3n4/8/8/8/3QK3 b - - 0 1', 'b')).toMatchObject([{ square: 'd5', free: true, by: 'd1' }])
    expect(hanging('4k3/8/2p5/3n4/8/8/8/3QK3 b - - 0 1', 'b')).toEqual([])
  })
  it('names forks, pins, skewers, discoveries and mates', () => {
    expect(kinds('r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1', 'd5c7')).toContain('fork')
    expect(kinds('4k3/pp3ppp/2n5/8/8/3B4/PP3PPP/4K3 w - - 0 1', 'd3b5')).toContain('pin')
    expect(kinds('3q4/8/8/3k4/8/8/6PP/R5K1 w - - 0 1', 'a1d1')).toContain('skewer')
    expect(kinds('3q2k1/5pp1/8/8/8/3B4/5PPP/3R2K1 w - - 0 1', 'd3h7')).toContain('discovered')
    expect(motifs('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8')).toEqual([{ kind: 'mate', backRank: true }])
  })
})

describe('explanations', () => {
  it('says which piece was left hanging', () => {
    const h = explainMove({ fen: '3qk3/8/8/8/8/5N2/8/4K2R w - - 0 1', uci: 'f3d4', before: [line(-100, 'h1h8')], after: [line(900, 'd8d4')] })
    expect(h.verdict).toBe('blunder'); expect(h.skill).toBe('hanging'); expect(h.headline).toContain('knight on d4')
  })
  it('spots a missed mate even when still winning', () => {
    const e = explainMove({ fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', uci: 'g1f1', before: [line(9999, 'd1d8', 1)], after: [line(-900, 'g8f8')] })
    expect(e.headline).toBe('You had checkmate on the board'); expect(e.skill).toBe('mates')
  })
  it('praises checkmate', () => {
    const e = explainMove({ fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', uci: 'd1d8', before: [line(9999, 'd1d8', 1)], after: [] })
    expect(e.headline).toBe('Checkmate!')
  })
  it('warns before dropping a queen but not on a fair trade', () => {
    expect(guardWarning('4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1', 'd1d5')).toContain('queen')
    expect(guardWarning('3rk3/8/8/8/8/8/8/3RK3 w - - 0 1', 'd1d8')).toBeNull()
  })
  it('notices early queen trips', () => {
    const c = new Chess(); for (const m of ['e4', 'e5', 'Qh5']) c.move(m)
    expect(openingHabits(c.history({ verbose: true }), c.fen())[0]).toContain('queen')
  })
})

describe('engine text and scoring', () => {
  it('parses scores and mates', () => {
    expect(parseInfo('info depth 12 seldepth 18 multipv 2 score cp -34 nodes 1 pv e7e5 g1f3')).toMatchObject({ depth: 12, multipv: 2, cp: -34, pv: ['e7e5', 'g1f3'] })
    expect(parseInfo('info depth 9 score mate -3 pv a1a2')).toMatchObject({ mate: -3, cp: -9997 })
  })
  it('classifies by win chance lost', () => {
    expect(winPct(0)).toBe(50); expect(classify(0, true)).toBe('best'); expect(classify(15, false)).toBe('mistake'); expect(classify(40, false)).toBe('blunder')
  })
  it('bots only ever play legal moves', () => {
    const fen = new Chess().fen(), lines = new Chess().moves({ verbose: true }).map((m, i) => line(-i * 10, m.from + m.to))
    for (const b of BOTS.slice(0, 7)) for (let i = 0; i < 20; i++) expect(() => new Chess(fen).move(fromUci(pickMove(fen, lines, b)))).not.toThrow()
  })
  it('moves ratings the right way', () => { expect(newRating(600, 700, 1, 20)).toBeGreaterThan(600); expect(newRating(600, 500, 0, 20)).toBeLessThan(600) })
})

describe('training plan', () => {
  const now = new Date(2026, 5, 10, 12).getTime()
  it('spaces reviews out and resets on a miss', () => {
    const a = srsNext(undefined, true, now), b = srsNext(a, true, a.due)
    expect(b.due - a.due).toBeGreaterThan(a.due - now); expect(srsNext(b, false, b.due).due - b.due).toBe(6e5)
  })
  it('counts streaks and loads old saves', () => {
    const s = defaults(); s.days = { [dayKey(now)]: { tactics: 1 }, [dayKey(now - 864e5)]: { play: 1 } }
    expect(streak(s, now)).toBe(2); expect(hydrate({ rating: 720, settings: { sound: false } })).toMatchObject({ rating: 720, settings: { sound: false, minutes: 20 } })
  })
})

describe('learning methods', () => {
  const now = Date.now()
  it('only recall after a gap raises a level', () => {
    const a = practiced(undefined, true, now)
    expect(practiced(a, true, now + 1000)).toBe(a)
    let x = a; for (let i = 0; i < 6; i++) x = practiced(x, true, x.due)
    expect(ofSrs(x, x.last).n).toBe(5); expect(ofSrs(practiced(x, false, x.due)).n).toBe(1)
  })
  it('aims puzzles at about four in five right', () => {
    const s = defaults(); expect(expected(s.puzzle, targetRating(s))).toBeCloseTo(0.8, 1)
  })
  it('marks risky and winning squares', () => {
    const o = outlook('rnb1kbnr/p1pp1ppp/8/1p2q3/2N1P3/3B4/PPP2PPP/R1BQK1NR w KQkq - 0 5', 'c4')
    expect(o.get('e5')).toBe('win'); expect(o.get('b6')).toBe('risk'); expect(o.get('e3')).toBe('safe')
  })
})

describe('adapting and rewards', () => {
  const now = Date.now()
  it('level check lands near the true level', () => {
    for (const truth of [500, 800, 1300]) {
      let miss = 0
      for (let k = 0; k < 200; k++) { let l = 600; for (let n = 0; n < CHECK_LENGTH; n++) l = checkStep(l, n, Math.random() < expected(truth, l)); miss += (l - truth) / 200 }
      expect(Math.abs(miss)).toBeLessThan(150)
    }
  })
  it('pushes on a run and eases off after misses', () => { expect(nudge('0111')).toBeGreaterThan(0); expect(nudge('1100')).toBeLessThan(0); expect(nudge('0101')).toBe(0) })
  it('keeps a streak through one rest day but not two', () => {
    const d = (...l: number[]) => ({ ...defaults(), days: Object.fromEntries(l.map((i) => [dayKey(now - i * 864e5), { tactics: 1 }])) })
    expect(streak(d(0, 1, 3, 4), now)).toBe(4); expect(streak(d(0, 1, 4), now)).toBe(2); expect(streak(d(0, 2, 4, 5), now)).toBe(2); expect(streak(d(1, 2), now)).toBe(2)
  })
  it('never lowers a rank and offers three different goals', () => {
    const s = defaults(); s.rank = 6; expect(rank(s).name).toBe('Bishop I'); expect(nearest(s)).toHaveLength(3); expect(reached(s)).toHaveLength(0)
  })
  it('gives a rival at your level', () => { expect(echo(850).maia).toBe(850); expect(echo(450).wild).toBeCloseTo(0.15) })
})

describe('keeping progress', () => {
  const base = (x: Partial<State>): State => ({ ...defaults(), started: true, ...x })
  const real = base({ updated: 100, rating: 700, puzzle: 820, ratedGames: 4, checked: 50, earned: { solve10: 9 }, rank: 5, themes: { fork: { seen: 30, right: 22 } }, days: { d1: { tactics: 5 } }, settings: { ...defaults().settings, palette: 'reef' } })
  it('a fresh browser cannot overwrite real progress', () => {
    const blank = base({ updated: 999, rating: 500, puzzle: 500 })
    for (const m of [merge(blank, real), merge(real, blank)]) { expect(m.puzzle).toBe(820); expect(m.rank).toBe(5); expect(m.earned.solve10).toBe(9); expect(m.settings.palette).toBe('reef') }
    expect(merge(defaults(), real)).toEqual(real)
  })
  it('keeps what each device added, and settles', () => {
    const other = base({ ...real, updated: 200, puzzle: 840, themes: { fork: { seen: 31, right: 23 }, pin: { seen: 1, right: 1 } }, days: { d2: { play: 1 } } }), m = merge(real, other)
    expect(m.puzzle).toBe(840); expect(Object.keys(m.days).sort()).toEqual(['d1', 'd2']); expect(JSON.stringify(merge(m, other))).toBe(JSON.stringify(merge(merge(m, other), other)))
  })
  it('starting over sticks, and removed cards stay removed', () => {
    expect(merge({ ...defaults(), updated: 300, reset: 300 }, real).started).toBe(false)
    const card = { id: 'c', fen: '', answer: '', note: '', skill: 'fork', due: 0, from: '' } as unknown as State['cards'][number]
    expect(merge(base({ updated: 5, gone: ['c'] }), base({ updated: 4, cards: [card] })).cards).toHaveLength(0)
  })
  it('splits into account documents and back', () => {
    const g = { id: 'a', at: 1, bot: 'moss', side: 'w', result: 1, rated: true, opening: '', accuracy: 80, plies: [] } as State['games'][number]
    const s = base({ ...real, games: [g], match: { at: 2, bot: 'echo', level: 600, side: 'w', plies: [], helped: false } })
    expect(JSON.parse(JSON.stringify(join(split(s))))).toEqual(JSON.parse(JSON.stringify(s)))
  })
  it('loads saves from older versions', () => { const o = JSON.parse(JSON.stringify(real)); delete o.earned; delete o.form; delete o.settings.sparks; const h = hydrate(o); expect(h.earned).toEqual({}); expect(h.puzzle).toBe(820); expect(h.settings.sparks).toBe('classic') })
  it('every unlock points at a real goal', () => { const ids = goals(defaults()).map((g) => g.id); for (const u of UNLOCKS) { expect(ids).toContain(u.goal); expect(unlockName(u)).toBeTruthy() } })
})

describe('human model input', () => {
  it('mirrors the board for Black and finds the right output slot', () => {
    expect(slot('e2e4', false)).toBe(12 * 64 + 28); expect(slot('e7e5', true)).toBe(12 * 64 + 28)
    expect(slot('d7d8q', false)).toBe(4096 + 108); expect(slot('d2d1q', true)).toBe(4096 + 108)
    const w = encode(new Chess('4k3/8/8/8/8/8/P7/4K3 w - - 0 1')), b = encode(new Chess('4k3/p7/8/8/8/8/8/4K3 b - - 0 1'))
    expect([...w]).toEqual([...b])
  })
})

describe('puzzles', () => {
  it('every line is legal and every mate puzzle ends in mate', async () => {
    const all = await loadPuzzles(); expect(all.length).toBeGreaterThan(3000)
    for (const p of all) { const c = new Chess(p.fen); for (const u of p.line) c.move(fromUci(u)); if (p.theme.startsWith('mate') && !c.isCheckmate()) throw new Error(p.fen); if (!THEMES.some((t) => t.match.includes(p.theme)) || !IDEA[p.theme]) throw new Error(p.theme) }
  }, 60000)
})

describe('openings', () => {
  for (const o of OPENINGS) for (const l of o.lines) it(l.id, () => {
    const c = new Chess(); for (const m of l.moves) c.move(m.split('|')[0])
    expect(c.history().length % 2).toBe(o.side === 'w' ? 1 : 0)
  })
})

describe('the path', () => {
  const now = new Date(2026, 5, 10, 12).getTime(), day = 864e5
  const ready = (o: Partial<State> = {}): State => { const s = { ...defaults(), started: true, checked: now, ...o } as State; return { ...s, path: place(s, now) } }
  const ply = (mine: boolean, skill?: string, verdict = skill ? 'blunder' : 'good', san = 'a3') => ({ fen: '', uci: 'a2a3', san, mine, ...(mine ? { ex: { verdict, skill, headline: 'It left a piece loose', why: [], loss: 0 } } : {}) }) as unknown as State['games'][number]['plies'][number]
  const game = (bad: string[], o: Partial<State['games'][number]> = {}) => ({ id: 'g', at: now, bot: 'pebble', side: 'w', result: 0, rated: true, opening: '', accuracy: 50, focus: 'safe', plies: Array.from({ length: 28 }, (_, i) => ply(i % 2 === 0, bad[i / 2])), ...o }) as State['games'][number]
  const first = STAGES[0]

  it('only points at things that exist', async () => {
    const puzzles = await loadPuzzles(), lines = OPENINGS.flatMap((o) => o.lines.map((l) => l.id)), lessons = [...ENDGAMES, ...MIDDLEGAME], rivals = [...BOTS.map((b) => b.id), 'magpie', 'banshee', 'gargoyle']
    expect(STAGES).toHaveLength(32); expect(new Set(STAGES.map((x) => x.id)).size).toBe(32)
    for (const x of STAGES) {
      for (const t of [...x.practice, x.test]) {
        if (t.kind === 'puzzles') expect(puzzles.filter((p) => t.themes!.includes(p.theme) && p.rating >= t.min! && p.rating <= t.max!).length, x.id).toBeGreaterThan(t.count!)
        if (t.kind === 'line') expect(lines).toContain(t.id)
        if (t.kind === 'lesson') expect(lessons.some((l) => l.id === t.id), t.id).toBe(true)
        if (t.kind === 'playout') expect(lessons.find((l) => l.id === t.lesson)!.steps[t.step!].kind).toBe('play')
        if (t.kind === 'game') expect(rivals).toContain(t.bot)
      }
      if (x.keep.line) expect(lines).toContain(x.keep.line)
      for (const m of x.mix) expect(stageById(m)!.n, x.id).toBeLessThan(x.n)
    }
    expect(UNLOCKS.every((u) => u.id === 'rainbow' || STAGES.some((x) => x.unlock === u.id || x.chapter.unlock === u.id))).toBe(true)
  })
  it('places what earlier training proves and never lowers anything', () => {
    const s = ready({ puzzle: 640, themes: { free: { seen: 10, right: 9, recent: '1111011111' } } })
    expect(prog(s, 'take-free')).toMatchObject({ stars: 1, placed: true }); expect(currentStage(s)).toBe(first)
    const t = { ...s, path: { ...s.path!, stages: { ...s.path!.stages, 'take-free': { step: 2, stars: 3 as const, fails: 0 } } } }
    expect(place(t, now).stages['take-free'].stars).toBe(3); expect(Object.keys(ready().path!.stages)).toHaveLength(0)
  })
  it('gives the first star for a pass and moves on after three misses', () => {
    let p = ready().path!
    expect(finishTest(p, first, true, 5, 5, now).stages[first.id].stars).toBe(1)
    for (let i = 0; i < 3; i++) p = finishTest(p, first, false, 1, 5, now)
    expect(p.stages[first.id]).toMatchObject({ stars: 0, later: true }); expect(currentStage({ ...ready(), path: p })).toBe(STAGES[1])
  })
  it('gives the last star only after a real break, and a miss takes nothing away', () => {
    let p = finishTest(ready().path!, first, true, 5, 5, now)
    p = finishKeep(p, first, true, now + day); expect(p.stages[first.id]).toMatchObject({ stars: 1, keep: { gap: 1 } })
    const q = finishKeep(p, first, false, now + 4 * day); expect(q.stages[first.id].stars).toBe(1)
    p = finishKeep(p, first, true, now + 4 * day); expect(p.stages[first.id].stars).toBe(2)
  })
  it('judges the habit, not the result', () => {
    expect(judgeFocus(game([]))).toMatchObject({ hit: true, perfect: true })
    expect(judgeFocus(game(['', 'hanging']))).toMatchObject({ hit: true, perfect: false })
    expect(judgeFocus(game(['', 'hanging', '', 'hanging']))).toMatchObject({ hit: false, ply: 2 })
    expect(judgeFocus(game([], { plies: game([]).plies.slice(0, 10) }))).toBeNull()
    expect(judgeFocus(game([], { focus: 'opening' }))!.hit).toBe(false)
  })
  it('counts a game once, and not as a pass when help was used', () => {
    const s = ready(), x = stageById('no-gifts')!, at = { ...s, path: { ...s.path!, day: planDay(s, now), stages: { ...Object.fromEntries(STAGES.slice(0, 4).map((y) => [y.id, { step: 1, stars: 1 as const, fails: 0 }])), [x.id]: { step: stepsOf(x).length - 1, stars: 0 as const, fails: 0 } } } }
    const won = { ...at, games: [game([], { stage: x.id })] }, done = { ...won, ...scoreGame(won, 'g', now) }
    expect(prog(done, x.id).stars).toBe(1); expect(done.path!.news.some((n) => n.key === 'chapter-keep')).toBe(true); expect(pathOpens(done, 'magpie')).toBe(true); expect(scoreGame(done, 'g', now)).toEqual({})
    const helped = { ...at, games: [game([], { stage: x.id, helped: true })] }; expect(prog({ ...helped, ...scoreGame(helped, 'g', now) }, x.id).stars).toBe(0)
  })
  it('always has a next step, and a day comes to an end', () => {
    for (const minutes of [10, 20, 30, 45]) {
      let s = ready(); s = { ...s, settings: { ...s.settings, minutes } }; s.path = { ...s.path!, day: planDay(s, now) }
      expect(nextBlock({ ...s, checked: undefined })).toBe('check')
      let n = 0; const saw: string[] = []
      while (nextBlock(s) !== 'done' && n++ < 40) {
        const b = nextBlock(s), x = currentStage(s)!; saw.push(b)
        if (b === 'play') s = { ...s, path: { ...s.path!, day: { ...s.path!.day!, game: 2 } } }
        else { const l = stepsOf(x); s = { ...s, path: prog(s, x.id).step < l.length - 1 ? advance(s.path!, x) : finishTest(s.path!, x, true, 1, 1, now) } }
      }
      expect(n).toBeLessThan(40); expect(saw[0]).toBe('learn'); if (minutes >= 20) expect(s.path!.day!.game).toBe(2)
    }
  })
  it('keeps the higher stars when two devices meet, whichever is newer', () => {
    const a = ready(), b = ready(); a.updated = 1; b.updated = 2
    a.path = { ...a.path!, stages: { x: { step: 2, stars: 2, fails: 1, keep: { due: 50, gap: 1 } }, y: { step: 1, stars: 0, fails: 0 } } }
    b.path = { ...b.path!, stages: { x: { step: 1, stars: 0, fails: 2, later: true }, z: { step: 3, stars: 1, fails: 0 } } }
    for (const m of [merge(a, b), merge(b, a)]) { expect(m.path!.stages.x).toMatchObject({ stars: 2, fails: 2, later: false, keep: { due: 50 } }); expect(Object.keys(m.path!.stages).sort()).toEqual(['x', 'y', 'z']) }
    expect(merge({ ...a, path: undefined }, { ...b, updated: 0 }).path!.stages.z.stars).toBe(1)
  })
  it('switches old saves to the 2D board once, and respects a later choice', () => {
    expect(hydrate({ settings: { flat: false } }).settings.flat).toBe(true); expect(hydrate({ settings: { flat: false, view: 2 } }).settings.flat).toBe(false)
  })
})
