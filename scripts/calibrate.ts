// Plays neighbouring bots against each other and reports the measured rating gap.
// Usage: npm run calibrate -- [seconds per pairing]
import { Chess } from 'chess.js'
import { BOTS, botMove, type Bot } from '../src/core/bots'
import { fromUci } from '../src/core/tactics'
import { readFileSync } from 'node:fs'
import * as ort from 'onnxruntime-web/wasm'
import { useSession } from '../src/core/human'
import { nodeEngine } from './node-engine'

const seconds = Number(process.argv[2] ?? 45)
ort.env.wasm.numThreads = 1
useSession(ort, await ort.InferenceSession.create(new Uint8Array(readFileSync('public/maia/maia3-5m.onnx.wasm')), { graphOptimizationLevel: 'basic', executionProviders: ['wasm'] }))
const anchor: Bot = { id: 'sf1320', name: 'Stockfish limited to 1320', rating: 1320, blurb: '', elo: 1320, movetime: 60 }
const human = BOTS.filter((b) => b.maia || b.wild), pairs = [...human.slice(1).map((b, i) => [human[i], b]), [BOTS.find((b) => b.id === 'cinder')!, anchor]]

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
for (const p of pairs) console.log(await pairing(p))
