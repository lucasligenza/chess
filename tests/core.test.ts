import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { exchange, fromUci, hanging, motifs } from '../src/core/tactics'
import { explainMove, guardWarning, openingHabits } from '../src/core/explain'
import { parseInfo, type Line } from '../src/core/uci'
import { classify, winPct } from '../src/core/evalmath'
import { newRating, pickMove, BOTS } from '../src/core/bots'
import { buildSession } from '../src/core/session'
import { defaults, hydrate, srsNext, streak, dayKey } from '../src/core/store'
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
  it('respects topics that are switched off', () => {
    const s = defaults(); s.settings.focus = { play: 0, tactics: 3, vision: 0, openings: 0, middlegame: 0, endgame: 1 }
    expect(buildSession(s, now).map((t) => t.focus).sort()).toEqual(['endgame', 'tactics'])
  })
  it('leans toward recent mistakes and puts due reviews first', () => {
    const s = defaults(); s.skills = Array.from({ length: 6 }, () => ({ at: now, skill: 'hanging' as const }))
    s.cards = [{ id: 'a', fen: '', answer: '', note: '', skill: 'hanging', box: 0, due: now - 1, from: '' }]
    const t = buildSession(s, now)
    expect(t[0].focus).toBe('review'); expect(t.find((x) => x.focus === 'vision')?.detail).toContain('Extra time')
  })
  it('spaces reviews out and resets on a miss', () => {
    const a = srsNext(undefined, true, now), b = srsNext(a, true, now)
    expect(b.due).toBeGreaterThan(a.due); expect(srsNext(b, false, now).box).toBe(0)
  })
  it('counts streaks and loads old saves', () => {
    const s = defaults(); s.days = { [dayKey(now)]: { tactics: 1 }, [dayKey(now - 864e5)]: { play: 1 } }
    expect(streak(s, now)).toBe(2); expect(hydrate({ rating: 720, settings: { sound: false } })).toMatchObject({ rating: 720, settings: { sound: false, minutes: 20 } })
  })
})

describe('openings', () => {
  for (const o of OPENINGS) for (const l of o.lines) it(l.id, () => {
    const c = new Chess(); for (const m of l.moves) c.move(m.split('|')[0])
    expect(c.history().length % 2).toBe(o.side === 'w' ? 1 : 0)
  })
})
