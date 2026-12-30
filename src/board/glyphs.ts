import type { Palette } from './palettes'
import type { Verdict } from '../core/evalmath'

/** Little pixel icons, shared by the badges on the board and the text next to it so one shape always means one thing. */
export type GlyphKind = Verdict | 'danger' | 'prize' | 'safe' | 'risk'
const STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.']
const CHECK = ['.......', '......#', '.....##', '#...##.', '##.##..', '.###...', '..#....']
const ART: Record<GlyphKind, string[]> = {
  best: STAR, great: CHECK, good: CHECK,
  book: ['.......', '###.###', '#..#..#', '#..#..#', '#..#..#', '###.###', '...#...'],
  inaccuracy: ['##...#.', '..#..#.', '.#...#.', '.#...#.', '.......', '.#...#.', '.......'],
  mistake: ['..###..', '.#...#.', '.....#.', '...##..', '...#...', '.......', '...#...'],
  blunder: ['##..##.', '..#...#', '..#...#', '.#...#.', '.#...#.', '.......', '.#...#.'],
  danger: ['...#...', '..###..', '..###..', '..###..', '...#...', '.......', '...#...'],
  prize: ['.......', '.#####.', '#.#.#.#', '#######', '.#####.', '..###..', '...#...'],
  safe: ['.......', '.......', '..###..', '..###..', '..###..', '.......', '.......'],
  risk: ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'],
}
const TONE: Record<GlyphKind, keyof Palette> = { best: 'good', great: 'good', good: 'good', book: 'light', inaccuracy: 'info', mistake: 'hot', blunder: 'bad', danger: 'bad', prize: 'good', safe: 'hot', risk: 'bad' }
const INK = '#1a0d12'

/** Filled cells of an 11 by 11 badge: tile first, then the drawing. */
export function glyphCells(kind: GlyphKind, p: Palette): [number, number, string][] {
  const out: [number, number, string][] = []
  for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
    const ex = x === 0 || x === 10, ey = y === 0 || y === 10
    if (ex && ey) continue
    out.push([x, y, ex || ey ? INK : ART[kind][y - 2]?.[x - 2] === '#' ? INK : p[TONE[kind]]])
  }
  return out
}
export function glyphCanvas(kind: GlyphKind, p: Palette) {
  const c = document.createElement('canvas'); c.width = c.height = 11
  const x = c.getContext('2d')!
  for (const [a, b, f] of glyphCells(kind, p)) { x.fillStyle = f; x.fillRect(a, b, 1, 1) }
  return c
}
