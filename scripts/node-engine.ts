import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Uci } from '../src/core/uci'

export function nodeEngine() {
  const p = spawn(process.execPath, ['node_modules/stockfish/bin/stockfish-19-lite-single.js'], { stdio: ['pipe', 'pipe', 'inherit'] })
  const uci = new Uci((s) => p.stdin.write(s + '\n'))
  createInterface({ input: p.stdout }).on('line', (l) => uci.receive(l))
  return { uci, quit: () => p.kill() }
}
