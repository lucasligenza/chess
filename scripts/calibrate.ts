// Plays neighbouring bots against each other and reports the measured rating gap.
// Usage: npm run calibrate -- [seconds per pairing]
import { Chess } from 'chess.js'
import { BOTS, botMove, type Bot } from '../src/core/bots'
import { fromUci } from '../src/core/tactics'
import { nodeEngine } from './node-engine'

const seconds = Number(process.argv[2] ?? 45)
const anchor: Bot = { id: 'sf1320', name: 'Stockfish limited to 1320', rating: 1320, blurb: '', elo: 1320, movetime: 60 }
const pool = [...BOTS.slice(0, 7), anchor]
const pairs = pool.slice(1).map((b, i) => [pool[i], b])

async function pairing([a, b]: Bot[]) {
  const { uci, quit } = nodeEngine()
  const end = Date.now() + seconds * 1000
  let score = 0, n = 0
  while (Date.now() < end) {
    const g = new Chess(), bWhite = n % 2 === 0
    while (!g.isGameOver() && g.moveNumber() < 120) {
      const bot = (g.turn() === 'w') === bWhite ? b : a
      g.move(fromUci(await botMove((f, o) => uci.search(f, o), g.fen(), bot)))
    }
    score += g.isCheckmate() ? ((g.turn() === 'b') === bWhite ? 1 : 0) : 0.5
    n++
  }
  quit()
  const p = Math.min(0.99, Math.max(0.01, score / n))
  return `${a.name.padEnd(8)} < ${b.name.padEnd(26)} ${score}/${n}  gap ${Math.round(400 * Math.log10(p / (1 - p)))} (labelled ${b.rating - a.rating})`
}
for (let i = 0; i < pairs.length; i += 4) (await Promise.all(pairs.slice(i, i + 4).map(pairing))).forEach((l) => console.log(l))
