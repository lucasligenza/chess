// Mines puzzles: bots play each other, and positions with exactly one winning move are kept.
// Usage: npm run build:puzzles -- [seconds]
import { writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { BOTS, botMove } from '../src/core/bots'
import { winPct } from '../src/core/evalmath'
import { fromUci, motifs, phaseOf, uciOf, tryMove } from '../src/core/tactics'
import { nodeEngine } from './node-engine'

const seconds = Number(process.argv[2] ?? 60)
const CAP: Record<string, number> = { free: 130, capture: 90, fork: 130, pin: 90, discovered: 80, mate1: 120, mate2: 110, mate3: 60, promotion: 50, other: 60 }
const found = new Map<string, unknown>(), count: Record<string, number> = {}
const end = Date.now() + seconds * 1000

async function worker() {
  const { uci, quit } = nodeEngine()
  const only = async (fen: string, depth: number) => {
    const l = await uci.search(fen, { depth, multipv: 2 })
    if (!l[0] || new Chess(fen).moves().length < 5) return null
    const [a, b] = l
    if (a.mate !== null && a.mate > 0) return b && b.mate !== null && b.mate > 0 && (a.mate > 1 || b.mate === 1) ? null : a
    return a.cp >= 180 && winPct(a.cp) - (b ? winPct(b.cp) : 0) >= 22 ? a : null
  }
  while (Date.now() < end) {
    const g = new Chess(), A = BOTS[1 + Math.floor(Math.random() * 6)], B = BOTS[1 + Math.floor(Math.random() * 6)]
    while (!g.isGameOver() && g.moveNumber() < 70 && Date.now() < end) {
      const fen = g.fen()
      if (g.moveNumber() > 3 && !found.has(fen)) {
        const first = await only(fen, 10)
        const last = g.history({ verbose: true }).at(-1)!
        const m = first && tryMove(fen, first.pv[0])!.move
        const dullRecapture = m && last.captured && m.to === last.to && first.mate === null
        if (first && !dullRecapture && await only(fen, 15)) {
          // Extend while the solver keeps having a single good move.
          const line = [first.pv[0]], c = new Chess(fen)
          c.move(fromUci(first.pv[0]))
          while (!c.isGameOver() && line.length < 7) {
            const [r] = await uci.search(c.fen(), { depth: 13 })
            const next = new Chess(c.fen()); next.move(fromUci(r.pv[0]))
            if (next.isGameOver()) break
            const s = await only(next.fen(), 13)
            if (!s) break
            line.push(r.pv[0], s.pv[0]); c.load(next.fen()); c.move(fromUci(s.pv[0]))
          }
          const mate = c.isCheckmate(), n = (line.length + 1) / 2
          const ms = motifs(fen, first.pv[0]), k = ms[0]?.kind
          const wantsMate = first.mate !== null
          if (!wantsMate || mate) {
            const theme = mate && n <= 3 ? `mate${n}` : k === 'free' ? 'free' : k === 'winning-capture' ? 'capture' : k === 'fork' ? 'fork'
              : k === 'pin' || k === 'skewer' ? 'pin' : k === 'discovered' ? 'discovered' : k === 'promotion' ? 'promotion' : 'other'
            if ((count[theme] ?? 0) < CAP[theme]) {
              count[theme] = (count[theme] ?? 0) + 1
              const base = { free: 350, capture: 550, mate1: 400, fork: 700, promotion: 700, pin: 850, discovered: 950, mate2: 900, other: 1100, mate3: 1300 }[theme]!
              const quiet = m!.captured || m!.san.includes('+') ? 0 : 150
              const back = Number(m!.to[1]) < Number(m!.from[1]) === (m!.color === 'w') ? 80 : 0
              const rating = base + quiet + back + (theme.startsWith('mate') ? 0 : (n - 1) * 170)
              found.set(fen, [fen, uciOf(last), line.join(' '), theme, rating, phaseOf(fen)])
            }
          }
        }
      }
      g.move(fromUci(await botMove((f, o) => uci.search(f, o), fen, g.turn() === 'w' ? A : B)))
    }
  }
  quit()
}
await Promise.all([0, 1, 2, 3].map(worker))
const out = [...found.values()] as [string, string, string, string, number, string][]
out.sort((a, b) => a[4] - b[4])
writeFileSync('src/data/puzzles.json', '[\n' + out.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n')
console.log(out.length, count)
