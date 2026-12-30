// Verifies every opening line, lesson answer and practice position with Stockfish.
import { Chess } from 'chess.js'
import { OPENINGS } from '../src/data/openings'
import { ENDGAMES, MIDDLEGAME } from '../src/data/lessons'
import { lineToSan, uciOf } from '../src/core/tactics'
import { winPct } from '../src/core/evalmath'
import { nodeEngine } from './node-engine'

process.on('exit', () => running.size && console.log('unfinished', [...running]))
const running = new Set<string>()
const jobs: ((s: ReturnType<typeof nodeEngine>['uci']) => Promise<string[]>)[] = []
// Optional argument: only check ids containing this text.
const only = process.argv[2] ?? ''
for (const o of OPENINGS) for (const l of o.lines) if (l.id.includes(only)) jobs.push(async (e) => {
  const out: string[] = [], g = new Chess()
  for (const [i, entry] of l.moves.entries()) {
    const san = entry.split('|')[0], fen = g.fen(), mine = g.turn() === o.side
    let m
    try { m = g.move(san) } catch { return [...out, `ILLEGAL ${l.id} ply ${i + 1} ${san}`] }
    if (!mine) continue
    const [b] = await e.search(fen, { depth: 14 }), [a] = await e.search(g.fen(), { depth: 14 })
    const d = b.cp + a.cp
    if (d > 60) out.push(`weak ${l.id} ply ${i + 1} ${m.san}: loses ${d}cp, engine likes ${lineToSan(fen, b.pv, 1)}`)
  }
  const [end] = await e.search(g.fen(), { depth: 14 })
  const cp = g.turn() === o.side ? end.cp : -end.cp
  if (cp < -70) out.push(`final ${l.id}: ${cp}`)
  if (l.moves.length % 2 !== (o.side === 'w' ? 1 : 0)) out.push(`ends on reply ${l.id}`)
  return out
})
for (const l of [...MIDDLEGAME, ...ENDGAMES]) for (const [i, s] of l.steps.entries()) if (l.id.includes(only)) jobs.push(async (e) => {
  const id = `${l.id}#${i}`; running.add(id)
  const r = await one(e, id); running.delete(id); return r
  async function one(e: Parameters<typeof jobs[0]>[0], id: string): Promise<string[]> {
  let g: Chess
  try { g = new Chess(s.fen) } catch (x) { return [`BAD FEN ${id} ${x}`] }
  if (s.kind === 'show') return []
  const lines = await e.search(s.fen, { depth: 16, multipv: Math.min(12, g.moves().length) })
  if (s.kind === 'play') return [`info ${id} ${s.goal}: eval ${lines[0].cp}`]
  const best = lines[0], out: string[] = []
  const legal = new Set(g.moves({ verbose: true }).map(uciOf))
  for (const a of s.answer) {
    if (!legal.has(a)) { out.push(`ILLEGAL ${id} ${a}`); continue }
    const l = lines.find((x) => x.pv[0] === a)
    const loss = l ? winPct(best.cp) - winPct(l.cp) : 99
    if (loss > 6 || (best.mate && !l?.mate)) out.push(`WRONG ${id} ${a} loss ${loss.toFixed(0)}; best ${lineToSan(s.fen, best.pv, 5).join(' ')} ${best.cp}`)
  }
  const missing = lines.filter((x) => !s.answer.includes(x.pv[0]) && winPct(best.cp) - winPct(x.cp) < 3)
  if (missing.length) out.push(`alt ${id}: also fine ${missing.map((x) => x.pv[0] + '=' + x.cp).join(' ')} (best ${best.cp})`)
  return out
  }
})
let next = 0, bad = 0
await Promise.all([0, 1, 2].map(async () => {
  const { uci, quit } = nodeEngine()
  while (next < jobs.length) for (const l of await jobs[next++](uci)) { console.log(l); if (/ILLEGAL|WRONG|BAD/.test(l)) bad++ }
  quit()
}))
process.exit(bad ? 1 : 0)
