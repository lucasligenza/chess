// Picks a balanced set from the Lichess puzzle database (CC0, https://database.lichess.org/#puzzles).
// Usage: npm run import:puzzles -- path/to/lichess_db_puzzle.csv.zst
import { openSync, readSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { zstdDecompressSync } from 'node:zlib'
import { Chess } from 'chess.js'
import { fromUci, phaseOf } from '../src/core/tactics'

/** Our theme, the Lichess tags that qualify, and tags that rule it out so each set stays pure. */
const SETS: [string, string[], string[]][] = [
  ['mate1', ['mateIn1'], []], ['mate2', ['mateIn2'], []], ['mate3', ['mateIn3'], []],
  ['fork', ['fork'], ['mate', 'pin', 'skewer', 'discoveredAttack', 'promotion', 'advancedPawn']],
  ['pin', ['pin'], ['mate', 'fork', 'skewer', 'discoveredAttack', 'promotion']],
  ['skewer', ['skewer'], ['mate', 'fork', 'pin', 'discoveredAttack', 'promotion']],
  ['discovered', ['discoveredAttack', 'doubleCheck'], ['mate', 'fork', 'pin', 'skewer', 'promotion']],
  ['trapped', ['trappedPiece'], ['mate', 'fork', 'pin', 'discoveredAttack']],
  ['promotion', ['promotion'], ['mate', 'fork', 'pin']],
  ['free', ['hangingPiece'], ['mate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'promotion', 'trappedPiece']],
  ['defend', ['defensiveMove', 'equality'], ['mate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'promotion']],
]
const BAND = 100, LOW = 400, HIGH = 1900
// More puzzles where the steepest learning is, fewer at the top.
const cap = (r: number) => (r < 1000 ? 48 : r < 1400 ? 34 : 18)
type Row = [string, string, string, string, number, number]
const bins = new Map<string, Row[]>()
let read = 0
/** The database is written in chunks, each behind a 12 byte marker holding its compressed size. */
function* chunks(path: string) {
  const fd = openSync(path, 'r'), head = Buffer.alloc(12)
  for (let at = 0; readSync(fd, head, 0, 12, at) === 12;) {
    if (head.readUInt32LE(0) !== 0x184d2a50) throw new Error('Unexpected file layout')
    const body = Buffer.alloc(head.readUInt32LE(8))
    readSync(fd, body, 0, body.length, at + 12)
    at += 12 + body.length
    yield zstdDecompressSync(body)
  }
}
for await (const l of createInterface({ input: Readable.from(chunks(process.argv[2])) })) {
  read++
  const [, fen, moves, rating, rd, pop, plays, tags] = l.split(',')
  const r = Number(rating)
  if (!(r >= LOW && r < HIGH) || Number(rd) > 90 || Number(pop) < 88 || Number(plays) < 400) continue
  const t = tags.split(' '), line = moves.split(' ')
  if (line.length > 8) continue
  const set = SETS.find(([, any, not]) => any.some((x) => t.includes(x)) && !not.some((x) => t.includes(x)))
  if (!set) continue
  const k = set[0] + Math.floor(r / BAND), b = bins.get(k) ?? bins.set(k, []).get(k)!
  // Keep the best loved ones in each bin.
  const score = Number(pop) + Math.min(10, Math.log10(Number(plays)) * 2)
  if (b.length < cap(r)) b.push([fen, moves, set[0], '', r, score])
  else { const i = b.reduce((w, x, j) => (x[5] < b[w][5] ? j : w), 0); if (b[i][5] < score) b[i] = [fen, moves, set[0], '', r, score] }
}
const out = [...bins.values()].flat().map(([fen, moves, theme, , rating]) => {
  const [last, ...line] = moves.split(' '), c = new Chess(fen)
  c.move(fromUci(last))
  const start = c.fen()
  for (const u of line) c.move(fromUci(u))
  return [start, last, line.join(' '), theme, rating, phaseOf(start)] as const
}).sort((a, b) => a[4] - b[4])
writeFileSync('src/data/puzzles.json', '[\n' + out.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n')
const n: Record<string, number> = {}
for (const p of out) n[p[3]] = (n[p[3]] ?? 0) + 1
console.log(`read ${read}, kept ${out.length}`, n)
