// Copies the single-threaded lite Stockfish build next to the app so it runs offline.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
const from = 'node_modules/stockfish/'
if (existsSync(from)) {
  mkdirSync('public/engine', { recursive: true })
  copyFileSync(from + 'bin/stockfish-19-lite-single.js', 'public/engine/stockfish.js')
  copyFileSync(from + 'bin/stockfish-19-lite-single.wasm', 'public/engine/stockfish.wasm')
  copyFileSync(from + 'Copying.txt', 'public/engine/COPYING.txt')
}
